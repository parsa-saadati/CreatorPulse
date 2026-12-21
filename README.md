# CreatorPulse

A bilingual workspace for video campaigns. Brands write briefs, review submissions and commit fees against a budget. Creators preview earnings, respond to feedback and follow each payment.

[75-second product tour](frontend/public/tour/en.mp4) · [تور فارسی](frontend/public/tour/fa.mp4) · [Engineering case study](docs/p03/index.html) · [Deployment guide](docs/deploy.md)

![Brand workspace with submissions, remaining budget and campaign spending](docs/screens/brand.png)

## Try the workflow

1. Open **Try the live demo**. Two Trail kit videos each qualify for $16.25. Only $16.25 remains.
2. Approve one. The second stays in review. Increasing the budget requires a separate decision to approve it.
3. Switch to creator, open a brief and use the sample video. Compare 999 views with 2,500. Switch back to review the submission.
4. Record a payment in Payouts and check the receipt under Earnings. **Reset demo** restores both roles.

| Edition | What runs | Where edits go |
| --- | --- | --- |
| [GitHub Pages build](docs/deploy.md) | Next.js static export, English and Persian, interactive sample data | A browser simulation scoped to one tab, with in-memory fallback |
| [Docker](#run-the-full-stack) | Next.js, FastAPI, PostgreSQL 16, Alembic | Sign in to persist data in PostgreSQL. The homepage demo remains separate. |

The browser demo works without a login. It simulates the workflow using the same UI and fee estimator. Real authorization, locking and transaction tests run against FastAPI and PostgreSQL. View counts are creator-reported. Payment records describe external transfers. The app does not verify audiences, move money or attribute sales.

![Creator campaign discovery and earnings overview](docs/screens/creator.png)

## Why approval consumes the budget

A creator can send a video before the brand has agreed to buy it. Reserving money at submission would let unreviewed work exhaust the budget. This choice leaves a risk for creators, so the estimate explains that approval is required.

The server checks ownership, locks the campaign before the submission, computes the fee in decimal arithmetic and saves the decision, rate snapshot and spend in one transaction. Competing approvals cannot both claim the same final balance. The losing request receives HTTP 409. Retrying approval or payment for the same record preserves the result.

In [three recorded two-tab runs](docs/p04/results.json), two PostgreSQL sessions waited on the lock and exactly one $16.25 payout was committed each time. The [test gate](frontend/portfolio/gate.py) controls arrival at the lock. These are local concurrency checks with synthetic data. They do not measure throughput or commercial outcomes.

[Transaction diagram](docs/p04/flow.svg) · [Review logic](backend/app/submissions.py) · [Payout engine](backend/app/payout_engine.py) · [API contract](docs/openapi.yaml) · [Browser test](frontend/portfolio/run.mjs) · [Before and after](docs/p02/index.html)

## Run the full stack

Use Docker Compose with Linux containers. Create the development configuration once from the repository root.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose up --build -d --wait
docker compose ps
```

On macOS or Linux, use `cp -n .env.example .env` for the first command. Open the [homepage](http://127.0.0.1:3000/), choose [Sign in](http://127.0.0.1:3000/?login=1) and select Brand or Creator for the database-backed demo. Development demo accounts share persistent data. Use a separate test stack for disposable runs. Check [service health](http://127.0.0.1:3000/status) or [FastAPI docs](http://127.0.0.1:8000/docs). Stop with `docker compose down`. The named database volume persists.

## Preview the Pages build

From the repository root with Node.js 22 installed, run the following. On Windows PowerShell, `npm.cmd` also works.

```sh
npm --prefix frontend ci
npm --prefix frontend run pages
npm --prefix frontend run preview:pages
```

Open [the local Pages preview](http://127.0.0.1:33627/CreatorPulse/). The workflow derives the public base path from the repository name. See [Publish to GitHub Pages](docs/deploy.md) for the manual release and optional continuous deployment.

## Development and verification

[Continuous integration](.github/workflows/ci.yml) builds both editions. [Local API usage and commands](docs/development.md) cover setup, session handling and isolated browser tests. The browser suite uses desktop and mobile layouts, Persian and English, keyboard interactions and automated accessibility checks.

```sh
npm --prefix frontend run typecheck
npm --prefix frontend test
npm --prefix frontend run test:pages
npm --prefix frontend run demo:p01 -- --once
```

The Pages tests expect a built export and Chrome. The final command runs the controlled race on a disposable Docker project. [Reproduction notes in Persian](docs/p01/README.md) include expected results and limitations.

## Project scope

I defined the product direction, the two roles and the experience priorities. I used Codex for research, implementation, documentation and automated checks. The [cover photograph](docs/visual-assets.md) is AI-generated. The tour was captured from the running local app and edited for time. Its examples are synthetic. [English transcript](frontend/public/tour/en.vtt) · [متن فارسی](frontend/public/tour/fa.vtt)

The public build uses open-source fonts. See the [asset notes](docs/visual-assets.md) for sources. No third-party service key is needed.
