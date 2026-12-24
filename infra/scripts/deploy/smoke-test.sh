#!/usr/bin/env bash
# Runs on the EC2 host against the local edge, so DNS and the public network are not needed.
# Usage: smoke-test.sh <public-domain>
set -uo pipefail

readonly DOMAIN="${1:?usage: smoke-test.sh <public-domain>}"
readonly BASE="https://${DOMAIN}"
# Rehearsal overrides these: the edge is reached through the Docker host, and the certificate is self-signed.
SMOKE_RESOLVE_IP="${SMOKE_RESOLVE_IP:-127.0.0.1}"
CURL=(curl -sS --max-time 10 --resolve "${DOMAIN}:443:${SMOKE_RESOLVE_IP}")
if [[ -n "${SMOKE_CACERT:-}" ]]; then
  CURL+=(--cacert "$SMOKE_CACERT")
fi
readonly WS_KEY="dGhlIHNhbXBsZSBub25jZQ=="
readonly EXPECTED_WS_STATUS=101
readonly EXPECTED_UNAUTHENTICATED_STATUS=401

failures=0

check_status() {
  local name="$1" path="$2" expected="$3"
  local status
  status="$("${CURL[@]}" -o /dev/null -w '%{http_code}' "${BASE}${path}" || true)"
  status="${status:-000}"
  if [[ "$status" == "$expected" ]]; then
    echo "ok    ${name} (${status})"
  else
    echo "FAIL  ${name}: expected ${expected}, got ${status}"
    failures=$((failures + 1))
  fi
}

check_body() {
  local name="$1" path="$2" needle="$3"
  local body
  body="$("${CURL[@]}" "${BASE}${path}" || true)"
  if [[ "$body" == *"$needle"* ]]; then
    echo "ok    ${name}"
  else
    echo "FAIL  ${name}: body does not contain ${needle}"
    failures=$((failures + 1))
  fi
}

check_websocket() {
  local status
  # WebSocket upgrades are HTTP/1.1 only; over HTTP/2 the Upgrade header is rejected.
  status="$("${CURL[@]}" --http1.1 -o /dev/null -w '%{http_code}' \
    -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
    -H 'Sec-WebSocket-Version: 13' -H "Sec-WebSocket-Key: ${WS_KEY}" \
    "${BASE}/socket.io/?EIO=4&transport=websocket" || true)"
  status="${status:-000}"
  if [[ "$status" == "$EXPECTED_WS_STATUS" ]]; then
    echo "ok    websocket upgrade (${status})"
  else
    echo "FAIL  websocket upgrade: expected ${EXPECTED_WS_STATUS}, got ${status}"
    failures=$((failures + 1))
  fi
}

check_status "shell page" "/" 200
check_status "health" "/healthz" 200
check_status "cart remote entry" "/remotes/cart/remoteEntry.js" 200
check_status "admin remote entry" "/remotes/admin/remoteEntry.js" 200
check_body "catalog envelope" "/api/catalog/products" '"success":true'
check_status "auth requires a session" "/api/auth/me" "$EXPECTED_UNAUTHENTICATED_STATUS"
check_websocket

if (( failures > 0 )); then
  echo "${failures} smoke check(s) failed" >&2
  exit 1
fi
echo "all smoke checks passed"
