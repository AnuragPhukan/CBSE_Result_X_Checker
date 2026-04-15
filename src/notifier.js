import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import { promisify } from "node:util";
import nodemailer from "nodemailer";

const execFileAsync = promisify(execFile);

export async function sendNotification(config, title, message, payload = {}) {
  for (const method of config.notifyMethods) {
    try {
      if (method === "webhook") {
        await sendWebhookNotification(config, title, message, payload);
        continue;
      }

      if (method === "email") {
        await sendEmailNotification(config, title, message, payload);
        continue;
      }

      if (method === "osascript") {
        if (process.platform !== "darwin") {
          console.warn('Notification method "osascript" is only supported on macOS.');
          continue;
        }
        await execFileAsync("osascript", [
          "-e",
          `display notification ${toAppleScriptString(message)} with title ${toAppleScriptString(title)}`
        ]);
        continue;
      }

      console.log(`${title}: ${message}`);
    } catch (error) {
      console.error(`Notification method "${method}" failed: ${error.message}`);
    }
  }
}

function toAppleScriptString(value) {
  return JSON.stringify(String(value));
}

async function sendWebhookNotification(config, title, message, payload) {
  if (!config.notifyWebhookUrl) {
    throw new Error("NOTIFY_WEBHOOK_URL is empty");
  }

  const response = await fetch(config.notifyWebhookUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title,
      message,
      ...payload
    })
  });

  if (!response.ok) {
    throw new Error(`Webhook notification failed with ${response.status}`);
  }
}

async function sendEmailNotification(config, title, message, payload) {
  if (!config.notifyEmailTo) {
    throw new Error("NOTIFY_EMAIL_TO is empty");
  }

  if (!config.smtpHost || !config.smtpUser || !config.smtpPass || !config.smtpFrom) {
    throw new Error("SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM are required for email notifications");
  }

  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure,
    requireTLS: config.smtpRequireTls,
    auth: {
      user: config.smtpUser,
      pass: config.smtpPass
    }
  });

  await transporter.sendMail({
    from: config.smtpFrom,
    to: config.notifyEmailTo,
    subject: title,
    text: buildEmailText(message, payload),
    attachments: await buildEmailAttachments(payload)
  });
}

function buildEmailText(message, payload) {
  const sections = [message];
  const result = payload?.result;

  if (result?.resultText) {
    sections.push("Fetched page text:");
    sections.push(result.resultText);
  }

  sections.push("Payload:");
  sections.push(JSON.stringify(payload, null, 2));

  return sections.join("\n\n");
}

async function buildEmailAttachments(payload) {
  const result = payload?.result;
  const artifacts = result?.artifacts;
  if (!artifacts) {
    return [];
  }

  const files = [
    artifacts.screenshotPath,
    artifacts.textPath,
    artifacts.metadataPath
  ].filter(Boolean);

  const attachments = [];
  for (const file of files) {
    try {
      await fs.access(file);
      attachments.push({ path: file });
    } catch {
      // Skip missing artifacts.
    }
  }
  return attachments;
}
