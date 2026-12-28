export const WHISPER_MODEL = "@cf/openai/whisper-large-v3-turbo";
export const MAX_TRANSCRIPTION_AUDIO_BYTES = 2_000_000;
export const MAX_TRANSCRIPT_CHARS = 3_500;

const TRANSCRIPTION_LANGUAGE = "fa";
const TRANSCRIPTION_PROMPT =
  "این گفتار به زبان فارسی ایران است. متن را دقیقاً به خط فارسی پیاده کن؛ واژه‌های تخصصی و نام‌ها را حفظ کن و چیزی اضافه یا خلاصه نکن.";

function normalizeTranscript(value) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\t\u00a0 ]+/g, " ")
    .trim()
    .slice(0, MAX_TRANSCRIPT_CHARS);
}

function encodeBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

/**
 * Transcribe bounded Telegram audio through Cloudflare Workers AI.
 * The caller is responsible for explicit consent and owner/chat authorization.
 */
export async function transcribeAudioBuffer(env, bytes, options = {}) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1) {
    throw new Error("transcription_audio_invalid");
  }
  if (bytes.byteLength > MAX_TRANSCRIPTION_AUDIO_BYTES) {
    throw new Error("transcription_audio_too_large");
  }

  const modelInput = {
    audio: encodeBase64(bytes),
    task: "transcribe",
    language: TRANSCRIPTION_LANGUAGE,
    initial_prompt: TRANSCRIPTION_PROMPT,
    beam_size: 5,
  };

  let result;
  if (typeof options.runWhisper === "function") {
    result = await options.runWhisper(bytes, {
      model: WHISPER_MODEL,
      input: modelInput,
    });
  } else {
    if (!env?.AI || typeof env.AI.run !== "function") {
      throw new Error("workers_ai_not_configured");
    }
    result = await env.AI.run(WHISPER_MODEL, modelInput);
  }

  const rawText = typeof result === "string" ? result : result?.text;
  const text = normalizeTranscript(rawText);
  if (!text) throw new Error("transcription_result_empty");
  return text;
}
