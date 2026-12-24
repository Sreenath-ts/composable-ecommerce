# Deployment runbook

This is the one-time setup for the production server, followed by the first release. Replace every `<placeholder>` with your own value. Never paste secrets, account IDs or tokens into an issue, a chat or a commit.

## 1. Decisions

| Decision | Value used in this project |
| --- | --- |
| AWS region | `ap-south-1` (Mumbai) |
| Server | one EC2 instance, Ubuntu 24.04, `t3.small`, with an Elastic IP |
| Public address | a DuckDNS subdomain pointing at the Elastic IP |
| Database | MongoDB Atlas M0, reachable only from the server's Elastic IP |
| Images | GitHub Container Registry, tagged with the commit SHA |

## 2. AWS account

1. Create a budget alert under **Billing** → **Budgets** (monthly cost budget, with email alerts at 50%, 80% and 100%). This is the only protection against surprise charges, so set it first.
2. Do not click "Upgrade account" or "Activate advanced features" unless you have read what they change. Account verification can take up to two days for a new account; wait for it rather than working around it.
3. Use one IAM user for GitHub deploys. Do not use the root user for deploys, and turn on MFA for root.

## 3. Security group

One security group on the EC2 instance:

| Port | Source | Why |
| --- | --- | --- |
| 80 | `0.0.0.0/0` | HTTP, redirects to HTTPS and serves certificate challenges |
| 443 | `0.0.0.0/0` | HTTPS for visitors |
| 22 | your home IP `/32` | your own SSH access |

The deploy workflow adds a temporary port 22 rule for the runner's IP and removes it at the end of the run. It is tagged `gha-run=<run id>`, so a leftover rule can be found and removed. A rule left behind by a cancelled run is removed by the revoke script in `infra/scripts/aws/revoke-stale-ssh-rules.sh`.

## 4. IAM user for GitHub

1. **IAM** → **Users** → **Create user**, named `composable-github-deploy`. Do not enable console access.
2. Attach this inline policy, named `composable-ssh-rule-only`. It lets the deploy open and close port 22 on one security group and nothing else:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["ec2:AuthorizeSecurityGroupIngress", "ec2:RevokeSecurityGroupIngress"],
      "Resource": [
        "arn:aws:ec2:<REGION>:<ACCOUNT_ID>:security-group/<SG_ID>",
        "arn:aws:ec2:<REGION>:<ACCOUNT_ID>:security-group-rule/*"
      ]
    },
    {
      "Effect": "Allow",
      "Action": "ec2:CreateTags",
      "Resource": "arn:aws:ec2:<REGION>:<ACCOUNT_ID>:security-group-rule/*",
      "Condition": { "StringEquals": { "ec2:CreateAction": "AuthorizeSecurityGroupIngress" } }
    },
    {
      "Effect": "Allow",
      "Action": "ec2:DescribeSecurityGroupRules",
      "Resource": "*"
    }
  ]
}
```

The `security-group-rule/*` resource is needed because AWS authorizes each new rule as its own resource. Without it, the deploy fails with `UnauthorizedOperation`.

3. **Security credentials** → **Create access key** (use case: "Application running outside AWS"). Save the key pair. The secret is shown once.
4. Store both values only in the GitHub `production` environment (section 7).

## 5. MongoDB Atlas

1. Create an M0 cluster in a region close to `ap-south-1`.
2. **Database Access**: create a user for the app with `readWrite` on the database named in its connection string, for example `composable`. Do not use the admin user in the app.
3. **Network Access**: add the Elastic IP as `<EIP>/32`. Do not add `0.0.0.0/0`.
4. **Connect** → **Drivers**: copy the connection string and put the database name after `.mongodb.net/`. A missing or wrong name is a real failure we hit: Mongo then falls back to `cluster0`, which the user cannot write to.

## 6. DuckDNS

1. Create a subdomain at duckdns.org and point it at the Elastic IP.
2. Treat the DuckDNS token as a password. If it appears in a screenshot or chat, reset it on the DuckDNS site.

## 7. GitHub

1. **Settings** → **Environments** → create `production`. Add a required reviewer so every deploy waits for approval.
2. Repository **variables** (read by the build jobs, which have no environment):
   - the 16 build values used by `infra/docker/edge.Dockerfile`: the ports, `PUBLIC_ORIGIN`, the analytics and prefetch tuning values.
3. `production` **variables** (read by the deploy job): `AWS_REGION`, `EC2_USER`, `EC2_SECURITY_GROUP_ID`.
4. `production` **secrets**: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `EC2_HOST` (the Elastic IP), `EC2_SSH_KEY` (the deploy private key), `EC2_KNOWN_HOSTS` (the server's host key line, so the SSH step pins the server).

Build variables live at repository level, not in `production`: the edge build job has no environment, so it cannot read `production` values.

## 8. The server

1. Launch the instance with the security group from section 3 and the Elastic IP.
2. Install Docker and the Compose plugin, add the `ubuntu` user to the `docker` group, create `/opt/composable/incoming` and `/opt/composable/releases`, and add 2 GB of swap.
3. Create `/etc/composable/` with mode 600 files: `shared.env` and one copy per service (`gateway.env`, `auth.env`, `catalog.env`, `cart.env`, `inventory.env`, `order-service.env`, `analytics-service.env`, `realtime.env`), plus `compose.env`.
4. Check the required names against `.env.example`. Set `APP_ENV=production` and `COOKIE_SECURE=true`.
5. Add `SERVICE_URL_ANALYTICS=http://analytics-service:4006` to `analytics-service.env` (the service exits without it).
6. Check that the Atlas connection works from the server:

```bash
docker run --rm mongo:7 mongosh "<connection string>" --eval 'db.runCommand({ping:1})'
```

Expected: `{ ok: 1 }`. Do not print the connection string in the output.

## 9. First certificate

Port 80 must be free for this step, because nothing is running yet:

```bash
sudo certbot certonly --standalone -d <your-domain> --agree-tos -m <your-email>
sudo ls /etc/letsencrypt/live/<your-domain>/
```

Expected: `fullchain.pem` and `privkey.pem`. Later renewals use the webroot method, see [operations.md](operations.md).

## 10. First release

1. Merge the release branch into `main`. The workflow runs verify, builds the images, then waits at **Deploy to production** for approval.
2. Approve the deploy and watch the **Run the deploy on the host** step. It starts the containers, waits for each to become healthy, then runs the smoke tests.
3. Expected: every container shows `Healthy`, then `all smoke checks passed`.
4. If it fails, read [operations.md](operations.md) under "Recovery after a failed release" before running it again.

Check the site: the shop loads, a product appears, sign-in works, and the admin dashboard opens after you sign in as the admin.
