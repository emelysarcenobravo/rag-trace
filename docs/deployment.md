# Deploying RagTrace

This guide puts RagTrace online with free plans:

| Part | Service | Address (example) |
|---|---|---|
| Website (frontend) | Vercel | `https://ragtrace.vercel.app` |
| API (backend) | Google Cloud Run (Docker) | `https://ragtrace-api-123456789012.us-east4.run.app` |
| Database, sign-in, PDF storage | Supabase | `https://abcd1234.supabase.co` |
| Bot protection | Cloudflare Turnstile | — |

Follow the steps in order: some need an address created in an earlier step.

**Keep secrets out of chats, code, and screenshots.** You'll type each secret only into the service that needs it. Which values are which:

| Value | Secret? | Goes into |
|---|---|---|
| Anthropic API key | **Secret** | Google Secret Manager only |
| Database password / connection string | **Secret** | Google Secret Manager, and your terminal once |
| Turnstile secret key | **Secret** | Supabase dashboard only |
| Supabase **secret** key (`sb_secret_…`, "service_role") | **Secret** | Nowhere: RagTrace never needs it |
| Supabase URL, **publishable** key, Turnstile **site** key, Google Cloud project id, the two web addresses | Public | Where each step says |

GitHub never gets a Google password or key: it signs in to Google Cloud with a short-lived token that only works for this repository's `main` branch.

---

## 1. Supabase: database, sign-in, and storage

### 1.1 Create the project

