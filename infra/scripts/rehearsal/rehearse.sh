#!/usr/bin/env bash
# Host-side driver for the deploy rehearsal on Docker Desktop. Run from Git Bash in the repository root.
# It starts a throwaway MongoDB, runs the rehearsal container with the Docker socket, then removes the
# throwaway MongoDB and the rehearsal stack. The rehearsal stack's project name is separate from the
# local stack, so the local stack is not touched.
set -euo pipefail

REPO_WINDOWS_PATH="$(cd "$(dirname "$0")/../../.." && pwd -W)"
MONGO_ENV_FILE="$(mktemp)"
cleanup() {
  rm -f "$MONGO_ENV_FILE"
  docker rm -f rehearsal-mongo >/dev/null 2>&1 || true
  docker ps -aq --filter label=com.docker.compose.project=rehearsal | xargs -r docker rm -f >/dev/null 2>&1 || true
  docker network ls -q --filter label=com.docker.compose.project=rehearsal | xargs -r docker network rm >/dev/null 2>&1 || true
  docker volume ls -q --filter label=com.docker.compose.project=rehearsal | xargs -r docker volume rm >/dev/null 2>&1 || true
}
trap cleanup EXIT

grep -E '^MONGO_ROOT_(USERNAME|PASSWORD)=' "$REPO_WINDOWS_PATH/.env" \
  | sed -e 's/^MONGO_ROOT_USERNAME=/MONGO_INITDB_ROOT_USERNAME=/' \
        -e 's/^MONGO_ROOT_PASSWORD=/MONGO_INITDB_ROOT_PASSWORD=/' > "$MONGO_ENV_FILE"

docker rm -f rehearsal-mongo >/dev/null 2>&1 || true
docker run -d --name rehearsal-mongo --env-file "$MONGO_ENV_FILE" -p 127.0.0.1:27018:27017 mongo:7 >/dev/null
for _ in $(seq 1 30); do
  if docker exec rehearsal-mongo mongosh --quiet --eval 'db.adminCommand("ping").ok' >/dev/null 2>&1; then
    break
  fi
  sleep 2
done
echo "throwaway mongo is up"

MSYS_NO_PATHCONV=1 docker run --rm \
  -v "${REPO_WINDOWS_PATH}:/repo:ro" \
  -v /var/run/docker.sock:/var/run/docker.sock \
  alpine:3.20 sh -c "apk add --no-cache bash >/dev/null && bash /repo/infra/scripts/rehearsal/rehearse-inside.sh"
