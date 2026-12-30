# RagTrace

**Ask your PDFs questions and check every answer.** RagTrace is a Retrieval-Augmented Generation (RAG) research assistant: it finds the passages in your documents that are relevant to a question, has Claude answer from those passages only, and shows the document, page, and passage behind every claim.

**Live demo: [rag-trace-eta.vercel.app](https://rag-trace-eta.vercel.app)**: click **Try the demo** to ask questions about five public-domain sample documents, no sign-up needed. (If nobody has used it for a while, the server takes a few seconds to wake up.)

![RagTrace demo: asking a question about a sample document, reading the cited answer and its source passages, then browsing the sample documents](docs/images/ragtrace-demo.gif)

## Table of Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Project Structure](#project-structure)
- [Documentation](#documentation)
- [Getting Started](#getting-started)
- [Sample documents (demo workspace)](#sample-documents-demo-workspace)
- [Database Setup](#database-setup)
- [Testing](#testing)
- [Deployment](#deployment)

## Features

**For people using it**

- **Three ways in:** a read-only **demo** with sample documents, a **guest** workspace (no sign-up; uploads are deleted after 24 hours), or an **account** (email and password) that keeps its documents.
- **PDF upload** with a progress bar; text is extracted page by page, split into chunks, and embedded for search.
- **Grounded answers with citations:** every claim links to the document, page, and passage it came from, with the matching words highlighted. You can also open all retrieved passages to see what the answer was based on.
- **Search one document or all of them.**
- **Private documents:** each person sees only their own uploads plus the shared samples, enforced by the database (row-level security). Accounts' PDFs are kept in private storage and can be downloaded again.

**Under the hood**

- **RAG pipeline:** PyMuPDF text extraction → 500-token chunks with 75-token overlap → all-MiniLM-L6-v2 embeddings → pgvector cosine-similarity search → Claude answer generation constrained to the retrieved passages.
- **Retrieval benchmark** (`backend/scripts/run_benchmark.py`): Recall@k, MRR, search time, and how well a minimum similarity score separates answerable from unanswerable questions, in English and Spanish. Evidence is labeled by exact quote, not chunk id, so the same questions still score correctly after the chunking or embedding model changes.
- **Cost and abuse protection:** per-user and site-wide usage limits, saved answers for the demo's suggested questions (no API cost), automatic cleanup of guest data, and optional Cloudflare Turnstile bot protection.
- **Security:** the Anthropic API key stays on the server; sign-in tokens are verified on every request; secrets live in Google Secret Manager; deploys use keyless authentication.
- **Testing and CI:** pytest, Vitest, and Playwright end-to-end tests run on every pull request; merges to `main` deploy automatically.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide icons |
| Backend | Python 3.11, FastAPI, Uvicorn |
| AI / LLM | Anthropic Claude API |
| Retrieval | Sentence Transformers (all-MiniLM-L6-v2), pgvector, tiktoken |
| Document processing | PyMuPDF |
| Database | PostgreSQL with pgvector (Supabase) |
| Authentication | Supabase Auth (email and password, anonymous guests), JWT verification with PyJWT |
| File storage | Supabase Storage (private bucket with per-user access policies) |
| Cloud and hosting | **Google Cloud Run** (API in Docker), **Google Artifact Registry**, **Google Secret Manager**, **Vercel** (website), **Supabase** (database, auth, storage) |
| CI/CD | GitHub Actions, Workload Identity Federation (keyless deploys to Google Cloud) |
| Security | Row-level security, usage limits, Cloudflare Turnstile (optional) |
| Testing | pytest, Vitest, React Testing Library, Playwright |
| Code quality | Ruff, oxlint, TypeScript |
| Local development | Docker, Supabase CLI |

## System Architecture

### How the pieces are deployed

```mermaid
flowchart LR
    user(["Visitor's browser"])

    subgraph vercel["Vercel"]
        web["React website<br/>(static files)"]
    end

    subgraph gcp["Google Cloud"]
        api["Cloud Run<br/>FastAPI API in Docker<br/>scales to zero when idle"]
        secrets[("Secret Manager<br/>Anthropic key, database URL")]
        registry[("Artifact Registry<br/>Docker images")]
    end

    subgraph supabase["Supabase"]
        auth["Auth<br/>accounts and guests"]
        db[("Postgres + pgvector<br/>documents, chunks, embeddings")]
        storage[("Storage<br/>private PDF bucket")]
    end

    claude["Anthropic<br/>Claude API"]
    actions["GitHub Actions<br/>CI, deploy, keep-active"]

    user -->|"loads the site"| web
    user -->|"signs in"| auth
    user -->|"API calls with sign-in token"| api
    api -->|"verifies tokens"| auth
    api -->|"SQL, vector search"| db
    api -->|"PDFs, as the signed-in user"| storage
    api -->|"question + passages"| claude
    secrets -.->|"read at startup"| api
    actions -->|"builds and pushes image<br/>(keyless sign-in)"| registry
    registry -->|"deploys"| api
    actions -.->|"/health/db every 3 days"| api
```

The browser talks to three services: Vercel for the website, Supabase for signing in, and the API on Cloud Run for everything else. Only the API holds the Anthropic key and the database connection; the website has only public values.

### How a question is answered

```mermaid
flowchart TB
    subgraph upload["When a PDF is uploaded"]
        direction LR
        pdf["PDF"] --> extract["Extract text<br/>page by page<br/>(PyMuPDF)"]
        extract --> chunk["Split into chunks<br/>500 tokens,<br/>75 overlap"]
        chunk --> embed["Embed each chunk<br/>(all-MiniLM-L6-v2)"]
        embed --> store[("pgvector")]
    end

    subgraph ask["When a question is asked"]
        direction LR
        question["Question"] --> qembed["Embed the<br/>question"]
        qembed --> search["Find the closest chunks<br/>in documents the user<br/>may see"]
        search --> claudeStep["Claude answers<br/>using only those<br/>passages"]
        claudeStep --> answer["Answer with<br/>citations:<br/>document, page, passage"]
    end

    store --> search
```

## Project Structure

```text
RagTrace/
├── .github/workflows/
│   ├── ci.yml                  # Backend, frontend, and end-to-end checks on every pull request
│   ├── deploy-backend.yml      # Builds and deploys the API to Cloud Run after CI passes on main
│   └── keep-active.yml         # Calls the API every 3 days so the database doesn't pause
├── backend/
│   ├── app/
│   │   ├── api/routes/         # documents, questions, demo endpoints
│   │   ├── core/               # settings, sign-in token checks
│   │   ├── db/                 # database connection
│   │   ├── services/           # PDF processing, chunking, embeddings, search, answers,
│   │   │                       # storage, usage limits, cleanup
│   │   └── main.py             # FastAPI app
│   ├── demo_documents/         # Public-domain sample PDFs, their text, provenance, saved answers
│   ├── scripts/                # seed samples, cleanup, claim old documents, build sample PDFs
│   ├── tests/                  # pytest unit and integration tests
│   ├── Dockerfile              # The API's container image (used by Cloud Run)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/                # Calls to the backend
│   │   ├── auth/               # Sign-in (Supabase), guests, bot protection
│   │   ├── components/         # Documents, research (answers, citations), layout, UI
│   │   ├── pages/              # Welcome, Ask, Documents, Sign in
│   │   └── App.tsx
│   ├── e2e/                    # Playwright end-to-end tests
│   └── vercel.json             # Page routing and security headers on Vercel
├── supabase/
│   ├── migrations/             # Tables, row-level security, usage limits, storage bucket
│   └── config.jsonc            # Local Supabase settings
├── docs/
│   ├── deployment.md           # Step-by-step deployment guide
│   └── images/                 # README images
└── README.md
```

## Documentation

| Document | What's in it |
|---|---|
| [docs/deployment.md](docs/deployment.md) | Step-by-step guide to putting RagTrace online: Supabase, Google Cloud Run, Vercel, and Cloudflare Turnstile |
| [frontend/README.md](frontend/README.md) | Frontend setup, scripts, and environment variables |
| [backend/demo_documents/manifest.json](backend/demo_documents/manifest.json) | Source, license, and every change for each sample document |
| [supabase/migrations/](supabase/migrations/) | The database schema and its security rules, one file per change |
| [.github/workflows/](.github/workflows/) | CI, deployment, and keep-active workflows (each explains itself in comments) |

## Getting Started

### Prerequisites

- Python 3.11
- Node.js 20.19+ or 22.12+ (for the frontend)
- Docker Desktop
- Supabase CLI
- Git

### 1. Clone the repository

```bash
git clone https://github.com/emelysarcenobravo/rag-trace.git
cd rag-trace
```

### 2. Start the local Supabase environment

From the project root:

```bash
supabase start
```

Check the local services:

```bash
supabase status
```

The local Supabase environment provides PostgreSQL and pgvector for development.

Supabase Studio is available at:

```text
http://localhost:54323
```

The local PostgreSQL database is available on port `54322`.

Apply any pending database migrations:

```bash
supabase migration up
```

### 3. Set up the Python environment

From the project root:

```bash
cd backend
python3.11 -m venv venv
source venv/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### 4. Configure environment variables

Create a `.env` file inside the `backend/` directory.

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:54322/postgres

EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2

ANTHROPIC_API_KEY=your_anthropic_api_key
ANTHROPIC_MODEL=your_claude_model

# Supabase Auth: the backend checks sign-in tokens with this project's public keys.
SUPABASE_URL=http://127.0.0.1:54321

RETRIEVAL_TOP_K=3
```

Replace the Anthropic placeholders with your own API key and supported Claude model.

Every API request (except health checks) needs a Supabase sign-in token. The backend verifies it with the project's *public* signing keys (`SUPABASE_URL/auth/v1/.well-known/jwks.json`), so no Supabase secret is needed. Each user sees only their own documents plus the shared demo documents.

#### Optional: fake answers for development

Every real question uses Anthropic API credits. While working on the app, you can answer questions without calling Claude by adding this line to `backend/.env`:

```env
RAGTRACE_FAKE_ANSWERS=true
```

Document search still runs for real, so the retrieved passages and citations are genuine. Only the answer text is a placeholder, clearly labeled "Development mode: this is a fake answer. Claude was not called." No API key is needed in this mode. Remove the line (or set it to `false`) and restart the backend to get real answers again. Never enable it in a deployed environment.

**Important:** Never commit `.env` or expose API keys. The repository ignores local environment files.

### 5. Run the backend

From the `backend/` directory, with the virtual environment activated:

```bash
uvicorn app.main:app --reload
```

The API will run at:

```text
http://127.0.0.1:8000
```

Interactive API documentation:

```text
http://127.0.0.1:8000/docs
```

### 6. Run the frontend

Copy the example settings, then fill in your local Supabase values:

```bash
cd frontend
cp .env.example .env.local
npm install
```

Run `supabase status` from the repository root and copy the **API URL** and the **publishable (anon) key** into `frontend/.env.local` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. The publishable key is designed to be public; never use the secret (service role) key in the frontend. `.env.local` is ignored by git.

```bash
npm run dev
```

The app runs at `http://localhost:5173`. Visitors choose **Try the demo**, **Continue as guest** (both use Supabase anonymous sign-ins, enabled in `supabase/config.jsonc`), or **Sign in** with email and password. After changing `supabase/config.jsonc`, restart Supabase with `supabase stop && supabase start`.

### Claiming documents uploaded before accounts existed

Documents created before private documents were added have no owner, so nobody can see them. Sign up in the app, then assign them to your account from the `backend/` directory:

```bash
python -m scripts.claim_documents --email you@example.com         # preview
python -m scripts.claim_documents --email you@example.com --yes   # apply
```

It never marks documents as demo documents.

## Sample documents (demo workspace)

Every visitor (demo, guest, or account) can search five shared **sample documents**. They are read-only and marked **Sample** in the app, with a link to their source. All are public domain in the United States **and worldwide** (their authors died more than 100 years ago, or the publisher waived all rights with CC0), each PDF is far below the 10 MB upload limit, and none contains images.

| Title | Author | Genre | Source | Copyright |
| --- | --- | --- | --- | --- |
| *The Way to Wealth* | Benjamin Franklin (1706–1790) | Essay (personal finance and thrift) | [Project Gutenberg eBook #35508](https://www.gutenberg.org/ebooks/35508) | Public domain: the author died in 1790, more than 100 years ago. |
| *The Tell-Tale Heart* | Edgar Allan Poe (1809–1849) | Gothic horror (short story) | [Project Gutenberg eBook #2148](https://www.gutenberg.org/ebooks/2148) | Public domain: the author died in 1849, more than 100 years ago. |
| *The Gift of the Magi* | O. Henry (William Sydney Porter) (1862–1910) | Short story (holiday story with a twist ending) | [Project Gutenberg eBook #2776](https://www.gutenberg.org/ebooks/2776) | Public domain: the author died in 1910, more than 100 years ago. |
| *To Build a Fire* | Jack London (1876–1916) | Adventure / naturalist fiction (short story) | [Project Gutenberg eBook #2429](https://www.gutenberg.org/ebooks/2429) | Public domain: the author died in 1916, more than 100 years ago. |
| *The Digital Services Playbook* | U.S. Digital Service (United States Government) | Non-fiction (government technology and service design guidance) | [usds/playbook on GitHub](https://github.com/usds/playbook) | Public domain: CC0 1.0 Universal waiver stated by the publisher. |

Full provenance for each document is in [`backend/demo_documents/manifest.json`](backend/demo_documents/manifest.json): the exact source URL and retrieval date, the SHA-256 of the downloaded source, the edition or version used, where it was first published, translation (none; all were written in English), annotations and illustrations (none included), and every change made. Only the file format changed: the authors' words were extracted to `backend/demo_documents/text/` and laid out as text-only PDFs, and a test checks that each PDF's text matches word for word.

Load the samples into your database from the `backend/` directory:

```bash
python -m scripts.seed_demo              # loads samples that aren't loaded yet
python -m scripts.seed_demo --replace    # reloads all of them
```

To rebuild the PDFs from the texts (for example after a layout change): `python -m scripts.build_demo_pdfs`.

### Deployment settings

All optional; the defaults suit local development. Set them on the host for production (in `backend/.env` locally).

| Variable | Default | Purpose |
| --- | --- | --- |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Frontend addresses allowed to call the API, comma-separated |
| `SUPABASE_URL` | `http://127.0.0.1:54321` | Your Supabase project's API URL (sign-in checks and PDF storage) |
| `SUPABASE_PUBLISHABLE_KEY` | *(none)* | The **publishable** key, the same public one the frontend uses. Required by hosted Supabase for PDF storage; the local stack doesn't need it. Never the secret key |
| `QUESTIONS_PER_USER_PER_HOUR` | `20` | Questions per user per hour (`0` = no limit) |
| `UPLOADS_PER_USER_PER_DAY` | `5` | Uploads per user per day (`0` = no limit) |
| `QUESTIONS_PER_DAY_SITE_WIDE` | `300` | Questions per UTC day for all users together (`0` = no limit) |
| `GUEST_DOCUMENT_HOURS` | `24` | Guest uploads are deleted after this many hours |
| `ANONYMOUS_USER_DAYS` | `30` | Unused guest/demo sign-ins (owning no documents) are removed after this many days |
| `CLEANUP_INTERVAL_MINUTES` | `60` | How often the server runs cleanup (`0` = off; run `python -m scripts.cleanup` instead) |

Only questions that call Claude count toward the question limits; suggested demo questions with a saved answer don't. Limits are stored in the database (`usage_events`), so they survive restarts. Over a limit, the API responds `429` with a `Retry-After` header and a message the app shows as is.

All public tables have row-level security enabled with no policies, so Supabase's public Data API (the publishable key used by the browser) can't read or change them; only the backend, which connects as the tables' owner, can.

### Where PDFs are kept

| Who uploaded it | The PDF | The extracted text |
| --- | --- | --- |
| Account | Private Supabase Storage bucket `documents`, in a folder named after the user | Kept |
| Guest | Not kept | Deleted after `GUEST_DOCUMENT_HOURS` |
| Sample (demo) | `backend/demo_documents/` | Kept |

The server's own disk isn't used, because Cloud Run wipes it whenever the server stops. The backend saves and reads files **as the signed-in user** (with their own access token), so the bucket's policies (`supabase/migrations/20261206000000_account_pdf_storage.sql`) decide what it may do: an account can only add, read, or delete files in its own folder; guests can't store files; the bucket is never public. No secret key is needed.

`GET /documents/{id}/file` downloads a PDF (the user's own uploads and the samples; someone else's document is a `404`), and the Documents page has a **Download PDF** button for each one. Documents uploaded by earlier versions, which kept PDFs in `backend/uploads/`, can still be downloaded while those files exist.

### Saved answers for the demo's suggested questions

So that clicking a suggested question costs no Anthropic credits, generate their answers once (about 1 cent with Claude Haiku). From `backend/`, with the samples loaded and a real Claude configuration:

```bash
python -m scripts.generate_demo_answers          # preview the questions
python -m scripts.generate_demo_answers --yes    # ask Claude and save demo_documents/saved_answers.json
```

A saved answer is only used when a fresh search returns exactly the passages it cites; otherwise Claude answers as usual.

## Database Setup

RagTrace uses PostgreSQL with the pgvector extension to store document chunks and their embeddings.

The local database is managed through the Supabase CLI and Docker.

Database schema and migration files:

- `backend/app/db/schema.sql`
- `supabase/migrations/20261203000000_initial_schema.sql`

The Supabase migration is used to initialize the database in a fresh local environment.

To stop the local Supabase services, run this command from the project root:

```bash
supabase stop
```

The local Supabase configuration and default credentials are intended for development only. They should not be exposed publicly or reused in production.

## Testing

Run the full test suite from the `backend/` directory:

```bash
python -m pytest -v
```

Run code quality checks:

```bash
ruff check app tests
```

Integration tests require the local database to be running.

Run the frontend unit and integration tests, linting, and production build from the `frontend/` directory:

```bash
npm test
npm run lint
npm run build
```

### End-to-end tests

The end-to-end tests drive a real browser (Playwright) through the full workflow: upload a PDF, see it Ready, ask a question, and check the answer's citations. From the `frontend/` directory:

```bash
npm run test:e2e
```

They need Docker running and port 5173 free (stop `npm run dev` first). The tests:

- start a throwaway Postgres + pgvector container on `127.0.0.1:54330` and delete it afterwards, so your real database is never used;
- run the real backend on port 8001 against a fake Anthropic API (`frontend/e2e/support/fake_anthropic.py`) with a dummy key, so no API key or credits are used;
- sign in through a fake Supabase Auth server (`frontend/e2e/support/fake_supabase_auth.py`), so your Supabase project is never touched;
- keep accounts' PDFs in that fake server's memory (it follows the real bucket's rules), and upload only the fictional PDFs in `frontend/e2e/fixtures/`.

The first run downloads Playwright's Chromium (`npx playwright install chromium`) and the `pgvector/pgvector` Docker image.

GitHub Actions runs three CI jobs on every pull request to `main` (`.github/workflows/ci.yml`):

- **Backend Tests:** Ruff and pytest, with a temporary Postgres + pgvector database.
- **Frontend Checks:** oxlint, the Vitest unit and integration tests, and the production build.
- **End-to-End Tests:** the Playwright workflow tests (runs after Frontend Checks pass). No API keys or secrets are needed.

## Deployment

RagTrace is live at **[rag-trace-eta.vercel.app](https://rag-trace-eta.vercel.app)**. It runs on free plans: the website on **Vercel**, the API as a Docker container on **Google Cloud Run** (`backend/Dockerfile`), and the database, sign-in, and PDF storage on **Supabase**. **Cloudflare Turnstile** bot protection is built in and can be turned on at any time. **[docs/deployment.md](docs/deployment.md)** walks through the setup step by step.

After the one-time setup:

- **Deploy backend** (`.github/workflows/deploy-backend.yml`) builds the image and deploys it to Cloud Run whenever CI passes on `main`. GitHub signs in to Google Cloud with a short-lived token (Workload Identity Federation), so no Google key is stored in GitHub; the Anthropic API key and database URL live only in Google Secret Manager.
- Vercel rebuilds the website on every merge to `main`.
- **Keep active** (`.github/workflows/keep-active.yml`) calls the API's `/health/db` every 3 days, so the free Supabase project doesn't pause.
- Cloud Run stops the server when nobody uses it (so it stays within the free allowance) and starts it on the next request; the app shows "Waking up the RagTrace server…" meanwhile and continues on its own.

To try the container locally (from `backend/`): `docker build -t ragtrace-api .` then `docker run --rm -p 8080:8080 --env-file .env ragtrace-api`. On start it loads any missing sample documents, then serves the API on port 8080.
