# YojanaAI — Live Indian Government Scheme Finder

Every scheme shown comes from the **live web**. There is no stored scheme list: each search, category
click, eligibility match and chat answer is produced by **Gemini with Google Search grounding**.

## How it works

1. The browser calls `/api/search` (or `/api/match` for the 4-step eligibility form).
2. The server starts **4 Gemini agents in parallel**, each with its own search angle
   (search: central ministries · state portals · myscheme.gov.in / india.gov.in · open & newly launched;
   match: central · state · occupation/category · income/social-category/age).
3. Every agent must use Google Search. An agent whose answer has **no web citations is discarded**.
4. Results are merged and de-duplicated; schemes found by more than one agent rank first.
   The page shows the schemes, the source links Google returned and "N/4 agents".
5. If a search fails (no key, quota, network) the page shows the real error. It never substitutes stored data.

## Run it

```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                   # then put your GEMINI_API_KEY in .env
python -m uvicorn app.main:app --port 8000
```

Open <http://localhost:8000> in any browser. A search takes roughly 20–60 s because the agents are
searching the web.

## Config (`.env`)

| Variable | Default | Meaning |
|---|---|---|
| `GEMINI_API_KEY` | – | required |
| `GEMINI_MODEL` | `gemini-4-hydrogen` | model used by all agents |
| `PARALLEL_AGENTS` | `4` | agents per search (1–4) |
| `GEMINI_TIMEOUT_MS` | `90000` | per-request timeout |

Your key needs Google Search grounding available (quota / billing) or every search will fail with a clear message.

## Deploy to Google Cloud Run

The API key is read from the `GEMINI_API_KEY` environment variable. Keep it in
Google Secret Manager; do not add it to this repository, a Docker image, or
GitHub source. If a key has been shared publicly or in chat, revoke it and
create a replacement before deploying.

1. Enable the Cloud Run and Secret Manager APIs in your Google Cloud project.
2. In Secret Manager, create a secret named `gemini-api-key` and add your new
   Gemini API key as its value.
3. Ensure the Cloud Run runtime service account has permission to access that
   secret (the Secret Manager Secret Accessor role).
4. From this directory, deploy the app and bind the secret:

```bash
gcloud run deploy yojanaai --source . --region YOUR_REGION --allow-unauthenticated --set-secrets GEMINI_API_KEY=gemini-api-key:latest
```

`--allow-unauthenticated` makes the API publicly callable; monitor Cloud Run
and Gemini usage to avoid unexpected charges or quota exhaustion.

Cloud Run provides the `PORT` environment variable; the included `Dockerfile`
uses it to start Uvicorn. The `.dockerignore` excludes local environment files
and development-only files from the build context.

## Publish on GitHub

Push the source to [Aditya09-tech/AiSchemeFinder](https://github.com/Aditya09-tech/AiSchemeFinder).
The `.env` file is git-ignored. Configure the `GEMINI_API_KEY` secret in
Secret Manager for Cloud Run rather than storing it in the GitHub repository.

## API

- `GET /api/health` · `POST /api/search` · `POST /api/match` · `POST /api/chat`

## Tests

```bash
pip install -r requirements-dev.txt && python -m pytest
```
Tests use a mocked Gemini client (they check parallel execution, citation requirement, merge/dedupe, errors).

Always confirm eligibility and deadlines on the official portal before applying.


## New: Login and account security

Registration, sign-in and sign-out use salted scrypt password hashes and SQLite-backed bearer sessions. Gemini API routes are protected. Sessions expire after 7 days. The browser uses sessionStorage, not cookies, for this MVP.

**IMPORTANT:** A .env file was previously tracked in the public repository. Revoke any real key in that file and generate a fresh one. Removing a file on a branch does not erase Git history. Set the new GEMINI_API_KEY using a local untracked .env (copy .env.example), or the deployment secret manager. Never place an API key in a frontend file.

For production, use HTTPS, email verification, password reset, persistent storage (AUTH_DB_PATH), distributed rate limiting, and preferably HttpOnly Secure cookies. Do not deploy as a public multi-user production service without these upgrades.
