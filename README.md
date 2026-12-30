<p align="center">
  <img src="frontend/src/app/icon.svg" width="56" alt="">
</p>
<h1 align="center">CreatorPulse</h1>
<p align="center">A bilingual workspace for brands and creators to agree on a video fee, review the work and track payment.</p>
<p align="center">
  <strong><a href="https://creatorpulse-ten.vercel.app/demo">Live full-stack demo · No sign-up required</a></strong><br>
  <a href="https://parsa-saadati.github.io/CreatorPulse/demo/">Interactive Demo (browser-based demo, no sign-up required)</a>
</p>
<p align="center">
  <a href="https://creatorpulse-ten.vercel.app/">Product overview</a> ·
  <a href="https://creatorpulse-ten.vercel.app/demo">Brand demo</a> ·
  <a href="https://creatorpulse-ten.vercel.app/demo?role=creator">Creator demo</a> ·
  <a href="https://parsa-saadati.github.io/CreatorPulse/case/">Engineering case study</a> ·
  <a href="https://parsa-saadati.github.io/CreatorPulse/case/?lang=fa" lang="fa">مطالعهٔ موردی فارسی</a> ·
  <a href="docs/CreatorPulse-fa.txt" lang="fa">معرفی فارسی پروژه</a>
</p>

[![CreatorPulse landing page showing the Trail kit campaign and its estimated fee of $16.25](docs/screens/overview.png)](https://creatorpulse-ten.vercel.app/)

<p align="center">
  <a href="https://parsa-saadati.github.io/CreatorPulse/tour/en.mp4">75s product tour</a> ·
  <a href="https://parsa-saadati.github.io/CreatorPulse/tour/fa.mp4">تور فارسی</a> ·
  <a href="https://parsa-saadati.github.io/CreatorPulse/case/assets/CreatorPulse.mp4">60s engineering walkthrough</a> ·
  <a href="https://parsa-saadati.github.io/CreatorPulse/case/assets/CreatorPulse-fa.mp4">ویدیوی فنی فارسی</a>
</p>

## Two videos qualify. The budget covers one.

Each **Trail kit** video has 2,500 views. At $10 plus $2.50 per thousand views, each earns **$16.25** on approval. The campaign has exactly **$16.25** left. Who gets paid if two reviewers approve at the same time?

### Try it in one minute

1. Open the [live brand workspace](https://creatorpulse-ten.vercel.app/demo) and approve either **Trail kit** video for **$16.25**. Open the other to see why it stays in review.
2. Open **Payouts**, select the new record and mark it paid. **Switch to creator** and open **Earnings** to inspect the receipt.
3. Sign out from the account menu and [start a fresh creator demo](https://creatorpulse-ten.vercel.app/demo?role=creator). Open **Trail kit**, use the sample video and change the views from 2,500 to 999. The estimate drops to zero.

| Brand · Review the work | Creator · Check the terms |
| --- | --- |
| [![Brand overview, review queue and campaign spend](docs/screens/brand.png)](https://creatorpulse-ten.vercel.app/demo) | [![Creator campaign discovery and earnings overview](docs/screens/creator.png)](https://creatorpulse-ten.vercel.app/demo?role=creator) |

The [Vercel app](https://creatorpulse-ten.vercel.app/) runs Next.js and FastAPI against Neon PostgreSQL. Your demo workspace is shared across tabs in the same browser session and lasts up to eight hours. Use sample data only. The first request may take a few seconds. [Check service status](https://creatorpulse-ten.vercel.app/status) or [try the browser-only version](https://parsa-saadati.github.io/CreatorPulse/demo/) with per-tab storage and a **Reset demo** button.

Both editions support English and Persian. View counts are self-reported. Marking a payout paid records an external transfer. No funds move through this app.

## What happens when approvals race

Reserving funds on submission would let unreviewed work exhaust a budget. CreatorPulse commits the fee on approval, so creators see an estimate and can still face a funding shortfall after doing the work.

| Decision | Implementation |
| --- | --- |
| Show the fee before submission | The [TypeScript estimate](frontend/src/lib/data.ts) and [Python decimal calculation](backend/app/payout_engine.py) share [payout examples](docs/payout-cases.json). |
| Spend the remaining balance once | [FastAPI checks ownership](backend/app/submissions.py) and locks the campaign before the submission. PostgreSQL commits the decision, rate snapshot and spend together. The second approval sees the new balance and receives HTTP 409. |
| Keep retries safe | [Payout handling](backend/app/payouts.py) preserves the existing record when approval or payment is repeated. |

In [three controlled runs](docs/concurrency-test/results.json), the [test harness](frontend/portfolio/run.mjs) held both PostgreSQL sessions at a [row lock](frontend/portfolio/gate.py). Each run ended with one payout, $16.25 spent and $0.00 remaining. This checks a specific race with synthetic data. Production throughput remains unmeasured.

[Explore the evidence](https://parsa-saadati.github.io/CreatorPulse/case/) · [Transaction diagram](docs/concurrency-test/flow.svg) · [API contract](docs/openapi.yaml) · [CI runs](https://github.com/parsa-saadati/CreatorPulse/actions/workflows/ci.yml)

## Server-side access control

In the full-stack app, FastAPI hashes passwords with Argon2id and validates the session JWT from an HttpOnly cookie. The server checks the user’s role and record ownership in the database so only the campaign’s brand can review submissions or mark payouts as paid, and only the submitting creator can resubmit.

[Vercel deployment notes](docs/deploy.md#vercel) · [API health](https://creatorpulse-ten.vercel.app/api/v1/health)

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

## My role

I defined the problem and business rules, designed the brand and creator workflows, and led the design of the data model, transaction locks and budget checks for concurrent approvals. I used Codex to accelerate implementation, documentation and automated test writing. I personally reviewed the code, validated the payout logic and oversaw the concurrency tests from execution through final verification.

## Media and credits

The [cover photograph](docs/visual-assets.md) is AI-generated. The product tour uses footage from the local app with sample accounts. The engineering film replays saved test results. Both use on-screen captions and [original sound effects](frontend/portfolio/sound.py). [English transcript](frontend/public/tour/en.vtt) · [متن فارسی](frontend/public/tour/fa.vtt)

The public build uses open-source fonts. See the [asset notes](docs/visual-assets.md) for sources. No third-party service key is needed.
