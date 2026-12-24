#!/usr/bin/env bash
# Runs on the EC2 host. Usage: deploy.sh <40-character commit SHA>
set -euo pipefail

# Paths can be overridden for a rehearsal on a non-host machine. Production uses the defaults.
readonly BASE_DIR="${COMPOSABLE_BASE_DIR:-/opt/composable}"
readonly ENV_FILE="${COMPOSABLE_ENV_FILE:-/etc/composable/compose.env}"
readonly LOCK_FILE="$BASE_DIR/deploy.lock"
readonly LOCK_WAIT_SECONDS=600
readonly KEEP_RELEASES=3
readonly PROJECT="${COMPOSABLE_PROJECT:-composable}"

SHA="${1:-}"
if [[ ! "$SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "usage: deploy.sh <40-character commit SHA>" >&2
  exit 2
fi

# Serialises deploys on this host. A second run waits instead of racing the first.
exec 9>"$LOCK_FILE"
if ! flock -w "$LOCK_WAIT_SECONDS" 9; then
  echo "another deploy still holds the lock" >&2
  exit 1
fi

release_dir() { echo "$BASE_DIR/releases/$1"; }

# Compose is always run against an explicit release directory and its own release SHA.
compose_at() {
  local sha="$1"
  shift
  RELEASE_SHA="$sha" docker compose -p "$PROJECT" --env-file "$ENV_FILE" \
    -f "$(release_dir "$sha")/docker-compose.prod.yml" "$@"
}

current_sha() {
  local target
  target="$(readlink "$BASE_DIR/current" 2>/dev/null || true)"
  [[ -n "$target" ]] && basename "$target"
  return 0
}

public_domain() {
  grep -E '^PUBLIC_DOMAIN=' "$ENV_FILE" | cut -d= -f2-
}

prepare_release() {
  mkdir -p "$(release_dir "$SHA")"
  cp "$BASE_DIR/incoming/docker-compose.prod.yml" "$(release_dir "$SHA")/"
  cp "$BASE_DIR/incoming/scripts/deploy/smoke-test.sh" "$(release_dir "$SHA")/"
}

switch_symlink() {
  local name="$1" sha="$2"
  ln -sfn "$(release_dir "$sha")" "$BASE_DIR/$name.tmp"
  mv -T "$BASE_DIR/$name.tmp" "$BASE_DIR/$name"
}

# Images for a release must all exist locally before a rollback is attempted.
previous_images_present() {
  local sha="$1" images image
  images="$(compose_at "$sha" config --images)" || return 1
  while read -r image; do
    [[ -z "$image" ]] && continue
    docker image inspect "$image" >/dev/null 2>&1 || return 1
  done <<< "$images"
  return 0
}

rollback() {
  local previous="$1"
  echo "deploy of $SHA failed; restoring ${previous:-nothing}" >&2
  if [[ -z "$previous" || ! -d "$(release_dir "$previous")" ]]; then
    echo "ROLLBACK IMPOSSIBLE: no previous release; the stack may be down" >&2
    exit 1
  fi
  if ! previous_images_present "$previous"; then
    echo "ROLLBACK FAILED: images for $previous are missing; pull or rebuild them" >&2
    exit 1
  fi
  if ! compose_at "$previous" up -d --wait --remove-orphans; then
    echo "ROLLBACK FAILED: $previous did not become healthy" >&2
    exit 1
  fi
  if ! bash "$(release_dir "$previous")/smoke-test.sh" "$(public_domain)"; then
    echo "ROLLBACK FAILED: smoke tests fail on $previous" >&2
    exit 1
  fi
  echo "restored $previous" >&2
  exit 1
}

prune_releases() {
  local keep_now keep_prev
  keep_now="$(current_sha || true)"
  keep_prev="$(basename "$(readlink "$BASE_DIR/previous" 2>/dev/null || echo none)")"

  # Keep the newest releases plus the current and previous ones, whatever their age.
  find "$BASE_DIR/releases" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %f\n' 2>/dev/null \
    | sort -rn | tail -n +"$((KEEP_RELEASES + 1))" | cut -d' ' -f2- | while read -r name; do
    if [[ "$name" != "$keep_now" && "$name" != "$keep_prev" ]]; then
      rm -rf "$BASE_DIR/releases/$name"
    fi
  done

  docker images --format '{{.Repository}}:{{.Tag}}' | grep -E '/composable-' | while read -r image; do
    tag="${image##*:}"
    if [[ "$tag" != "$keep_now" && "$tag" != "$keep_prev" ]]; then
      docker rmi "$image" >/dev/null 2>&1 || true
    fi
  done || true
}

PREVIOUS_SHA="$(current_sha || true)"
prepare_release

echo "pulling images for $SHA"
# Rehearsal only: images that exist locally are used instead of pulling from GHCR.
if [[ "${COMPOSABLE_SKIP_PULL:-0}" == "1" ]]; then
  echo "pull skipped (COMPOSABLE_SKIP_PULL=1)"
elif ! compose_at "$SHA" pull; then
  echo "image pull failed; on the host, check that 'docker login ghcr.io' has been run with a read-only token" >&2
  exit 1
fi

echo "starting $SHA"
if ! compose_at "$SHA" up -d --wait --remove-orphans; then
  rollback "$PREVIOUS_SHA"
fi

echo "running smoke tests"
if ! bash "$(release_dir "$SHA")/smoke-test.sh" "$(public_domain)"; then
  rollback "$PREVIOUS_SHA"
fi

if [[ -n "$PREVIOUS_SHA" && "$PREVIOUS_SHA" != "$SHA" ]]; then
  switch_symlink previous "$PREVIOUS_SHA"
fi
switch_symlink current "$SHA"
prune_releases
echo "deployed $SHA"
