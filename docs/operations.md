# Operations

Day-to-day tasks for the production server after the first deploy. For the one-time setup, see [deployment-runbook.md](deployment-runbook.md). Replace each `<placeholder>` with your own value.

## 1. Certificate renewal (webroot)

Let's Encrypt certificates last 90 days. Renewal must not stop Nginx, which holds port 80 after the first deploy. The standalone method needs port 80 free, so renewals switch to the webroot method. Nginx already serves `/.well-known/acme-challenge/` from `/var/www/certbot`, and the compose file mounts that folder into the container.

Run once on the server:

```bash
sudo mkdir -p /var/www/certbot
sudo certbot certonly --webroot -w /var/www/certbot -d <your-domain> --dry-run
```

Expected: `Congratulations, all simulated renewals succeeded`. If the dry run fails with a 404 on the challenge file, check that Nginx is running and that the `/var/www/certbot` mount appears in `docker inspect composable-nginx-1`.

Then switch the saved renewal settings to webroot. `--keep-until-expiring` leaves the certificate alone and only updates how renewals run:

```bash
sudo certbot certonly --webroot -w /var/www/certbot -d <your-domain> --keep-until-expiring
sudo grep -E 'authenticator|webroot_path|renew_hook' /etc/letsencrypt/renewal/<your-domain>.conf
```

Expected: `authenticator = webroot`. The `renew_hook` line should point at the deploy hook, so each renewal re-applies the private key permissions that Nginx needs. If it is missing, add the hook to the renewal file:

```bash
sudo nano /etc/letsencrypt/renewal/<your-domain>.conf
```

Add this line to the `[renewalparams]` section. First confirm the script exists at that path with `ls /opt/composable/current/scripts/deploy/`:

```
renew_hook = /opt/composable/current/scripts/deploy/certbot-deploy.sh
```

Check the timer that runs renewals twice a day, and test the whole path:

```bash
systemctl list-timers | grep certbot
sudo certbot renew --dry-run
```

Expected: the timer is listed, and the dry run succeeds. A renewal that writes a new private key resets its permissions, so the hook must run after every renewal, not only the first.

## 2. Recovery after a failed release

Start from the failed step in GitHub, then look at the server. Do not run `docker compose down -v`: the `-v` flag deletes volumes.

```bash
docker ps -a --format 'table {{.Names}}\t{{.Status}}'
docker logs --tail 80 <container-name>
```

Common causes and fixes:

| Symptom in the logs | Cause | Fix |
| --- | --- | --- |
| `Invalid environment configuration: X: expected string` | A value is missing from the service's env file | Add it to `/etc/composable/<service>.env`, then recreate the container (below) |
| `user is not allowed to do action [createCollection] on [cluster0.x]` | The connection string names the wrong database | Put the database the user can write to after `.mongodb.net/` |
| `ECONNREFUSED` or `ENOTFOUND` from the gateway | A `SERVICE_URL_*` address is wrong or missing | Check with `docker exec composable-gateway-1 env \| grep SERVICE_URL` |
| `401` expected, `502` returned | Gateway cannot reach the auth service | Check the auth container is `Healthy`, then re-run the smoke test |

After editing an env file, recreate the container. `docker restart` reuses the values from creation time:

```bash
RELEASE_SHA=<sha> docker compose -p composable --env-file /etc/composable/compose.env \
  -f /opt/composable/releases/<sha>/docker-compose.prod.yml up -d <service>
```

Then re-run the release from GitHub, so every container passes the same checks.

### When the first release fails

The first deploy has no previous release, so the script cannot roll back. It reports `ROLLBACK IMPOSSIBLE` and leaves the containers it started running. Some visitors may reach a partly working site in that state. Decide first whether to stop the stack:

```bash
docker compose -p composable --env-file /etc/composable/compose.env \
  -f /opt/composable/releases/<sha>/docker-compose.prod.yml stop
```

`stop` keeps the containers and their volumes. Use `down` only when you are sure you want the containers removed (still without `-v`).

After any failed run, check that the temporary SSH rule was removed. In the EC2 console, open the security group → **Inbound rules**, and look for a port 22 rule whose description starts with `gha-run-`. A cancelled run can leave one behind. Remove it by hand, or with `infra/scripts/aws/revoke-stale-ssh-rules.sh` after reading what it does.

## 3. Razorpay webhook (test mode)

In the Razorpay test dashboard, **Settings** → **Webhooks** → **Add New Webhook**:

- Webhook URL: `https://<your-domain>/api/payments/webhook`
- Secret: the same value as `RAZORPAY_WEBHOOK_SECRET` in `shared.env`. Do not paste it into chat.
- Events: `payment.captured`, `payment.failed`, `order.paid`.

Razorpay tests the URL when you save, so the site must be up first. Check a test payment in the order service logs: a valid signature is accepted, and a mismatched secret shows as a signature error.

## 4. Costs and cleanup

The server runs on AWS (`t3.small`, public IPv4 address, disk). Expect roughly $22 to $25 a month at this size. The free-tier credits cover the first months, and the budget alert from the runbook tells you when spending passes your limit.

Stopping the instance stops the compute charge but not the Elastic IP or the disk. To remove everything:

1. Terminate the EC2 instance, then release the Elastic IP.
2. Delete the security group.
3. Delete the IAM user `composable-github-deploy` and its access key.
4. Delete the Atlas cluster.
5. Delete the GHCR container packages.
6. Delete the GitHub `production` environment and its secrets.
7. Remove the DuckDNS subdomain.

## 5. DuckDNS

The subdomain points at the Elastic IP, which stays the same across reboots. Only your home SSH rule depends on your home IP. If that IP changes, update the port 22 rule to the new `/32`, or SSH will stop working (the deploy is not affected).

If the DuckDNS token is exposed, reset it on the DuckDNS site, then update any script that uses it.
