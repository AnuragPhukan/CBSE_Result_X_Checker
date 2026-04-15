import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { solveCaptcha } from "./captcha.js";

const DISCOVERY_URLS = () => ["https://results.cbse.nic.in/"];

const EXAM_PATTERNS = {
  "10": [/class\s*x\b/i, /secondary school examination/i],
  "12": [/class\s*xii\b/i, /senior school certificate examination/i]
};

export async function createCheckerSession(config) {
  const context = await createBrowserContext(config);
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => undefined });
  });
  const page = context.pages()[0] || (await context.newPage());
  const state = {
    resultPageUrl: config.resultPageUrl || "",
    lastArchiveSnapshotAt: 0
  };

  return {
    async runCheck() {
      const discovery = state.resultPageUrl
        ? { status: "ready", resultPageUrl: state.resultPageUrl }
        : await discoverResultPage(page, config.exam);
      state.resultPageUrl = discovery.resultPageUrl || "";

      if (discovery.status !== "ready") {
        await saveLiveSnapshot(page, config, discovery.status);
        await maybeSaveArchiveSnapshot(page, config, state, discovery.status);
        return {
          status: discovery.status,
          message: discovery.message
        };
      }

      const attemptResult = await attemptSubmission(page, config, discovery.resultPageUrl);
      await saveLiveSnapshot(page, config, attemptResult.status);
      await maybeSaveArchiveSnapshot(page, config, state, attemptResult.status);

      if (attemptResult.status === "success") {
        const artifacts = await saveArtifacts(page, config, discovery.resultPageUrl);
        const resultText = await normalizedPageText(page);
        return {
          ...attemptResult,
          resultPageUrl: discovery.resultPageUrl,
          artifacts,
          resultText
        };
      }

      return {
        ...attemptResult,
        resultPageUrl: discovery.resultPageUrl
      };
    },
    async close() {
      await context.close();
    }
  };
}

export async function runCheck(config) {
  const session = await createCheckerSession(config);
  try {
    return await session.runCheck();
  } finally {
    await session.close();
  }
}

async function discoverResultPage(page, exam) {
  for (const url of DISCOVERY_URLS()) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });
    } catch {
      continue;
    }

    const pageText = await normalizedPageText(page);
    if (isAccessDeniedPage(pageText) || /access denied/i.test(await page.title().catch(() => ""))) {
      return {
        status: "access-denied",
        message: "CBSE's CDN denied the automated browser session.",
        resultPageUrl: ""
      };
    }

    const links = await page.locator("a").evaluateAll((anchors) =>
      anchors.map((anchor) => ({
        text: (anchor.textContent || "").replace(/\s+/g, " ").trim(),
        href: anchor.href || ""
      }))
    );

    for (const link of links) {
      if (!link.href.startsWith("https://cbseresults.nic.in/")) {
        continue;
      }
      if (isResultAnnouncementLink(link.text, exam)) {
        return {
          status: "ready",
          message: "Official result page link found.",
          resultPageUrl: link.href
        };
      }
    }
  }

  return {
    status: "not-published",
    message: "Official result page is not visible yet.",
    resultPageUrl: ""
  };
}

function matchesExam(text, exam) {
  return EXAM_PATTERNS[exam].some((pattern) => pattern.test(text));
}

function isResultAnnouncementLink(text, exam) {
  if (!matchesExam(text, exam)) {
    return false;
  }

  if (/supplementary|compartment/i.test(text)) {
    return false;
  }

  return /result/i.test(text) || /announced on/i.test(text);
}

async function attemptSubmission(page, config, resultPageUrl) {
  const maxCaptchaAttempts = 5;
  let lastDialogMessage = "";

  const handleDialog = async (dialog) => {
    lastDialogMessage = dialog.message();
    await dialog.accept().catch(() => {});
  };

  page.on("dialog", handleDialog);

  try {
    for (let attempt = 1; attempt <= maxCaptchaAttempts; attempt += 1) {
      lastDialogMessage = "";
      await page.goto(resultPageUrl, { waitUntil: "domcontentloaded", timeout: 30000 });

      const formFound = await fillForm(page, config);
      if (!formFound) {
        return {
          status: "portal-shape-changed",
          message: "Could not find the expected CBSE result form fields."
        };
      }

      const captchaSolved = await fillCaptcha(page, config);
      if (!captchaSolved) {
        return {
          status: "captcha-missing",
          message: "Could not locate the captcha image or input."
        };
      }

      await submitForm(page);
      await page.waitForLoadState("domcontentloaded").catch(() => {});
      await page.waitForTimeout(2500);

      const pageText = `${await normalizedPageText(page)} ${lastDialogMessage}`.trim();
      if (isSuccessfulResultPage(pageText)) {
        return {
          status: "success",
          message: "Result page detected."
        };
      }

      if (isCaptchaFailure(pageText)) {
        continue;
      }

      if (isNotPublishedYet(pageText)) {
        return {
          status: "portal-live",
          message: "CBSE result page is live, but the specific result is not available yet."
        };
      }

      if (isCredentialFailure(pageText)) {
        return {
          status: "credentials-rejected",
          message: "The submitted credentials were rejected. Verify roll number, school number, admit card ID, and date of birth."
        };
      }

      return {
        status: "unknown-state",
        message: "Submission completed, but the response page did not match a known success or failure state."
      };
    }
  } finally {
    page.off("dialog", handleDialog);
  }

  return {
    status: "captcha-failed",
    message: "Captcha could not be solved after multiple attempts."
  };
}

