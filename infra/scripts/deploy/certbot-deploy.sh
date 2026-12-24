#!/usr/bin/env bash
# Certbot deploy hook, run on the host after each successful renewal.
# The private key stays readable only by root and the Nginx group (GID 101), never world-readable.
set -euo pipefail

readonly NGINX_GROUP_ID=101
readonly LIVE_DIR=/etc/letsencrypt/live

for domain_dir in "$LIVE_DIR"/*/; do
  chgrp "$NGINX_GROUP_ID" "${domain_dir}privkey.pem" 2>/dev/null || true
  chmod 640 "${domain_dir}privkey.pem" 2>/dev/null || true
done

docker compose -p composable --env-file /etc/composable/compose.env \
  -f /opt/composable/current/docker-compose.prod.yml exec -T nginx nginx -s reload