1. In the [Supabase dashboard](https://supabase.com/dashboard), open your **Personal projects** organization → **New project**.
2. Name: `ragtrace`. Region: **East US (North Virginia)** is a good default (close to the API's Cloud Run region, `us-east4`). It only affects speed a little.
3. **Database password:** click **Generate a password** and save it in your password manager. A generated password (letters and numbers) avoids characters that need escaping in a connection string.
4. Create the project and wait until it's ready.

### 1.2 Create the tables, bucket, and security rules

From the repository root, in your terminal:

```bash
supabase login                               # opens the browser once
supabase link --project-ref <project-ref>    # the id in the project's URL: supabase.com/dashboard/project/<project-ref>
supabase db push --remote                    # asks for the database password
```

`db push --remote` applies every file (without `--remote`, newer CLI versions update your *local* database instead) in `supabase/migrations/`: the tables, row-level security, usage limits, and the private `documents` storage bucket. Check: **Table Editor** lists `documents`, `document_chunks`, `usage_events`; **Storage** lists a private `documents` bucket.

### 1.3 Sign-in settings

In **Authentication**:

1. **Sign In / Providers**:
   - **Allow anonymous sign-ins: on** (needed for the demo and guests).
   - **Email** provider: on. **Confirm email: off** (for now; see "Turning on email confirmation" below).
   - Minimum password length: **8** (matches the app).
2. **URL Configuration**: leave for now; you'll set it in step 4.

### 1.4 Note these values

Under **Project Settings → API Keys** and the **Connect** button at the top:

- **Project URL**, e.g. `https://abcd1234.supabase.co` (public).
- **Publishable key**, `sb_publishable_…` (public).
- **Connection string → Session pooler** (secret: it contains the password). Use the **session pooler**, not "Direct connection": Cloud Run connects over IPv4, and the direct connection is IPv6-only. It looks like
  `postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`.

---

## 2. Google Cloud Run: the API

Cloud Run runs the backend's Docker image and stops it when nobody uses it, so a portfolio demo stays within the free monthly allowance. (Hugging Face Spaces used to be free for this, but since mid-2026 Docker Spaces need a paid plan.)

### 2.1 Create the project and a budget alert

1. Go to [console.cloud.google.com](https://console.cloud.google.com) and sign in. Google asks for a **credit card**, even for free use. New accounts start a free trial with credits; when it ends, Google asks you to **activate a full account** to keep things running. The free allowance still applies after that.
2. Project picker (top left) → **New project**. Name: `ragtrace`. Note the **Project ID** it shows (it may have numbers added, e.g. `ragtrace-482915`).
3. **Billing → Budgets & alerts → Create budget**: scope this project, amount **$1**, alerts at 50%, 90%, 100%. A budget only emails you; it doesn't stop anything. The deploy limits the API to one server (`--max-instances=1`), which keeps costs small even with lots of traffic.

### 2.2 Set up Google Cloud (Cloud Shell)

Open **Cloud Shell** (the `>_` icon, top right of the console). It's a terminal in the browser with `gcloud` already signed in. Paste each block and press Enter.

Choose the project and turn on the services RagTrace uses (replace `<project-id>`):

```bash
gcloud config set project <project-id>
PROJECT_ID=$(gcloud config get-value project)
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
REGION=us-east4

gcloud services enable run.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com
```

If Cloud Shell disconnects later, run the first four lines again: the other blocks use `PROJECT_ID`, `PROJECT_NUMBER`, and `REGION`.

Create a place for the Docker images, keeping only the two newest (older ones would slowly cost storage):

```bash
gcloud artifacts repositories create ragtrace --repository-format=docker \
  --location="$REGION" --description="RagTrace API images"

cat > cleanup-policy.json <<'EOF'
[
  {"name": "keep-newest", "action": {"type": "Keep"}, "mostRecentVersions": {"keepCount": 2}},
  {"name": "delete-old", "action": {"type": "Delete"}, "condition": {"tagState": "any", "olderThan": "1d"}}
]
EOF
gcloud artifacts repositories set-cleanup-policies ragtrace --location="$REGION" \
  --policy=cleanup-policy.json --no-dry-run
```

Create two service accounts (identities for programs, not people): one that the API runs as, and one that GitHub deploys with:

```bash
gcloud iam service-accounts create ragtrace-api --display-name="RagTrace API"
gcloud iam service-accounts create github-deploy --display-name="GitHub Actions deploy"
```

### 2.3 Store the two secrets

In the console: **Security → Secret Manager → Create secret**. Create two, pasting each value into the **Secret value** box (not into Cloud Shell, so it never lands in a shell history):

| Name | Secret value |
|---|---|
| `ragtrace-anthropic-api-key` | Your Anthropic API key |
| `ragtrace-database-url` | The **session pooler** connection string from 1.4, with your password in it |

Then let only the API read them (Cloud Shell):

```bash
for SECRET in ragtrace-anthropic-api-key ragtrace-database-url; do
  gcloud secrets add-iam-policy-binding "$SECRET" \
    --member="serviceAccount:ragtrace-api@$PROJECT_ID.iam.gserviceaccount.com" \
    --role=roles/secretmanager.secretAccessor
done
```

### 2.4 Let GitHub deploy, without a stored key

This sets up **Workload Identity Federation**: Google Cloud trusts GitHub's short-lived token, but only for the `main` branch of `emelysarcenobravo/rag-trace`.

```bash
gcloud iam workload-identity-pools create github --location=global \
  --display-name="GitHub Actions"

gcloud iam workload-identity-pools providers create-oidc rag-trace \
  --location=global --workload-identity-pool=github \
  --display-name="rag-trace repository" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
  --attribute-condition="assertion.repository == 'emelysarcenobravo/rag-trace' && assertion.ref == 'refs/heads/main'"

# GitHub (main branch of this repository only) may act as github-deploy.
gcloud iam service-accounts add-iam-policy-binding "github-deploy@$PROJECT_ID.iam.gserviceaccount.com" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/emelysarcenobravo/rag-trace"

# github-deploy may upload images, deploy to Cloud Run, and start the API as ragtrace-api.
gcloud artifacts repositories add-iam-policy-binding ragtrace --location="$REGION" \
  --member="serviceAccount:github-deploy@$PROJECT_ID.iam.gserviceaccount.com" \
  --role=roles/artifactregistry.writer
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:github-deploy@$PROJECT_ID.iam.gserviceaccount.com" \
  --role=roles/run.developer --condition=None
gcloud iam service-accounts add-iam-policy-binding "ragtrace-api@$PROJECT_ID.iam.gserviceaccount.com" \
  --member="serviceAccount:github-deploy@$PROJECT_ID.iam.gserviceaccount.com" \
  --role=roles/iam.serviceAccountUser

# Print the value for GitHub's GCP_WORKLOAD_IDENTITY_PROVIDER variable:
echo "projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/providers/rag-trace"
```

### 2.5 GitHub settings

GitHub → the `rag-trace` repository → **Settings → Secrets and variables → Actions → Variables** tab. Add these **repository variables** (all public values; there are no GitHub secrets for this step):

| Name | Value |
|---|---|
| `GCP_PROJECT_ID` | The project id from 2.1 |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | The line printed at the end of 2.4 |
| `ANTHROPIC_MODEL` | The Claude model you use locally (a Haiku model keeps costs low) |
| `SUPABASE_URL` | Project URL from 1.4 |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key from 1.4 |
| `CORS_ALLOWED_ORIGINS` | `https://example.invalid` for now; the real website address in step 4 |

The usage limits and cleanup settings have sensible defaults (see the README's "Deployment settings").

### 2.6 First deploy

1. GitHub → **Actions → Deploy backend → Run workflow** (branch `main`). It builds the image (about 5 minutes) and deploys it. The last line of the **Deploy to Cloud Run** step prints the API's address, e.g. `https://ragtrace-api-123456789012.us-east4.run.app`.
2. Make the API public, so visitors' browsers can call it (once; Cloud Shell):

   ```bash
   gcloud run services add-iam-policy-binding ragtrace-api --region="$REGION" \
     --member=allUsers --role=roles/run.invoker
   ```

   This only lets anyone *call* the API, as the website needs. Sign-in, usage limits, and per-user document rules still apply to every request.
3. GitHub → Variables: add `RAGTRACE_API_URL` = the API's address (for the keep-active job).

From now on, every merge to `main` that passes CI deploys the backend automatically (`.github/workflows/deploy-backend.yml`).

### 2.7 Check it

Console → **Cloud Run → ragtrace-api → Logs** shows the server starting and, the first time, the samples loading:

```
Loaded the-way-to-wealth.pdf (The Way to Wealth): … passages.
…
INFO:     app.services.cleanup: Cleanup finished: {…}
INFO:     Uvicorn running on http://0.0.0.0:8080
```

Then open `<API address>/health/db`: it should say `"status":"connected"`.

If `Cleanup finished` is replaced by an error mentioning `auth.users`, the hosted database doesn't let the backend remove old guest sign-ins. Everything else still works; mention it so it can be fixed.

---

## 3. Vercel: the website

1. Sign up at [vercel.com](https://vercel.com) with your GitHub account.
2. **Add New → Project** → import `rag-trace`.
3. **Root Directory: `frontend`**. Framework: Vite (detected; `frontend/vercel.json` sets the rest).
4. **Environment Variables** (all public; they're built into the website):

   | Name | Value |
   |---|---|
   | `VITE_API_BASE_URL` | The API address from 2.6 (no trailing slash) |
   | `VITE_SUPABASE_URL` | Project URL from 1.4 |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key from 1.4 |

5. **Deploy**. Note the address, e.g. `https://ragtrace.vercel.app` (Project → **Domains**).

Vercel redeploys automatically on every merge to `main`. Preview deployments of pull requests can't call the API (it only allows the main address), which is expected.

---

## 4. Connect the pieces

1. **GitHub** → Settings → Secrets and variables → Actions → Variables: set `CORS_ALLOWED_ORIGINS` to the website address, e.g. `https://ragtrace.vercel.app` (no trailing slash). Then **Actions → Deploy backend → Run workflow**, so the API gets the new setting.
2. **Supabase** → Authentication → **URL Configuration**:
   - **Site URL**: the website address.
   - **Redirect URLs**: add the website address.

---

## 5. Cloudflare Turnstile: bot protection

Do these in order, so sign-in never breaks in between.

1. Sign up at [cloudflare.com](https://dash.cloudflare.com/sign-up) (free) → **Turnstile → Add widget**. Name `RagTrace`, hostname: your website's domain, e.g. `ragtrace.vercel.app`. Widget mode: **Managed**. Create.
2. You get a **site key** (public) and a **secret key** (secret).
3. **Vercel** → Project → Settings → Environment Variables: add `VITE_TURNSTILE_SITE_KEY` = the site key. Then **Deployments → ⋯ → Redeploy** the latest production deployment (variables only apply to new builds).
4. Open the website: the welcome page shows the security check.
5. **Supabase** → Authentication → **Attack Protection**: turn on **CAPTCHA protection**, provider **Turnstile**, paste the **secret key**. Save.

Now Supabase refuses sign-ins, sign-ups, and guest or demo sessions without a passed check.

---

## 6. Final checks

In a private browser window, on the website:

- [ ] **Try the demo** → a suggested question answers (from the saved answers: no Anthropic cost).
- [ ] **Continue as guest** → upload a small PDF → ask about it → the sources open.
- [ ] Guest uploads have **no** Download button; samples do.
- [ ] **Create an account** → upload → **Download PDF** returns the same file.
- [ ] In a second private window, as another guest: the first person's documents aren't listed.
- [ ] GitHub → Actions → **Keep active → Run workflow** succeeds.

Then:

- **Anthropic Console → Limits**: set a monthly spend limit you're comfortable with.
- Add a monthly reminder to open the website.

---

## Keeping it running

- **Keep active** (`.github/workflows/keep-active.yml`) calls the API every 3 days so the free Supabase project doesn't pause. If a run fails, GitHub emails you.
- GitHub turns scheduled workflows off after **60 days without commits** to the repository. It emails you first; turn it back on under **Actions → Keep active → Enable workflow**.
- If the Supabase project paused anyway: dashboard → **Restore project** (possible for about 90 days). The API reconnects on its next request.
- The first visit after the API has slept shows **"Waking up the RagTrace server…"** for a short while (usually under a minute). That's expected.
- To change an API setting, update its GitHub variable and run **Deploy backend**; to change a secret, add a new version in Secret Manager and run **Deploy backend** (new servers read the latest version).
- Old guest data is cleaned up each time the server starts (at least every 3 days, thanks to Keep active). While it's idle, Cloud Run pauses the server's CPU, so the hourly cleanup only runs while people are using it.
- To update the database schema later: add a migration, then `supabase db push` (after it's merged).
- If a secret leaks, replace it at its source (Anthropic, Cloudflare, or Supabase's database password) and update it where it's used.

## Turning on email confirmation later

Supabase's built-in email sender only delivers to members of your Supabase organization, so confirmation emails need your own sender. Without a domain, the simplest is a separate Gmail account for RagTrace:

1. Create the Gmail account, turn on 2-step verification, then create an **app password** (Google Account → Security → App passwords).
2. Supabase → Authentication → **Emails → SMTP Settings**: enable custom SMTP: host `smtp.gmail.com`, port `465`, username = that Gmail address, password = the app password, sender name `RagTrace`.
3. Authentication → Sign In / Providers → Email: turn **Confirm email** on.

The app already handles it: after signing up, it asks people to check their email.
