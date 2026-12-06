# Deploying RagTrace

This guide puts RagTrace online with free plans:

| Part | Service | Address (example) |
|---|---|---|
| Website (frontend) | Vercel | `https://ragtrace.vercel.app` |
| API (backend) | Hugging Face Spaces (Docker) | `https://your-name-ragtrace-api.hf.space` |
| Database, sign-in, PDF storage | Supabase | `https://abcd1234.supabase.co` |
| Bot protection | Cloudflare Turnstile | — |

Follow the steps in order: some need an address created in an earlier step.

**Keep secrets out of chats, code, and screenshots.** You'll type each secret only into the service that needs it. Which values are which:

| Value | Secret? | Goes into |
|---|---|---|
| Anthropic API key | **Secret** | Hugging Face Space secret only |
| Database password / connection string | **Secret** | Hugging Face Space secret, and your terminal once |
| Hugging Face access token | **Secret** | GitHub repository secret only |
| Turnstile secret key | **Secret** | Supabase dashboard only |
| Supabase **secret** key (`sb_secret_…`, "service_role") | **Secret** | Nowhere: RagTrace never needs it |
| Supabase URL, **publishable** key, Turnstile **site** key, the two web addresses | Public | Where each step says |

---

## 1. Supabase: database, sign-in, and storage

### 1.1 Create the project

