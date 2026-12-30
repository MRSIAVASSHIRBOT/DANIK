/**
 * Validate optional Worker bindings for the Telegram Business text sticker renderer.
 * The URL and token must be supplied together so partial configuration never deploys.
 */
export function resolveBusinessStickerRendererConfig(env = {}) {
  const urlValue = typeof env.BUSINESS_TEXT_STICKER_RENDERER_URL === "string"
    ? env.BUSINESS_TEXT_STICKER_RENDERER_URL.trim()
    : "";
  const token = typeof env.BUSINESS_TEXT_STICKER_RENDERER_TOKEN === "string"
    ? env.BUSINESS_TEXT_STICKER_RENDERER_TOKEN.trim()
    : "";

  if (!urlValue && !token) return null;
  if (!urlValue || !token) {
    throw new Error("Business sticker renderer URL and token must be configured together.");
  }
  if (token.length < 32) {
    throw new Error("Business sticker renderer token must contain at least 32 characters.");
  }

  let parsed;
  try {
    parsed = new URL(urlValue);
  } catch {
    throw new Error("Business sticker renderer URL is invalid.");
  }

  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== "/render" ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error("Business sticker renderer URL must be a bare HTTPS /render endpoint.");
  }

  return {
    url: parsed.href,
    token,
    bindings: [
      {
        name: "BUSINESS_TEXT_STICKER_RENDERER_URL",
        type: "plain_text",
        text: parsed.href,
      },
      {
        name: "BUSINESS_TEXT_STICKER_RENDERER_TOKEN",
        type: "secret_text",
        text: token,
      },
    ],
  };
}
