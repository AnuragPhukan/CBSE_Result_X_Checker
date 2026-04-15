import { loadConfig } from "./config.js";
import { createCheckerSession } from "./checker.js";
import { sendNotification } from "./notifier.js";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

async function main() {
  const config = loadConfig();
  let attempt = 0;
  const session = await createCheckerSession(config);
  const notificationState = await loadNotificationState(config);

  try {
    while (true) {
      attempt += 1;
      const startedAt = new Date().toISOString();
      console.log(`[${startedAt}] Starting check attempt ${attempt}`);

      try {
        const result = await session.runCheck();
        console.log(`[${new Date().toISOString()}] ${result.status}: ${result.message}`);

        if (result.status === "portal-live" && !notificationState.portalLiveNotified) {
          await sendNotification(
            config,
            "CBSE Result Portal Is Live",
            `The Class ${config.exam} result page is now visible on results.cbse.nic.in. The checker will keep trying your credentials.`,
            {
              result
            }
          );
          notificationState.portalLiveNotified = true;
          await saveNotificationState(config, notificationState);
        }

        if (result.status === "success") {
          await sendNotification(
            config,
            "CBSE Result Detected",
            `Your CBSE Class ${config.exam} result page was found.`,
            {
              result
            }
          );
          notificationState.resultNotified = true;
          await saveNotificationState(config, notificationState);
          console.log(JSON.stringify(result, null, 2));
          return;
        }

        if (config.once) {
          return;
        }

        if (config.maxAttempts > 0 && attempt >= config.maxAttempts) {
          return;
        }
      } catch (error) {
        console.error(`[${new Date().toISOString()}] Check failed: ${error.message}`);
        if (config.once) {
          process.exitCode = 1;
          return;
        }
      }

      await delay(config.intervalSeconds * 1000);
    }
  } finally {
    await session.close();
  }
}

async function loadNotificationState(config) {
  const statePath = path.resolve(fileURLToPath(config.stateFile));

  try {
    const contents = await fs.readFile(statePath, "utf8");
    return JSON.parse(contents);
  } catch {
    return {
      portalLiveNotified: false,
      resultNotified: false
    };
  }
}

async function saveNotificationState(config, state) {
  const statePath = path.resolve(fileURLToPath(config.stateFile));
  await fs.mkdir(path.dirname(statePath), { recursive: true });
  await fs.writeFile(statePath, JSON.stringify(state, null, 2), "utf8");
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