async function fillForm(page, config) {
  const rollField = await firstVisible(page, [
    'input[name*="roll" i]',
    'input[id*="roll" i]',
    'input[placeholder*="roll" i]'
  ]);
  const schoolField = await firstVisible(page, [
    'input[name*="school" i]',
    'input[id*="school" i]',
    'input[placeholder*="school" i]'
  ]);
  const admitCardField = await firstVisible(page, [
    'input[name*="admit" i]',
    'input[id*="admit" i]',
    'input[placeholder*="admit" i]',
    'input[name*="card" i]',
    'input[id*="card" i]'
  ]);
  const dobField = await firstVisible(page, [
    'input[name*="dob" i]',
    'input[id*="dob" i]',
    'input[placeholder*="birth" i]',
    'input[placeholder*="dd/mm/yyyy" i]'
  ]);

  if (!rollField || !schoolField || !admitCardField || !dobField) {
    const textInputs = page.locator('input:not([type="hidden"]):not([type="submit"]):not([type="button"])');
    const count = await textInputs.count();
    if (count >= 5) {
      await textInputs.nth(0).fill(config.rollNumber);
      await textInputs.nth(1).fill(config.schoolNumber);
      await textInputs.nth(2).fill(config.admitCardId);
      await textInputs.nth(3).fill(config.dob);
      return true;
    }
    return false;
  }

  await rollField.fill(config.rollNumber);
  await schoolField.fill(config.schoolNumber);
  await admitCardField.fill(config.admitCardId);
  await dobField.fill(config.dob);
  return true;
}

async function fillCaptcha(page, config) {
  const captchaImage = await firstVisible(page, [
    'img[src*="captcha" i]',
    'img[id*="captcha" i]',
    'img[alt*="captcha" i]',
    'img'
  ]);
  const captchaInput = await firstVisible(page, [
    'input[name*="security" i]',
    'input[id*="security" i]',
    'input[name*="captcha" i]',
    'input[id*="captcha" i]'
  ]);

  if (!captchaImage || !captchaInput) {
    const textInputs = page.locator('input:not([type="hidden"]):not([type="submit"]):not([type="button"])');
    const count = await textInputs.count();
    if (count >= 5) {
      const fallbackImage = page.locator("img").nth(0);
      if (!(await fallbackImage.isVisible().catch(() => false))) {
        return false;
      }
      const buffer = await fallbackImage.screenshot();
      const value = await solveCaptcha(config, buffer);
      await textInputs.nth(4).fill(value);
      return true;
    }
    return false;
  }

  const buffer = await captchaImage.screenshot();
  const value = await solveCaptcha(config, buffer);
  await captchaInput.fill(value);
  return true;
}

async function submitForm(page) {
  const submitButton = await firstVisible(page, [
    'input[type="submit"]',
    'button[type="submit"]',
    'button:has-text("Submit")',
    'input[value*="submit" i]'
  ]);

  if (submitButton) {
    await submitButton.click();
    return;
  }

  await page.keyboard.press("Enter");
}

async function firstVisible(page, selectors) {
  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    if (await locator.isVisible().catch(() => false)) {
      return locator;
    }
  }
  return null;
}

async function normalizedPageText(page) {
  const text = await page.locator("body").innerText().catch(() => "");
  return text.replace(/\s+/g, " ").trim();
}

function isCaptchaFailure(text) {
  return /(security pin|captcha).*(invalid|incorrect|wrong)|invalid security pin/i.test(text);
}

function isCredentialFailure(text) {
  return /(incorrect|invalid).*(roll|school|admit|birth|credential)|no record found/i.test(text);
}

