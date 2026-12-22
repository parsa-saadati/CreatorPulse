"""Build the offline review and runnable local snapshots from explicit inputs."""

import json
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[2]
assets = root / "docs/concurrency-test"
out = root / "output"
out.mkdir(exist_ok=True)
scenario = json.loads((assets / "results.json").read_text(encoding="utf-8"))
assert len(scenario["receipts"]) == 3
assert all(
    r["videos"][1]["http"] == 200
    and r["spentAfterPayment"] == "16.25"
    and r["payoutCount"] == 1
    and r["remaining"] == "0.00"
    and r["repeatApprovalUnchanged"]
    and r["repeatPaymentUnchanged"]
    for r in scenario["receipts"]
), "Check the narrative and diagram against this snapshot"
source = (root / "docs/p03/index.html").read_text(encoding="utf-8")
# The portable page must display the same receipts as its raw evidence file.
payload = json.dumps(scenario, ensure_ascii=False).replace("<", "\\u003c")
page, n = re.subn(
    r"const proof = \{.*?\};\s+const \$ =",
    lambda _: "const proof = " + payload + ";\nconst $ =",
    source,
    flags=re.S,
)
assert n == 1

excerpts = [
    """CreatorPulse   /   Evidence for the local prototype

The figures in the case study use results.json, captured by frontend/portfolio/run.mjs.
The 60-second walkthrough animates saved interface captures and test receipts.
The two simultaneous reviews are real HTTP requests. Their timing was controlled
by a third transaction holding the campaign row while the test counted waiters.

The selected PNGs are the first run's estimate at 2,500 views, the unsuccessful
review and the paid receipt. View counts, user identifiers and URLs are synthetic.
The assigned fee is USD 10.00 + 2,500 / 1,000 x 2.50 = USD 16.25 once the
1,000-view minimum is reached. The original open submission model does not
guarantee funding. No actual transfer or third-party verification occurred.

The following excerpts are for inspection. The local source package has the
application, test fixtures and executable browser test.
"""
]
for file, start, end in [
    ("frontend/src/lib/data.ts", "export function estimate", "export const demoLink"),
    ("frontend/src/components/forms.tsx", "if (busy || unpaid)", '<div className="application"'),
    ("backend/app/submissions.py", "def lock_for_review", "@router.patch"),
    ("backend/app/submissions.py", "def review(", "\n\n@"),
    ("backend/app/payout_engine.py", "def calculate_payout(", "\n\n@"),
    ("backend/app/payouts.py", "def reserve_payout", "def owned_payouts"),
    ("backend/app/payouts.py", "def mark_paid(", "\n\n@"),
    ("frontend/portfolio/gate.py", "with (", "\n\n@"),
    (
        "frontend/portfolio/run.mjs",
        "const replies = await race",
        "if (run === 1) {\n    const page",
    ),
    (
        "frontend/e2e/budget.spec.ts",
        "const increase = button",
        'await brand.goto("/?view=payouts")',
    ),
]:
    code = (root / file).read_text(encoding="utf-8")
    a = code.index(start)
    b = code.find(end, a + len(start))
    excerpts.append(
        f"\n--- {file}  (line {code.count(chr(10), 0, a) + 1}) ---\n\n"
        + code[a : None if b < 0 else b].strip()
        + "\n"
    )
(assets / "evidence.txt").write_text("\n".join(excerpts), encoding="utf-8")
sensitive = re.compile(
    rb"(?i)(?:AIza[\w-]{30,}|AQ\.[\w-]{30,}|-----BEGIN [\w ]*PRIVATE KEY|"
    rb"gh[pousr]_[\w-]{25,}|sk-[a-zA-Z0-9_-]{30,}|C:[\\/]Users[\\/]|"
    rb"Bearer [\w.-]{28,}|[a-z0-9._%+-]+@(gmail|outlook|yahoo)\.com)"
)


def put(z, name, body):
    data = body if isinstance(body, bytes) else body.encode("utf-8")
    assert not sensitive.search(data), name
    assert "morabbavf" not in name.lower() and ".env" not in Path(name).parts
    z.writestr(name, data)


with ZipFile(out / "CreatorPulse-Portfolio.zip", "w", ZIP_DEFLATED) as z:
    put(z, "index.html", page.replace("../concurrency-test/", "assets/"))
    for name in (
        "CreatorPulse.mp4",
        "CreatorPulse-fa.mp4",
        "fa.vtt",
        "en.vtt",
        "coast.webp",
        "estimate-2500.png",
        "conflict.png",
        "paid.png",
        "flow.svg",
        "results.json",
        "evidence.txt",
        "manrope.woff2",
        "vazirmatn.woff2",
        "manrope-LICENSE.txt",
        "vazirmatn-LICENSE.txt",
    ):
        put(z, "assets/" + name, (assets / name).read_bytes())
    put(
        z,
        "OPEN-ME.txt",
        """Extract the entire folder, then open index.html in Chrome or Edge.
The language button switches the article and the video captions.
You can also open either captioned MP4 directly from assets.
The films have baked-in captions and original sound effects only. VTT files provide the transcripts.
All examples are local tests using synthetic accounts. No installation is required.

پوشه را کامل از حالت فشرده خارج کنید و index.html را باز کنید.
با انتخاب فارسی، متن و زیرنویس ویدیو فارسی می‌شود.
""",
    )
    print(z.filename, len(z.namelist()), "files")

