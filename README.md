# CBSE Result Checker

Headless CBSE result checker that:

- discovers the live official CBSE result page when it is published
- fills the result form in a headless Chromium browser
- solves the security pin with OCR by default
- supports an Ollama or OpenAI-compatible vision endpoint for Gemma-style captcha solving
- sends a local notification when the result page is finally available
- sends an earlier alert when the official CBSE result page itself goes live
- keeps a rolling live snapshot under `artifacts/live/`

## Quick Start

One command to install dependencies, install the background monitor, pull `gemma4`, and start everything:

```bash
npm run setup-and-start
```

If `.env` does not exist yet, the setup command will create it from `.env.example`.

## Setup

1. Copy `.env.example` to `.env` if you did not use the quick-start script.
2. Fill in your CBSE credentials and notification settings.
3. Start the foreground checker with:

```bash
npm start
```

Cross-platform service commands:

```bash
npm run monitor:start
npm run monitor:stop
npm run monitor:status
```

Direct macOS shell commands:

```bash
./scripts/install-services.sh
./scripts/start-monitor.sh
./scripts/stop-monitor.sh
./scripts/status-monitor.sh
```

Direct Windows PowerShell commands:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\windows\install-and-start.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\windows\start-monitor.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\windows\stop-monitor.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\windows\status-monitor.ps1
```

For a single attempt:

```bash
npm run check-once
```

## Required inputs

- `CBSE_EXAM`: `10` or `12`
- `CBSE_ROLL_NUMBER`
- `CBSE_SCHOOL_NUMBER`
- `CBSE_ADMIT_CARD_ID`
- `CBSE_DOB`: `DD/MM/YYYY`

## Speed

- Set `CHECK_INTERVAL_SECONDS` lower to poll more aggressively.
- `10` seconds is a reasonable release-day value.
- Going much lower increases the chance of rate limits or getting blocked, which can be worse than polling slightly slower.

## Captcha solving

`CAPTCHA_PROVIDER=tesseract`

- local OCR fallback
- no external API needed

`CAPTCHA_PROVIDER=ollama`

- expects an Ollama-compatible server at `OLLAMA_BASE_URL`
- set `OLLAMA_MODEL` to a multimodal model you have locally, for example `gemma4`

`CAPTCHA_PROVIDER=openai-compatible`

- expects a vision-capable chat-completions endpoint at `VISION_BASE_URL`
- set `VISION_MODEL` and `VISION_API_KEY`

## Notifications

`NOTIFY_METHOD=email`

- cross-platform default
- recommended for Windows

`NOTIFY_METHOD=webhook`

- POSTs a JSON payload to `NOTIFY_WEBHOOK_URL`

`NOTIFY_METHOD=email`

- sends SMTP email using `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- recipient is `NOTIFY_EMAIL_TO`

`NOTIFY_METHOD=osascript,email`

- macOS-only local popup plus email
- ignored on non-macOS systems

`NOTIFY_METHOD=stdout`

- logs only

## Output

When the result is found, the checker stores files under `artifacts/`:

- full HTML of the page
- screenshot of the result page
- JSON metadata with timestamp and detected URL
- rolling live files at `artifacts/live/latest.{png,html,json}`

## Watching It Live

- Leave `HEADLESS=true` and open `artifacts/live/latest.png` to see the latest page snapshot from the checker.
- Set `HEADLESS=false` if you want the Playwright browser window itself to stay visible while checks run.
- Gemma does not drive the browser. Playwright drives the CBSE site, and Gemma is only used to read the captcha image.

## Alert Flow

- If `https://results.cbse.nic.in/` starts showing the Class 10 result page, the checker sends a one-time "portal is live" alert and keeps trying.
- If your actual result page loads successfully, it sends a second alert and saves the final HTML and screenshot.

## Notes

- `.env`, `artifacts/`, and `node_modules/` are gitignored so your credentials, screenshots, and runtime state stay local.
- CBSE changes result URLs every year. This checker watches `results.cbse.nic.in`, then follows the first matching official result link for your exam.
- The security pin can defeat OCR on some attempts. The checker retries with a fresh pin before backing off to the next polling cycle.
- macOS background mode uses `launchd`.
- Windows background mode uses Task Scheduler.
- Your existing macOS shell commands still work; the new npm commands are additive, not replacements.
