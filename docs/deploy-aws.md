# Deploy Billora with GitHub Actions

```text
[GitHub main] → [Actions: test, build, ZIP] → [Amplify Hosting]
                                                     ↓
                                              [User browser]
                                                     ↕ HTTPS
                                            [EC2: Caddy proxy]
                                                     ↕
                                   [Open-source Supabase Docker]
                                       [Auth · API · PostgreSQL]
```

GitHub Actions builds and publishes the frontend. Provision EC2 and apply database migrations separately. This guide uses a manually deployed Amplify Hosting app so the workflow can publish its own build artifact. [Amplify manual deployment guide](https://docs.aws.amazon.com/amplify/hosting/userguide/manual-deploys.html)

## 1. Create the GitHub repo and Amplify app

1. Create an empty private repository on GitHub, for example `OWNER/billora`. Keep `main` as the production branch.
2. In Windows PowerShell, sign in to AWS CLI with an account or role that can create Amplify resources. The example uses Mumbai. Set the region you want to deploy to.
3. Run these commands once. Copy the Amplify app ID and frontend URL from the output. If you already have a manually deployed Amplify app with a `main` branch, use its app ID and URL.

```powershell
$region = 'ap-south-1'
aws sts get-caller-identity

$appJson = aws amplify create-app --name billora --platform WEB --region $region --query app --output json
if ($LASTEXITCODE -ne 0) { throw 'Amplify app creation failed.' }
$app = $appJson | ConvertFrom-Json
$appId = $app.appId

aws amplify create-branch --app-id $appId --branch-name main --stage PRODUCTION --no-enable-auto-build --region $region --query branch.branchName --output text
if ($LASTEXITCODE -ne 0) { throw 'Amplify branch creation failed.' }
$appId
"https://main.$($app.defaultDomain)"
```

[Create an Amplify Hosting app](https://docs.aws.amazon.com/cli/latest/reference/amplify/create-app.html), [Create an Amplify branch](https://docs.aws.amazon.com/cli/latest/reference/amplify/create-branch.html)

## 2. Start open-source Supabase on EC2

1. Launch an **Ubuntu 24.04 LTS** EC2 instance. Supabase recommends **8 GB RAM, 4 CPU cores and 80 GB storage** for its full Docker stack. Configure EBS storage and associate an **Elastic IP**.
2. In the EC2 security group, allow **TCP 80 and 443** for the HTTPS proxy. Allow **TCP 22** from your own public IP for SSH and SCP. Keep the database and raw gateway ports private.
3. At your DNS provider, create an **A record** such as `api.yourdomain.com` pointing to the Elastic IP. Wait for it to resolve.
4. Connect to the instance from PowerShell. Replace the key path and IP with your own.

```powershell
ssh -i "C:\Keys\billora-ec2.pem" ubuntu@EC2_PUBLIC_IP
```

5. On **EC2**, install the official Supabase Docker stack. The installer can install Docker, create the project directory and generate keys. If it installs Docker and grants group access, disconnect and reconnect before running Docker commands.

```bash
curl -fsSL https://supabase.link/setup.sh -o supabase-setup.sh
less supabase-setup.sh
sh supabase-setup.sh
cd ~/supabase-project
nano .env
```

Keep the generated values and update these settings in the server's `.env`. Replace the example API and frontend URLs. For email confirmation and password resets, set your SMTP provider's `SMTP_ADMIN_EMAIL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_SENDER_NAME`.

```dotenv
SUPABASE_PUBLIC_URL=https://api.yourdomain.com
API_EXTERNAL_URL=https://api.yourdomain.com/auth/v1
PROXY_DOMAIN=api.yourdomain.com
SITE_URL=https://main.YOUR_APP_ID.amplifyapp.com
ADDITIONAL_REDIRECT_URLS=https://main.YOUR_APP_ID.amplifyapp.com/
ENABLE_EMAIL_SIGNUP=true
ENABLE_EMAIL_AUTOCONFIRM=false
```

Enable the bundled Caddy configuration, start Supabase and verify the Auth endpoint. An HTTP 401 for the unauthenticated endpoint confirms the request reached the gateway over HTTPS. Read only the publishable key for the frontend. Keep the server's `.env` on EC2.

```bash
sh run.sh config add caddy
sh run.sh start
sh run.sh status
curl -I https://api.yourdomain.com/auth/v1/
grep '^SUPABASE_PUBLISHABLE_KEY=' .env
```

[Supabase Docker installation and SMTP settings](https://supabase.com/docs/guides/self-hosting/docker), [Supabase HTTPS guide](https://supabase.com/docs/guides/self-hosting/self-hosted-proxy-https), [EC2 Elastic IPs](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/elastic-ip-addresses-eip.html)

## 3. Apply the Billora migration

Run the first command from the Billora folder in **Windows PowerShell** to copy the migration to EC2.

```powershell
scp -i "C:\Keys\billora-ec2.pem" .\supabase\migrations\20261221182001_billing_workspace.sql ubuntu@EC2_PUBLIC_IP:billora-workspace.sql
```

On **EC2**, run the migration once against the new Supabase database. The transaction rolls back if a statement fails. Reload the API schema and verify that the documents table and invoice function exist.

```bash
cd ~/supabase-project
docker compose exec -T db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 --single-transaction --file=- < ~/billora-workspace.sql
docker compose exec -T db psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -c "NOTIFY pgrst, 'reload schema';"
docker compose exec -T db psql -X -U postgres -d postgres -c "select to_regclass('public.documents'), to_regprocedure('public.save_billing_document(jsonb)');"
```

The migration creates the schema and calculates invoice totals in the database. If you have local business data to move, handle that as a separate migration. For future schema changes, back up Postgres and apply only the new migration files before deploying frontend code that uses them. [Supabase self-hosted PostgreSQL access](https://supabase.com/docs/guides/self-hosting/accessing-postgres)

## 4. Give GitHub Actions access to Amplify

In **AWS IAM → Identity providers**, add or reuse the OpenID Connect provider `https://token.actions.githubusercontent.com` with audience `sts.amazonaws.com`. In **IAM → Roles**, create a role named `BilloraAmplifyDeploy` using **Custom trust policy**. Replace `AWS_ACCOUNT_ID` and the GitHub repository identifiers.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::AWS_ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "repo:OWNER@OWNER_ID/REPO@REPO_ID:ref:refs/heads/main"
        }
      }
    }
  ]
}
```

New GitHub.com repositories use the subject with numeric owner and repository IDs. With an authenticated GitHub CLI, this command prints the subject to paste into the trust policy.

```powershell
gh api repos/OWNER/REPO --jq '"repo:\(.owner.login)@\(.owner.id)/\(.name)@\(.id):ref:refs/heads/main"'
```

For an older repository that still uses the legacy subject format, use `repo:OWNER/REPO:ref:refs/heads/main`. [GitHub Actions OIDC for AWS](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)

On the same role, add this **inline permissions policy**. Replace `AWS_REGION`, `AWS_ACCOUNT_ID` and `APP_ID` with their values.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["amplify:CreateDeployment", "amplify:StartDeployment"],
      "Resource": "arn:aws:amplify:AWS_REGION:AWS_ACCOUNT_ID:apps/APP_ID/branches/main"
    },
    {
      "Effect": "Allow",
      "Action": "amplify:GetJob",
      "Resource": "arn:aws:amplify:AWS_REGION:AWS_ACCOUNT_ID:apps/APP_ID/branches/main/jobs/*"
    }
  ]
}
```

