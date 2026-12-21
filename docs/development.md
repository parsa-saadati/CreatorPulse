# Developer reference

Start the full stack from the [project root](../README.md) before trying the API. Choose Sign in on the homepage for the database-backed workspace. The separate visitor demo runs in the browser.

## Try the API

Compose automatically applies Alembic migrations before starting FastAPI. With `DEMO_ENABLED=true` in the root `.env`, the first startup creates two demo accounts, four campaigns, ten submissions and three payouts. The demo URLs are placeholders. Restarting preserves changes. If upgrading from S01, add `DEMO_ENABLED=true` to enable demo accounts.

Use [Swagger UI](http://127.0.0.1:8000/docs) or try these commands with the Next.js proxy. The second login replaces the current session.

```powershell
$api = "http://127.0.0.1:3000/api/v1"
Invoke-RestMethod "$api/auth/demo-login" -Method Post -SessionVariable session -ContentType application/json -Body '{"role":"brand_admin"}'
Invoke-RestMethod "$api/campaigns" -WebSession $session
Invoke-RestMethod "$api/auth/demo-login" -Method Post -WebSession $session -ContentType application/json -Body '{"role":"creator"}'
Invoke-RestMethod "$api/auth/me" -WebSession $session
Invoke-RestMethod "$api/campaigns" -WebSession $session
Invoke-RestMethod "$api/auth/logout" -Method Post -WebSession $session
```

The eight-hour `cp_session` cookie is HttpOnly. Logout and account changes invalidate the previous session ID. If `JWT_SECRET` is empty in development, restarting the API generates a new key. For a persistent key, generate a random value locally with `python -c "import secrets; print(secrets.token_urlsafe(48))"` and store it only in your ignored `.env`. For production, set `APP_ENV=production`, configure a strong `JWT_SECRET` of at least 32 bytes, list trusted HTTPS origins in `ALLOWED_ORIGINS` separated by commas and disable demo login unless intentionally hosting a public demo.

## Submission and settlement workflow

Use the same cookie session for each account's requests under `/api/v1`. The [OpenAPI examples](openapi.yaml) include payloads and error codes.

| Actor | Request | Result |
|---|---|---|
| Creator | `POST /campaigns/{id}/submissions` | Submit a platform URL and reported views. |
| Both | `GET /submissions` | List personal uploads or the review queue for owned campaigns. |
| Brand | `PATCH /submissions/{id}/review` | Request changes or reject with feedback, or approve and reserve the payout. |
| Creator | `PATCH /submissions/{id}/resubmit` | Replace an upload after a change request, keeping its ID and review history. |
| Both | `GET /payouts` | See the amount, formula snapshot and settlement status for each approved submission. |
| Brand | `PATCH /payouts/{id}/mark-paid` | Record an external payment once. No funds are transferred. |

Approval locks the campaign and submission in that order. An insufficient budget returns `409 insufficient_budget` and leaves the submission in the queue. Zero-dollar payouts are automatically settled. Video links are validated locally and the brand confirms reported views during review.

## Develop with hot reload

Use Python 3.12, uv, Node.js 22 and npm. Keep the same root `.env`. Stop the containerized app servers before using their ports locally.

```powershell
docker compose stop frontend backend
docker compose up -d --wait db
```

In one terminal from the repository root, run the API.

```powershell
Set-Location backend
uv sync --locked
uv run alembic upgrade head
uv run python -m app.seed
uv run uvicorn app.main:app --reload
```

In another terminal, run the web app.

```powershell
Set-Location frontend
npm ci
npm run dev
```

Next.js forwards browser requests to `/api/*` to the API. For local development the default destination is `http://127.0.0.1:8000`. Compose sets `BACKEND_INTERNAL_URL=http://backend:8000` at build time. Rebuild the frontend image after changing this setting.

## Checks

Start the database first. Run these from the repository root.

```powershell
Set-Location backend
uv sync --locked
uv run --locked ruff check .
uv run --locked ruff format --check .
uv run --locked alembic upgrade head
uv run --locked alembic check
uv run --locked pytest -q
Set-Location ../frontend
npm ci
npm run typecheck
npm test
npm run build
```

Integration tests use isolated PostgreSQL schemas. Most run inside a rolled-back transaction. Concurrency tests use separate connections with real commits and drop their temporary schemas on teardown. [CI](../.github/workflows/ci.yml) builds both Docker images and checks the full submission, revision, approval and settlement workflow through the frontend. The separate `scripts/smoke.py` check creates data and is intended for disposable CI stacks only.

### Browser tests

Run these commands from the repository root with Chrome installed and a recent Docker Compose release. The test project has a private temporary database. It uses port 33621 and does not modify the main workspace. Playwright runs desktop and mobile viewports. The visual checks save screenshots under `frontend/.preview` and run axe against the login screen, both dashboards and the review and submission dialogs. The bilingual flow also checks the Persian calendar, menu rotation, unsaved edits and the custom 404 page.

```powershell
docker compose -p creatorpulse-ui-test -f docker-compose.yml -f compose.ui-test.yml up --build -d --wait
npm --prefix frontend run test:ui
docker compose -p creatorpulse-ui-test -f docker-compose.yml -f compose.ui-test.yml down
```
