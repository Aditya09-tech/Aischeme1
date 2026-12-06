# YojanaAI — Live Indian Government Scheme Finder

Every scheme shown comes from the **live web**. There is no stored scheme list: each search, eligibility match and chat answer is produced by **Gemini with Google Search grounding**.

## How it works

1. The browser calls `/api/search` (or `/api/match` for the 4-step eligibility form).
2. The server starts **4 Gemini agents in parallel**, each with its own search angle
   (search: central ministries · state portals · myscheme.gov.in / india.gov.in · open & newly launched;
   match: central · state · occupation/category · income/social-category/age).
3. Every agent must execute Google Search and return grounding citations. Every displayed scheme needs an exact matching official `.gov.in` or `.nic.in` URL in the tool-returned citations. Unmatched entries are discarded.
4. Results are merged and de-duplicated; schemes found by more than one agent rank first.
   The page shows the schemes, per-scheme official source links and the number of successful parallel agents.
5. If a search fails (no key, quota, network) the page shows the real error. It never substitutes stored data or cached search results. Input text / eligibility details are search criteria, not information sources. Results are AI summaries of live web evidence; always check the cited page for accuracy.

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
| `GEMINI_MODEL` | `gemini-3.8-flash` | model used by all agents |
| `PARALLEL_AGENTS` | `4` | agents per search (1–4) |
| `GEMINI_TIMEOUT_MS` | `90000` | per-request timeout |

Your key needs Google Search grounding available (quota / billing) or every search will fail with a clear message.

## Deploy to Vercel

1. Import this GitHub repository (or upload the extracted source via GitHub) at https://vercel.com/new. Select the branch containing this version.
2. Choose the FastAPI framework preset, use the repository root, and leave build/install commands at their defaults. Python 3.12 is selected by `.python-version`.
3. In the Vercel project, connect a PostgreSQL database via the Marketplace (for example Neon). Use a pooled TLS connection string in `DATABASE_URL` (or `POSTGRES_URL`). Vercel's local filesystem is not persistent: cloud login never falls back to SQLite. Tables are created on the first authentication request.
4. Under Settings → Environment Variables, set `GEMINI_API_KEY` to a fresh private key, `GEMINI_MODEL` to `gemini-3.8-flash` (or a supported Interactions model), and `DATABASE_URL` to the connection string. Choose Production and Preview as appropriate. Never put these secrets in Git or frontend JavaScript.
5. Deploy (or redeploy after setting variables). Test `/api/health`, register an account, sign out, sign back in, and try a search. Confirm the account survives a redeployment.

The FastAPI entrypoint is `app/index.py`. `vercel.json` selects the framework and includes the static files. Fluid Compute should be enabled for the 300-second request ceiling. No Cloud Run setup is required. Gemini and database usage may have provider quotas or costs. Test privately before public launch; add distributed rate limiting, verification and recovery before accepting public users.

You can still run locally with `python -m uvicorn app.main:app --port 8000`. Without a database URL, local accounts are stored in SQLite; these accounts are **not** migrated to the new PostgreSQL database automatically.

## API

- `GET /api/health` · `POST /api/search` · `POST /api/match` · `POST /api/chat`

## Tests

```bash
pip install -r requirements-dev.txt && python -m pytest
```
Tests use a mocked Gemini client (they check parallel execution, citation requirement, merge/dedupe, errors).

Always confirm eligibility and deadlines on the official portal before applying.


## New: Login and account security

Registration, sign-in and sign-out use salted scrypt password hashes and database-backed bearer sessions (SQLite locally, PostgreSQL on Vercel). Gemini API routes are protected. Sessions expire after 7 days. The browser uses sessionStorage, not cookies, for this MVP.

**IMPORTANT:** A .env file was previously tracked in the public repository. Revoke any real key in that file and generate a fresh one. Removing a file on a branch does not erase Git history. Set the new GEMINI_API_KEY using a local untracked .env (copy .env.example), or the deployment secret manager. Never place an API key in a frontend file.

For production, use HTTPS, email verification, password reset, persistent PostgreSQL storage (DATABASE_URL), distributed rate limiting, and preferably HttpOnly Secure cookies. Do not deploy as a public multi-user production service without these upgrades.
