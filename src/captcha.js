import { createWorker } from "tesseract.js";

export async function solveCaptcha(config, imageBuffer) {
  try {
    if (config.captchaProvider === "ollama") {
      return await solveWithOllama(config, imageBuffer);
    }

    if (config.captchaProvider === "openai-compatible") {
      return await solveWithVisionApi(config, imageBuffer);
    }
  } catch (error) {
    console.warn(`Primary captcha provider failed: ${error.message}. Falling back to Tesseract.`);
  }

  return solveWithTesseract(imageBuffer);
}

async function solveWithTesseract(imageBuffer) {
  const worker = await createWorker("eng");

  try {
    await worker.setParameters({
      tessedit_char_whitelist: "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789",
      preserve_interword_spaces: "0"
    });

    const { data } = await worker.recognize(imageBuffer);
    const text = sanitizeCaptcha(data.text);
    if (!text) {
      throw new Error("OCR returned an empty captcha value");
    }
    return text;
  } finally {
    await worker.terminate();
  }
}

async function solveWithOllama(config, imageBuffer) {
  const response = await fetch(`${config.ollamaBaseUrl}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: config.ollamaModel,
      stream: false,
      messages: [
        {
          role: "user",
          content: "Read this CBSE captcha image and return only the exact security pin characters, with no spaces or punctuation.",
          images: [imageBuffer.toString("base64")]
        }
      ]
    })
  });

  if (!response.ok) {
    throw new Error(`Ollama request failed with ${response.status}`);
  }

  const json = await response.json();
  const text = sanitizeCaptcha(json.message?.content ?? "");
  if (!text) {
    throw new Error("Vision model returned an empty captcha value");
  }
  return text;
}

async function solveWithVisionApi(config, imageBuffer) {
  if (!config.visionBaseUrl || !config.visionModel || !config.visionApiKey) {
    throw new Error("VISION_BASE_URL, VISION_MODEL, and VISION_API_KEY are required for openai-compatible captcha solving");
  }

  const response = await fetch(config.visionBaseUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.visionApiKey}`
    },
    body: JSON.stringify({
      model: config.visionModel,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Read this CBSE captcha image and return only the exact security pin characters, with no spaces or punctuation."
            },
            {
              type: "image_url",
              image_url: {
                url: `data:image/png;base64,${imageBuffer.toString("base64")}`
              }
            }
          ]
        }
      ]
    })
  });

  if (!response.ok) {
    throw new Error(`Vision API request failed with ${response.status}`);
  }

  const json = await response.json();
  const text = sanitizeCaptcha(json.choices?.[0]?.message?.content ?? "");
  if (!text) {
    throw new Error("Vision API returned an empty captcha value");
  }
  return text;
}

function sanitizeCaptcha(value) {
  return String(value).replace(/[^A-Za-z0-9]/g, "").trim();
}