Copy the role ARN. The workflow uses temporary AWS credentials and uploads the ZIP to Amplify's signed URL. [AWS Amplify IAM permissions](https://docs.aws.amazon.com/service-authorization/latest/reference/list_amplify.html), [Amplify CreateDeployment](https://docs.aws.amazon.com/amplify/hosting/APIReference/API_CreateDeployment.html)

## 5. Configure GitHub and deploy

In the GitHub repo, open **Settings → Secrets and variables → Actions → Variables**. Add these repository variables.

| Variable | Value |
| --- | --- |
| `AWS_REGION` | Amplify app region, for example `ap-south-1` |
| `AWS_DEPLOY_ROLE_ARN` | ARN of the `BilloraAmplifyDeploy` IAM role |
| `AMPLIFY_APP_ID` | Amplify app ID from step 1 |
| `VITE_SUPABASE_URL` | Your EC2 gateway URL, for example `https://api.yourdomain.com` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Self-hosted Supabase key starting with `sb_publishable_` |

GitHub Actions injects the two Vite variables when building the browser bundle. Use the Supabase **publishable** key here. [Supabase client API keys](https://supabase.com/docs/guides/getting-started/api-keys)

From the Billora folder, initialize Git and push the project to the empty repository. If Git is already set up, commit and push the deployment files to `main` using your existing remote.

```powershell
git init -b main
git add .
git status --short
git commit -m "Add Billora and AWS deployment workflow"
git remote add origin https://github.com/OWNER/REPO.git
git push -u origin main
```

The [workflow](../.github/workflows/deploy-amplify.yml) runs tests and builds on pull requests. A push or merge to `main` also uploads the ZIP and waits for Amplify to report a successful deployment. You can rerun the deployment under **GitHub → Actions → Billora CI and Amplify deploy → Run workflow**, choosing `main`.

## 6. Verify the live deployment

1. Open **GitHub → Actions** and check that both jobs are green. Open **AWS Amplify Hosting → Billora → main** and confirm the job succeeded.
2. Open the Amplify URL and create a Billora account. Confirm the email, sign in, add a customer and save an invoice. Reload the page and verify that the invoice is still there.
3. Future pushes to `main` update the frontend on the same URL. Keep Supabase backups, SMTP credentials and Docker updates on the EC2 side.

If login redirects to localhost or the wrong domain, check `SITE_URL` and `ADDITIONAL_REDIRECT_URLS` on EC2, then run `sh run.sh recreate`. If Amplify denies the deploy, check the GitHub OIDC subject, AWS region, app ID and the `main` branch ARN in the IAM policy.