function isNotPublishedYet(text) {
  return /not been declared|not available|coming soon|to be announced/i.test(text);
}

function isSuccessfulResultPage(text) {
  const markers = [
    /candidate name/i,
    /mother'?s name/i,
    /father'?s name/i,
    /subject/i,
    /result/i
  ];
  return markers.filter((pattern) => pattern.test(text)).length >= 3;
}

function isAccessDeniedPage(text) {
  return /access denied|permission to access|errors\.edgesuite\.net/i.test(text);
}

async function createBrowserContext(config) {
  const profileDir = path.resolve(fileURLToPath(config.browserProfileDir));
  await fs.mkdir(profileDir, { recursive: true });

  const launchOptions = {
    headless: config.headless,
    viewport: { width: 1440, height: 1200 },
    locale: "en-US",
    extraHTTPHeaders: {
      "accept-language": "en-US,en;q=0.9"
    },
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
    args: [
      "--window-size=1440,1200",
      "--disable-blink-features=AutomationControlled"
    ],
    ignoreDefaultArgs: ["--enable-automation"]
  };

  const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  try {
    await fs.access(chromePath);
    launchOptions.executablePath = chromePath;
  } catch {
    // Fall back to Playwright's bundled browser if Chrome is unavailable.
  }

  return chromium.launchPersistentContext(profileDir, launchOptions);
}

async function saveArtifacts(page, config, resultPageUrl) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const artifactsDir = path.resolve(fileURLToPath(config.artifactsDir));
  await fs.mkdir(artifactsDir, { recursive: true });

  const htmlPath = path.join(artifactsDir, `result-${timestamp}.html`);
  const screenshotPath = path.join(artifactsDir, `result-${timestamp}.png`);
  const metadataPath = path.join(artifactsDir, `result-${timestamp}.json`);
  const textPath = path.join(artifactsDir, `result-${timestamp}.txt`);

  await fs.writeFile(htmlPath, await page.content(), "utf8");
  await page.screenshot({ path: screenshotPath, fullPage: true });
  await fs.writeFile(textPath, await normalizedPageText(page), "utf8");
  await fs.writeFile(
    metadataPath,
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        resultPageUrl,
        title: await page.title()
      },
      null,
      2
    ),
    "utf8"
  );

  return {
    htmlPath,
    screenshotPath,
    metadataPath,
    textPath
  };
}

async function saveLiveSnapshot(page, config, status) {
  if (!config.saveLiveSnapshot) {
    return;
  }

  const artifactsDir = path.resolve(fileURLToPath(config.artifactsDir));
  const liveDir = path.join(artifactsDir, "live");
  await fs.mkdir(liveDir, { recursive: true });

  const screenshotPath = path.join(liveDir, "latest.png");
  const htmlPath = path.join(liveDir, "latest.html");
  const metadataPath = path.join(liveDir, "latest.json");

  try {
    await page.screenshot({ path: screenshotPath, fullPage: true });
    await fs.writeFile(htmlPath, await page.content(), "utf8");
    await fs.writeFile(
      metadataPath,
      JSON.stringify(
        {
          checkedAt: new Date().toISOString(),
          status,
          url: page.url(),
          title: await page.title().catch(() => "")
        },
        null,
        2
      ),
      "utf8"
    );
  } catch {
    // The page may not be fully navigated yet when discovery fails early.
  }
}

async function maybeSaveArchiveSnapshot(page, config, state, status) {
  if (config.archiveSnapshotMinutes <= 0) {
    return;
  }

  const now = Date.now();
  const intervalMs = config.archiveSnapshotMinutes * 60 * 1000;
  if (now - state.lastArchiveSnapshotAt < intervalMs) {
    return;
  }

  state.lastArchiveSnapshotAt = now;

  const artifactsDir = path.resolve(fileURLToPath(config.artifactsDir));
  const archiveDir = path.join(artifactsDir, "archive-snapshots");
  await fs.mkdir(archiveDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const screenshotPath = path.join(archiveDir, `snapshot-${timestamp}-${status}.png`);
  const metadataPath = path.join(archiveDir, `snapshot-${timestamp}-${status}.json`);

  try {
    await page.screenshot({ path: screenshotPath, fullPage: true });
    await fs.writeFile(
      metadataPath,
      JSON.stringify(
        {
          checkedAt: new Date().toISOString(),
          status,
          url: page.url(),
          title: await page.title().catch(() => "")
        },
        null,
        2
      ),
      "utf8"
    );
  } catch {
    // Ignore intermittent page capture failures.
  }
}