# The case bundled with Next.js uses precisely the same assets as the offline edition.
with ZipFile(out / "CreatorPulse-Portfolio.zip") as portable:
    portable.extractall(root / "frontend/public/case")

compose = (
    "docker compose --env-file .env.example -p cp-local "
    "-f docker-compose.yml -f compose.ui-test.yml"
)
local_readme = f"""# CreatorPulse local review build

Use Docker Compose with Linux containers and support for !override and !reset.
The first build needs internet access to install dependencies. Use a disposable
local environment. The example database password is for the isolated demo only.
No service keys, external accounts or private environment files are needed.

Run in this extracted directory.

    {compose} up --build -d --wait

The homepage opens a separate browser-only demo. To use the API instead,
open http://127.0.0.1:33621/?login=1 and choose either database demo role. The demo database lives
in memory. The following command stops only this stack and loses its demo edits.

    {compose} down

For the optional browser checks, install Node 22 and Chrome, then run

    npm --prefix frontend ci
    npm --prefix frontend run test:ui -- budget.spec.ts

To run the controlled two-tab race in three new databases, keep port 33622 free.

    npm --prefix frontend run demo:p01 -- --save

Open docs/p01/index.html for the saved receipts. The test tears down its
own containers. Trial accounts and view counts are synthetic. Recording an
external payment does not move money. The cover image was generated with AI.
This distribution uses the bundled open-source Vazirmatn font for Persian
headings. The developer's local edition uses a separately supplied headline font.
"""
patterns = [
    "docker-compose.yml",
    "compose.ui-test.yml",
    "compose.portfolio.yml",
    "docs/openapi.yaml",
    "docs/payout-cases.json",
    "backend/Dockerfile",
    "backend/.dockerignore",
    "backend/pyproject.toml",
    "backend/uv.lock",
    "backend/alembic.ini",
    "backend/alembic/**/*.py",
    "backend/alembic/script.py.mako",
    "backend/app/*.py",
    "backend/tests/*.py",
    "backend/scripts/check_gemini.py",
    "backend/scripts/smoke.py",
    "frontend/Dockerfile",
    "frontend/scripts/*.mjs",
    "frontend/public/**/*",
    "frontend/.dockerignore",
    "frontend/next.config.ts",
    "frontend/postcss.config.mjs",
    "frontend/package.json",
    "frontend/package-lock.json",
    "frontend/tsconfig.json",
    "frontend/playwright.config.ts",
    "frontend/src/**/*.ts",
    "frontend/src/**/*.tsx",
    "frontend/src/**/*.css",
    "frontend/src/**/*.json",
    "frontend/src/app/icon.svg",
    "frontend/src/assets/coast.webp",
    "frontend/tests/*.ts",
    "frontend/e2e/*.ts",
    "frontend/portfolio/gate.py",
    "frontend/portfolio/pages.config.ts",
    "frontend/portfolio/tests/*.ts",
    "frontend/portfolio/run.mjs",
    "frontend/portfolio/replay.html",
    "frontend/portfolio/render.mjs",
]
with ZipFile(out / "CreatorPulse-Local.zip", "w", ZIP_DEFLATED) as z:
    put(z, "README.md", local_readme)
    put(z, ".env.example", "POSTGRES_PASSWORD=temporary-local-demo-only\nDEMO_ENABLED=true\n")
    for pattern in patterns:
        files = sorted(root.glob(pattern))
        assert files, pattern
        for f in files:
            if not f.is_file() or f.name == "local-font.css":
                continue
            name = f.relative_to(root).as_posix()
            data = f.read_bytes()
            if name == "frontend/src/app/refinements.css":
                css = data.decode("utf-8")
                data = css[css.index('html[lang="fa"]') :].replace(
                    "--heading: Morabba, ", "--heading: "
                )
            elif name == "frontend/portfolio/replay.html":
                data = re.sub(r"@font-face\s*\{\s*font-family: M;[^}]+\}", "", data.decode("utf-8"))
                data = data.replace("../p03/index.html", "../../README.md").replace("../concurrency-test/", "../../frontend/public/case/assets/").replace(
                    'href="README.md"', 'href="../../README.md"'
                )
            put(z, name, data)
    print(z.filename, len(z.namelist()), "files")
