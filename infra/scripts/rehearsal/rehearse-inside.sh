#!/usr/bin/env bash
# Runs inside an Alpine container that has the Docker socket. It plays the EC2 host and runs the real deploy scripts.
set -euo pipefail

readonly REPO=/repo
readonly BASE=/opt/composable
readonly ENV_DIR=/etc/composable
readonly DOMAIN=rehearsal.test
readonly PROJECT=rehearsal
readonly DEPLOY="$BASE/incoming/scripts/deploy/deploy.sh"
readonly SMOKE="$BASE/incoming/scripts/deploy/smoke-test.sh"
readonly SERVICES=(gateway auth catalog cart inventory order-service analytics-service realtime-service)
readonly SHA_FIRST=1111111111111111111111111111111111111111
readonly SHA_SECOND=2222222222222222222222222222222222222222
readonly SHA_BROKEN=3333333333333333333333333333333333333333

step() { echo; echo "== $*"; }
fail() { echo "REHEARSAL FAILED: $*" >&2; exit 1; }
current_link() { basename "$(readlink "$BASE/current" 2>/dev/null || echo none)"; }
previous_link() { basename "$(readlink "$BASE/previous" 2>/dev/null || echo none)"; }

step "Install tools (docker CLI and compose plugin, coreutils, GNU find, flock, curl, openssl)"
apk add --no-cache bash curl openssl util-linux coreutils findutils docker-cli docker-cli-compose >/dev/null
docker compose version

step "Create host directories and env files"
mkdir -p "$BASE/incoming" "$ENV_DIR"
# Only the values the host would set are changed. Mongo and Redis point at the dev instances.
grep -vE '^(GHCR_OWNER|PUBLIC_DOMAIN|COMPOSABLE_ENV_DIR|RELEASE_SHA)=' "$REPO/.env" > "$ENV_DIR/base.env"
{
  cat "$ENV_DIR/base.env"
  echo "GHCR_OWNER=local"
  echo "PUBLIC_DOMAIN=$DOMAIN"
  echo "COMPOSABLE_ENV_DIR=$ENV_DIR"
} > "$ENV_DIR/compose.env"
sed -e 's#localhost:27018/composable?#host.docker.internal:27018/rehearsal?#' \
    -e 's#redis://localhost:6380#redis://redis:6379#' "$ENV_DIR/base.env" > "$ENV_DIR/service.env"
for name in "${SERVICES[@]}" realtime; do
  cp "$ENV_DIR/service.env" "$ENV_DIR/$name.env"
