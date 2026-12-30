const MAX_STICKER_BYTES = 512 * 1024;
export const MAX_BUSINESS_STICKER_TEXT_CHARS = 1000;

function wrapPersianText(value, maxLineLength = 24) {
  const paragraphs = value.replace(/\r\n?/g, "\n").split("\n");
  const lines = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const chars = Array.from(word);
      while (chars.length > maxLineLength) {
        if (line) {
          lines.push(line);
          line = "";
        }
        lines.push(chars.splice(0, maxLineLength).join(""));
      }
      const candidate = line ? line + " " + chars.join("") : chars.join("");
      if (line && Array.from(candidate).length > maxLineLength) {
        lines.push(line);
        line = chars.join("");
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }
  return lines.join("\n");
}

export async function renderBusinessTextSticker(env, text, deps = {}) {
  if (typeof text !== "string" || !text.trim() ||
      Array.from(text).length > MAX_BUSINESS_STICKER_TEXT_CHARS) {
    throw new Error("business_sticker_text_invalid");
  }

  let bytes;
  if (typeof deps.renderBusinessStickerWebP === "function") {
    bytes = await deps.renderBusinessStickerWebP(env, text);
  } else {
    if (!env?.IMAGES ||
        typeof env.IMAGES.input !== "function" ||
        typeof env.IMAGES.text !== "function") {
      throw new Error("cloudflare_images_binding_missing");
    }

    const canvas = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">',
      '<rect x="12" y="12" width="488" height="488" rx="54" fill="#302343" fill-opacity="0.97" stroke="#c69cff" stroke-width="8"/>',
      '<path d="M56 72h400" stroke="#8d69b6" stroke-width="3" stroke-linecap="round"/>',
      '</svg>',
    ].join("");
    const base = env.IMAGES.input(new Response(canvas, {
      headers: { "content-type": "image/svg+xml" },
    }).body);
    const overlay = env.IMAGES.text(wrapPersianText(text), {
      color: "#ffffff",
      size: 38,
    }).transform({
      width: 440,
      height: 380,
      fit: "contain",
    });
    const output = await base
      .draw(overlay, { top: 66, left: 36 })
      .output({ format: "image/webp" });
    const response = output?.response?.();
    if (!response?.ok) throw new Error("cloudflare_images_render_failed");
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("image/webp")) {
      throw new Error("cloudflare_images_invalid_output");
    }
    bytes = new Uint8Array(await response.arrayBuffer());
  }

  if (bytes instanceof ArrayBuffer) bytes = new Uint8Array(bytes);
  if (!ArrayBuffer.isView(bytes) || bytes.byteLength <= 0 ||
      bytes.byteLength > MAX_STICKER_BYTES) {
    throw new Error("business_sticker_output_size_invalid");
  }
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

export async function sendBusinessStickerBytes(env, params, bytes, deps = {}) {
  if (typeof deps.telegramStickerUpload === "function") {
    return deps.telegramStickerUpload(env, params, bytes);
  }
  if (typeof env?.TELEGRAM_BOT_TOKEN !== "string" || !env.TELEGRAM_BOT_TOKEN) {
    throw new Error("telegram_api_not_configured");
  }

  const form = new FormData();
  form.set("business_connection_id", params.business_connection_id);
  form.set("chat_id", String(params.chat_id));
  form.set("reply_parameters", JSON.stringify(params.reply_parameters));
  form.set("sticker", new Blob([bytes], { type: "image/webp" }), "sticker.webp");

  const fetcher = typeof deps.fetch === "function" ? deps.fetch : fetch;
  const response = await fetcher(
    "https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendSticker",
    {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(8000),
      redirect: "manual",
    },
  );
  if (response.status >= 300 && response.status < 400) {
    throw new Error("telegram_sticker_upload_redirect_rejected");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || data.ok !== true) {
    throw new Error("telegram_sticker_upload_failed");
  }
  return data.result;
}
