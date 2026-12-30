# Publish the portfolio

The Pages edition contains the bilingual landing page, an interactive tab-local demo, the 75-second tour and the engineering case study with a separate 60-second walkthrough. Only `frontend/out` is deployed. The API and database run separately on Vercel and Neon, or locally in Docker. No API key, development database password or Vercel account is needed for Pages.

## Vercel

[Production](https://creatorpulse-ten.vercel.app/) · [Brand](https://creatorpulse-ten.vercel.app/demo) · [Creator](https://creatorpulse-ten.vercel.app/demo?role=creator) · [Service status](https://creatorpulse-ten.vercel.app/status)

The project uses [Vercel Services](https://vercel.com/docs/services) (beta). The root [configuration](../vercel.json) routes `/api/*` to FastAPI and the other paths to Next.js. The Python build runs the locked Alembic migrations before traffic switches. Use backward-compatible migrations because rolling back application code does not undo a database change.

1. Use a Vercel project rooted at the repository root. Connect Neon Postgres to Production and keep its injected `DATABASE_URL` and `POSTGRES_PASSWORD` server-side. The driver uses the pooled URL with client pooling and automatic prepared statements disabled.
2. Set `APP_ENV=production`, `ALLOWED_ORIGINS` to the canonical HTTPS origin without a trailing slash, and a random, sensitive `JWT_SECRET` of at least 32 bytes. Enable both `DEMO_ENABLED=true` and `NEXT_PUBLIC_LIVE_DEMO=1` for the public portfolio. Keep `NEXT_PUBLIC_STATIC` unset. Do not share production credentials with preview builds.
3. Connect the GitHub repository under **Project Settings → Git** and set the production branch to `main`. Each push to `main` triggers a Vercel production build. [Branch rules](https://vercel.com/docs/project-configuration/git-configuration#git.deploymentenabled) in `vercel.json` skip other branches because the database is production-only. Keep `docs/payout-cases.json` in the build for the frontend type check. GitHub Actions runs CI independently and publishes the separate Pages site on request.
4. Check `/api/v1/health` for a connected database and `/status` for all three services. Open `/demo` in two independent browser profiles. Approve one Trail kit video, refresh, then switch to Creator to check the fee. The other profile should still have two pending Trail kit videos.

In production, a new guest gets two synthetic accounts and a private dataset. The API derives the workspace from a valid session. Signing out ends access. Guest access expires eight hours after creation even across role changes. New workspaces trigger cleanup in batches of up to ten after a five-minute grace period. Idle deployments may retain expired rows longer. The cap is 500 guest pairs. Registered accounts are separate and persist. Login throttling is per process. Use synthetic data for this portfolio and monitor provider quotas.

## GitHub Actions

1. Put the repository contents, including `.github/workflows/ci.yml`, at the root of a GitHub repository on `main`. Keep the source tree structure. Exclude local environment files, private rehearsal material and the licensed heading font.
2. In **Settings → Pages → Build and deployment**, select **GitHub Actions**. The account must have Pages available for the repository’s visibility.
3. In **Actions → CreatorPulse CI → Run workflow**, select **main**. Both the PostgreSQL and static browser suites must pass before publishing. Open the deployment URL from the github-pages environment.
4. For continuous publication after future pushes to main, set the Actions repository variable `PUBLISH_PAGES` to `true`. Leaving it unset keeps publication manual. Pull requests run checks only.

The workflow calculates the path from the repository name. A project named CreatorPulse uses `/CreatorPulse/`. A user site named after its owner’s GitHub Pages domain uses the root. After publishing, check the tour, the language toggle, a direct reload of `demo/?role=creator` and the Engineering link. The workflow also checks the public entry points over HTTP. Revert to a previous reviewed revision on main and run the workflow again to roll back.

GitHub references [Pages publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) and [custom Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

## Local release checks

Use Node.js 22, Chrome and the committed npm lockfile. Run in `frontend`. Keep the same base path when building and previewing. A subpath starts with a slash and has no trailing slash. To host at a domain root, set the variable to an empty string in a shell that preserves empty environment variables.

```powershell
npm.cmd ci
$env:NEXT_PUBLIC_BASE_PATH = '/CreatorPulse'
npm.cmd run pages
npm.cmd run test:pages
npm.cmd run preview:pages
```

The preview serves the generated files at [the project URL](http://127.0.0.1:33627/CreatorPulse/). The test runner starts a temporary server if the preview is stopped. Set `PREVIEW_PORT` to use another port.

## Check the live release

Set `PAGES_URL` to the published project URL to skip the preview server and run the same six tests against GitHub Pages. Run this from the repository root with Chrome and the frontend dependencies installed.

```sh
PAGES_URL=https://parsa-saadati.github.io/CreatorPulse/ npm --prefix frontend run test:pages
```

In PowerShell set `$env:PAGES_URL = "https://parsa-saadati.github.io/CreatorPulse/"`, run `npm.cmd --prefix frontend run test:pages` and then use `Remove-Item Env:PAGES_URL` to return to local testing. The suite uses isolated browser contexts. It checks both roles, fee approval, paid receipts, resets, independent tabs and the start and end of each film in desktop and mobile layouts.

## Boundaries and assets

- The visitor simulation uses session storage. A reload in the same tab keeps the example, unless storage is unavailable. Reset restores both roles. Sample deadlines are relative to the start of the visit, and an old saved example is replaced on a fresh page load after seven days.
- Keep the full-stack demo accounts on a trusted local machine. They share data. A public API deployment would require separate hosting, restricted HTTPS origins, managed secrets, isolated demo tenants or disabled demo login, database backups and abuse controls.
- The two tours were captured in a disposable local stack with English controls and separate English and Persian captions. To reproduce them, start a fresh test stack on port 33621 as described in [development](development.md). From `frontend`, run `node portfolio/tour.mjs`, `node portfolio/captions.mjs` and `python portfolio/tour.py` with FFmpeg on PATH. The recorder creates a campaign, two submissions and a payment record in that disposable stack. The engineering film uses a different, concurrent test with a controlled lock.
- After rendering the videos, run `python frontend/portfolio/sound.py` from the repository root with FFmpeg and ffprobe on PATH. It generates short transition and confirmation effects, replaces all previous audio and copies the original video streams. Then run the packaging command below to sync both walkthroughs.
- The static case study is bundled under `frontend/public/case`. After changing the underlying evidence, regenerate the portfolio with `python frontend/portfolio/package.py` from the repository root. Check the receipt data and the recorded visuals together before publishing.
- No separate license for reuse of the project source is granted here. Bundled third-party fonts retain their own license terms.