done
chmod 600 "$ENV_DIR"/*.env

step "Create the certificate layout the edge expects (self-signed, stands in for Let's Encrypt)"
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj "/CN=$DOMAIN" \
  -addext "subjectAltName=DNS:$DOMAIN" \
  -keyout /tmp/privkey.pem -out /tmp/fullchain.pem >/dev/null 2>&1
CERT_B64="$(base64 < /tmp/fullchain.pem | tr -d '\n')"
KEY_B64="$(base64 < /tmp/privkey.pem | tr -d '\n')"
docker run --rm -e CERT_B64="$CERT_B64" -e KEY_B64="$KEY_B64" -v /:/vmhost alpine sh -c "
  mkdir -p /vmhost/etc/letsencrypt/live/$DOMAIN /vmhost/var/www/certbot &&
  echo \"\$CERT_B64\" | base64 -d > /vmhost/etc/letsencrypt/live/$DOMAIN/fullchain.pem &&
  echo \"\$KEY_B64\" | base64 -d > /vmhost/etc/letsencrypt/live/$DOMAIN/privkey.pem &&
  chmod 644 /vmhost/etc/letsencrypt/live/$DOMAIN/fullchain.pem"

step "Tag the locally built images as release images for each SHA"
tag_release() {
  local sha="$1" name
  for name in "${SERVICES[@]}"; do
    docker tag "composable-local/$name:latest" "ghcr.io/local/composable-$name:$sha"
  done
  docker tag composable-local/edge:latest "ghcr.io/local/composable-edge:$sha"
}
tag_release "$SHA_FIRST"

step "Install the bundle the way the workflow does (tar, copy, extract)"
tar -czf /tmp/deploy-bundle.tgz -C "$REPO/infra" docker-compose.prod.yml scripts/deploy
cp /tmp/deploy-bundle.tgz "$BASE/incoming/"
(cd "$BASE/incoming" && tar -xzf deploy-bundle.tgz)

# The edge is published on the Docker host; the rehearsal reaches it through host.docker.internal.
SMOKE_RESOLVE_IP="$(getent hosts host.docker.internal | awk '{print $1; exit}')"
export COMPOSABLE_BASE_DIR="$BASE" COMPOSABLE_ENV_FILE="$ENV_DIR/compose.env"
export COMPOSABLE_PROJECT="$PROJECT" COMPOSABLE_SKIP_PULL=1
export SMOKE_RESOLVE_IP SMOKE_CACERT=/tmp/fullchain.pem

step "Deploy 1: first release (no previous release exists)"
bash "$DEPLOY" "$SHA_FIRST" || { docker compose -p "$PROJECT" logs --tail 60 nginx >&2 || true; docker inspect -f "{{json .State.Health}}" rehearsal-nginx-1 >&2 || true; fail "first deploy"; }
[[ "$(current_link)" == "$SHA_FIRST" ]] || fail "current should be the first SHA"
[[ "$(previous_link)" == "none" ]] || fail "no previous link expected after the first deploy"

step "Deploy 2: second release (previous should become the first)"
# Tags are made just before each deploy: the prune step after a deploy removes tags of releases that are not current or previous.
tag_release "$SHA_SECOND"
bash "$DEPLOY" "$SHA_SECOND" || fail "second deploy"
[[ "$(current_link)" == "$SHA_SECOND" ]] || fail "current should be the second SHA"
[[ "$(previous_link)" == "$SHA_FIRST" ]] || fail "previous should be the first SHA"

step "Deploy 3: broken release, expect rollback to the second SHA"
# The broken cart image exits at once, so `compose up --wait` must fail and trigger rollback.
tag_release "$SHA_BROKEN"
docker pull alpine:3.20 >/dev/null
docker tag alpine:3.20 "ghcr.io/local/composable-cart:$SHA_BROKEN"
if bash "$DEPLOY" "$SHA_BROKEN"; then
  fail "broken deploy should exit non-zero"
fi
[[ "$(current_link)" == "$SHA_SECOND" ]] || fail "current must still be the second SHA after rollback"
cart_image="$(docker ps --filter label=com.docker.compose.project=$PROJECT \
  --filter label=com.docker.compose.service=cart --format '{{.Image}}' | head -1)"
[[ "$cart_image" == "ghcr.io/local/composable-cart:$SHA_SECOND" ]] \
  || fail "cart should run the second SHA after rollback, got '$cart_image'"

step "Lock test: a deploy waits while another run holds the lock"
( exec 9>"$BASE/deploy.lock"; flock 9; sleep 6 ) &
holder=$!
sleep 1
start=$(date +%s)
bash "$DEPLOY" "$SHA_SECOND" >/dev/null || fail "deploy after the lock was released"
waited=$(( $(date +%s) - start ))
wait "$holder"
(( waited >= 4 )) || fail "deploy did not wait for the lock (took ${waited}s)"
echo "deploy waited for the lock and then succeeded"

step "Negative smoke test: a different host name must fail (certificate does not match)"
if SMOKE_RESOLVE_IP="$SMOKE_RESOLVE_IP" SMOKE_CACERT=/tmp/fullchain.pem bash "$SMOKE" "not-$DOMAIN" >/dev/null 2>&1; then
  fail "smoke test should fail for a host name the certificate does not cover"
fi
echo "smoke test rejected the wrong host name"

step "Status"
echo "current:  $(current_link)"
echo "previous: $(previous_link)"
docker compose -p "$PROJECT" ps --format 'table {{.Service}}\t{{.Status}}'
echo
echo "REHEARSAL PASSED"