1. In the [Supabase dashboard](https://supabase.com/dashboard), open your **Personal projects** organization → **New project**.
2. Name: `ragtrace`. Region: **East US (North Virginia)** is a good default (close to where Hugging Face usually runs Spaces). It only affects speed a little.
3. **Database password:** click **Generate a password** and save it in your password manager. A generated password (letters and numbers) avoids characters that need escaping in a connection string.
4. Create the project and wait until it's ready.

### 1.2 Create the tables, bucket, and security rules

From the repository root, in your terminal:

```bash
supabase login                               # opens the browser once
supabase link --project-ref <project-ref>    # the id in the project's URL: supabase.com/dashboard/project/<project-ref>
supabase db push                             # asks for the database password
```

`db push` applies every file in `supabase/migrations/`: the tables, row-level security, usage limits, and the private `documents` storage bucket. Check: **Table Editor** lists `documents`, `document_chunks`, `usage_events`; **Storage** lists a private `documents` bucket.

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
- **Connection string → Session pooler** (secret: it contains the password). Use the **session pooler**, not "Direct connection": Hugging Face connects over IPv4, and the direct connection is IPv6-only. It looks like
  `postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`.

---

## 2. Hugging Face: the API

### 2.1 Create the Space

1. Sign up at [huggingface.co](https://huggingface.co) (free).
2. **New Space**: name `ragtrace-api`, SDK **Docker** (blank template), hardware **CPU basic (free)**, visibility **Public**.
   It must be public: the website calls it from visitors' browsers. Only the code is visible (it's already public on GitHub); secrets stay hidden.
3. Its API address is `https://<your-hf-name>-ragtrace-api.hf.space` (shown under **⋮ → Embed this Space**).

### 2.2 Settings and secrets

In the Space: **Settings → Variables and secrets**.

**Secrets** (hidden after saving):

| Name | Value |
|---|---|
| `ANTHROPIC_API_KEY` | Your Anthropic API key |
| `DATABASE_URL` | The **session pooler** connection string from 1.4, with your password in it |

**Variables**:

| Name | Value |
|---|---|
| `ANTHROPIC_MODEL` | The Claude model you use locally (a Haiku model keeps costs low) |
| `SUPABASE_URL` | Project URL from 1.4 |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key from 1.4 |
| `CORS_ALLOWED_ORIGINS` | `https://example.invalid` for now; the real website address in step 4 |

The usage limits and cleanup settings have sensible defaults (see the README's "Deployment settings").

### 2.3 Let GitHub deploy to the Space

1. Hugging Face → **Settings → Access Tokens → Create new token → Fine-grained**. Name `rag-trace-github-deploy`. Under **Repositories permissions**, add **only** your `ragtrace-api` Space with **Write** access. Create and copy it.
2. GitHub → the `rag-trace` repository → **Settings → Secrets and variables → Actions**:
   - **Secrets** tab → New repository secret: `HF_TOKEN` = the token. (Then close the page; don't save the token elsewhere.)
   - **Variables** tab → New repository variable: `HF_SPACE` = `<your-hf-name>/ragtrace-api`.
   - **Variables** tab → New repository variable: `RAGTRACE_API_URL` = `https://<your-hf-name>-ragtrace-api.hf.space`.
3. GitHub → **Actions → Deploy backend → Run workflow** (branch `main`).

From now on, every merge to `main` that passes CI deploys the backend automatically (`.github/workflows/deploy-backend.yml`).

### 2.4 Check it

The Space's **Logs** tab shows the Docker build (about 5–10 minutes the first time), then the samples loading:

```
Loaded the-way-to-wealth.pdf (The Way to Wealth): … passages.
…
INFO:     app.services.cleanup: Cleanup finished: {…}
INFO:     Uvicorn running on http://0.0.0.0:7860
```

Then open `https://<your-hf-name>-ragtrace-api.hf.space/health/db`: it should say `"status":"connected"`.

If `Cleanup finished` is replaced by an error mentioning `auth.users`, the hosted database doesn't let the backend remove old guest sign-ins. Everything else still works; mention it so it can be fixed.

---

## 3. Vercel: the website

1. Sign up at [vercel.com](https://vercel.com) with your GitHub account.
2. **Add New → Project** → import `rag-trace`.
3. **Root Directory: `frontend`**. Framework: Vite (detected; `frontend/vercel.json` sets the rest).
4. **Environment Variables** (all public; they're built into the website):

   | Name | Value |
   |---|---|
   | `VITE_API_BASE_URL` | `https://<your-hf-name>-ragtrace-api.hf.space` |
   | `VITE_SUPABASE_URL` | Project URL from 1.4 |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key from 1.4 |

5. **Deploy**. Note the address, e.g. `https://ragtrace.vercel.app` (Project → **Domains**).

Vercel redeploys automatically on every merge to `main`. Preview deployments of pull requests can't call the API (it only allows the main address), which is expected.

---

## 4. Connect the pieces

1. **Hugging Face Space** → Settings → Variables: set `CORS_ALLOWED_ORIGINS` to the website address, e.g. `https://ragtrace.vercel.app` (no trailing slash). The Space restarts.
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

- **Keep active** (`.github/workflows/keep-active.yml`) calls the API every 3 days so the free Supabase project doesn't pause and the Space wakes up. If a run fails, GitHub emails you.
- GitHub turns scheduled workflows off after **60 days without commits** to the repository. It emails you first; turn it back on under **Actions → Keep active → Enable workflow**.
- If the Supabase project paused anyway: dashboard → **Restore project** (possible for about 90 days), then restart the Space (**Settings → Restart this Space**).
- The first visit after the Space has slept shows **"Waking up the RagTrace server…"** for a minute or two. That's expected.
- To update the database schema later: add a migration, then `supabase db push` (after it's merged).
- If a secret leaks, replace it at its source (Anthropic, Hugging Face, Cloudflare, or Supabase's database password) and update it where it's used.

## Turning on email confirmation later

Supabase's built-in email sender only delivers to members of your Supabase organization, so confirmation emails need your own sender. Without a domain, the simplest is a separate Gmail account for RagTrace:

1. Create the Gmail account, turn on 2-step verification, then create an **app password** (Google Account → Security → App passwords).
2. Supabase → Authentication → **Emails → SMTP Settings**: enable custom SMTP: host `smtp.gmail.com`, port `465`, username = that Gmail address, password = the app password, sender name `RagTrace`.
3. Authentication → Sign In / Providers → Email: turn **Confirm email** on.

The app already handles it: after signing up, it asks people to check their email.
