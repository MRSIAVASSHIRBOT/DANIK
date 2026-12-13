/**
 * Bounded Bot API interaction commands for the native Worker runtime.
 * Account-level MTProto operations are deliberately not emulated here.
 */
const OWNER_SCOPE = "owner";
const EFFECTS = Object.freeze({
  love: "💖 💗 💓 💞 💘 💝", happy: "🎉 😄 ✨ 🥳 🎊",
  sad: "🌧️ 😔 💙 ☁️", angry: "😤 🔥 😠 💢", fuck: "🔥 😎 ⚡ 🥊",
});
const JOKES = [
  "به برنامه‌نویس گفتند چرا دیر رسیدی؟ گفت: داشتم باگِ مسیر رو دیباگ می‌کردم! 😄",
  "یک پایتونی به دوستش گفت: من با همه کنار میام؛ فقط با تورفتگی مشکل دارم!",
  "گفتند هوش مصنوعی جای انسان را می‌گیرد؟ گفت: اول بگذارید جای فایل گمشده را پیدا کند! 😅",
];
const PLATFORM_LIMITED = new Set(["burn","swap","whisper","lock","unlock","filter","clean","typing","voice","video","photo","document","round","location","ban","unban","pin","pdf","onreply"]);
const SUPPORTED_COMMANDS = new Set([
  "joke","roll","time","type","load","hack","fal","lucky","love","happy","sad","angry","fuck",
  "on","off","save","promises","viewpromises","delpromises","contract","steps","stepsdone",
  "stop","cancel","stopsync","sync","ask","veto","quiz","read","readack","onreply",
  ...PLATFORM_LIMITED,"interactions","interact","fun"
]);

function parseToken(text) {
  if (typeof text !== "string") return null;
  const token = text.trim().split(/\s+/, 1)[0] || "";
  if (!/^[./-][a-z][a-z0-9_]*$/i.test(token)) return null;
  return token.slice(1).toLowerCase();
}
function argument(text) {
  const value = text.trim();
  const firstSpace = value.search(/\s/);
  return firstSpace < 0 ? "" : value.slice(firstSpace).trim();
}
function cleanText(value, max = 1200) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max);
}
function randomInt(max) {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return bytes[0] % max;
}
function makeId() { return crypto.randomUUID().replace(/-/g, "").slice(0, 10); }
async function crypt(value, encodedKey, mode, serialized) {
  if (typeof encodedKey !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(encodedKey)) throw new Error("interaction_encryption_unavailable");
  const decode = input => {
    const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
    return Uint8Array.from(binary, c => c.charCodeAt(0));
  };
  const raw = decode(encodedKey);
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [mode]);
  if (mode === "encrypt") {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(value)));
    const encode = bytes => {
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
    };
    return JSON.stringify({iv:encode(iv),data:encode(data)});
  }
  const record = JSON.parse(serialized);
  const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(record.iv)},key,decode(record.data));
  return new TextDecoder().decode(plain);
}
async function send(env, chatId, text, deps) {
  if (typeof deps?.sendMessage === "function") return deps.sendMessage(env, chatId, text);
  if (typeof deps?.telegramMethod === "function") return deps.telegramMethod(env, "sendMessage", {chat_id:chatId,text});
  throw new Error("interaction_reply_unavailable");
}
async function readEnabled(env) {
  const row = await env.NATIVE_DB.prepare("SELECT enabled FROM native_interaction_settings WHERE owner_scope = ? LIMIT 1").bind(OWNER_SCOPE).first();
  return row?.enabled !== 0;
}
async function setEnabled(env, enabled, now) {
  await env.NATIVE_DB.prepare("INSERT INTO native_interaction_settings (owner_scope, enabled, updated_at) VALUES (?, ?, ?) ON CONFLICT(owner_scope) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at").bind(OWNER_SCOPE,enabled?1:0,now).run();
}
async function saveRecord(env, kind, value, now) {
  const id = makeId();
  const ciphertext = await crypt(value,env.QUEUE_ENCRYPTION_KEY,"encrypt");
  await env.NATIVE_DB.prepare("INSERT INTO native_interaction_records (record_id, owner_scope, kind, payload_ciphertext, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'active', ?, ?)").bind(id,OWNER_SCOPE,kind,ciphertext,now,now).run();
  return id;
}
async function listRecords(env, kind) {
  const result = await env.NATIVE_DB.prepare("SELECT record_id, payload_ciphertext FROM native_interaction_records WHERE owner_scope = ? AND kind = ? AND status = 'active' ORDER BY created_at DESC LIMIT 10").bind(OWNER_SCOPE,kind).all();
  return Array.isArray(result?.results) ? result.results : [];
}

export function isInteractionCommand(text) { return parseToken(text) !== null; }

export async function handleNativeInteractionCommand(env, message, deps = {}, nowMs = Date.now()) {
  let command = parseToken(message?.text);
  if (!command || command === "help" || command === "menu" || !SUPPORTED_COMMANDS.has(command)) return null;
  const rawToken = String(message.text).trim().split(/\s+/, 1)[0] || "";
  if (rawToken.startsWith("/") && (command === "stop" || command === "quiz")) return null;
  let arg = argument(message.text);
  if (command === "fun") {
    const [subcommand, ...rest] = arg.split(/\s+/).filter(Boolean);
    if (!subcommand) {
      await send(env, message.chatId, "🎉 مرکز سرگرمی\n.fun joke | .fun roll موضوع | .fun time | .fun type متن | .fun load | .fun hack | .fun love | .fun happy | .fun sad | .fun angry | .fun fal | .fun lucky", deps);
      return { status: "fun_help_shown" };
    }
    command = subcommand.toLowerCase();
    arg = rest.join(" ");
  } else if (command === "interact") {
    const [subcommand, action, ...rest] = arg.split(/\s+/).filter(Boolean);
    if (!subcommand || ["help", "status"].includes(subcommand.toLowerCase())) {
      command = "interactions";
      arg = "";
    } else {
      command = subcommand.toLowerCase();
      arg = [action, ...rest].filter(Boolean).join(" ");
      if (command === "promises") {
        const [operation, ...values] = arg.split(/\s+/).filter(Boolean);
        if (operation === "delete" || operation === "del") { command = "delpromises"; arg = values.join(" "); }
        else if (operation === "add" || operation === "save") { command = "save"; arg = values.join(" "); }
        else { command = "promises"; arg = ""; }
      } else if (command === "steps" && action === "done") {
        command = "stepsdone";
        arg = rest.join(" ");
      }
    }
  }
  if (!SUPPORTED_COMMANDS.has(command)) return null;
  const now = Math.floor(nowMs/1000);
  const reply = text => send(env,message.chatId,text,deps);
  if (command === "interactions") {
    if (message.isOwner !== true) {
      await reply("این فهرست مدیریتی فقط برای مالک ربات فعال است.");
      return {status:"owner_only"};
    }
    await reply([
      "✨ مرکز فرمان‌های تعاملی EL_AI",
      "سرگرمی عمومی: /fun joke | /fun roll موضوع | /fun time | /fun type متن | /fun load | /fun hack | /fun love | /fun happy | /fun sad | /fun angry | /fun fal | /fun lucky",
      "ذخیره‌سازی خصوصی: /interact on | /interact off | /interact promises add متن | /interact promises list | /interact promises delete ID",
      "توافق و مراحل: /interact contract متن | /interact contract list | /interact steps مرحله۱ ; مرحله۲ | /interact steps done ID شماره",
      "تعامل واقعی: /interact ask پرسش | گزینه۱ ; گزینه۲ (نظرسنجی تلگرام) | /interact sync ISO-8601 | متن (یادآوری) | /interact stopsync ID",
      "توقف: /interact stop یا /interact cancel (توقف تولید پاسخ جاری)",
      "محدودیت‌های Bot API یا نیازمند Userbot محلی: burn, swap, whisper, lock, unlock, filter, clean, typing, voice, video, photo, document, round, location, ban, unban, pin, pdf, onreply, veto",
      "هیچ رسید خواندن، حذف قطعی، فایل محرمانه یا اقدام واقعی دستگاه جعل نمی‌شود. /read فقط محدودیت API را توضیح می‌دهد."
    ].join("\n"));
    return {status:"interaction_catalogue_shown"};
  }
  if (["joke","roll","time","type","load","hack","fal","lucky",...Object.keys(EFFECTS)].includes(command)) {
    if (command === "joke") await reply(JOKES[randomInt(JOKES.length)]);
    else if (command === "roll") {
      const topic=cleanText(arg,100);
      await reply(topic ? "🎲 نتیجهٔ تصادفی برای «"+topic+"»: "+(randomInt(100)+1)+" از ۱۰۰" : "روش استفاده: .roll موضوع");
    } else if (command === "time") {
      await reply("🕰️ زمان ایران: "+new Intl.DateTimeFormat("fa-IR",{timeZone:"Asia/Tehran",dateStyle:"long",timeStyle:"medium"}).format(new Date(nowMs)));
    } else if (command === "type") {
      const value=cleanText(arg,3500); await reply(value ? "⌨️ "+value : "روش استفاده: .type متن");
    } else if (command === "load") {
      await reply("⏳ "+cleanText(arg||"در حال آماده‌سازی",100)+"\n[██████████] 100٪\nاین فقط یک افکت نمایشی است.");
    } else if (command === "hack") {
      await reply("🧪 شبیه‌ساز نمایشی برای «"+cleanText(arg||"دوست شما",80)+"»\nهیچ دستگاه یا حسابی بررسی یا دست‌کاری نشد. 😄");
    } else if (EFFECTS[command]) await reply(EFFECTS[command]);
    else if (command === "fal") await reply("🍃 فال امروز: «راه روشن از قدم‌های کوچک ساخته می‌شود.»\nاین جمله تألیفی است و به حافظ یا منبع دینی نسبت داده نمی‌شود.");
    else {
      const lines=["✨ امروز یک انتخاب کوچک و خوب می‌تواند شروع تازه‌ای باشد.","🌱 با آرامش پیش برو؛ عجله همیشه نشانهٔ پیشرفت نیست.","🌤️ گاهی بهترین شانس، فرصتی است که خودت می‌سازی."];
      await reply(lines[randomInt(lines.length)]);
    }
    return {status:"interaction_replied",command};
  }
  if (message.isOwner !== true) { await reply("این فرمان تعاملی فقط در فضای خصوصی مالک ربات فعال است."); return {status:"owner_only"}; }
  if (!env.NATIVE_DB || typeof env.NATIVE_DB.prepare !== "function") { await reply("ذخیره‌سازی امن در دسترس نیست؛ هیچ تغییری انجام نشد."); return {status:"storage_unavailable"}; }
  if (command === "on" || command === "off") {
    await setEnabled(env,command==="on",now);
    await reply(command==="on"?"✅ قابلیت‌های تعاملی روشن شدند.":"🔕 قابلیت‌های تعاملی خاموش شدند.");
    return {status:command==="on"?"interaction_enabled":"interaction_disabled"};
  }
  if (!(await readEnabled(env))) { await reply("قابلیت‌های تعاملی خاموش هستند. برای فعال‌سازی: .on"); return {status:"interaction_disabled"}; }
  if (command === "save") {
    const value=cleanText(arg,1000); if(!value){await reply("روش استفاده: .save متن تعهد یا یادداشت");return {status:"invalid_input"};}
    const id=await saveRecord(env,"promise",value,now); await reply("یادداشت/تعهد خصوصی ذخیره شد. شناسه: "+id); return {status:"promise_saved",id};
  }
  if (command === "promises" || command === "viewpromises") {
    const rows=await listRecords(env,"promise"); const lines=[];
    for(const row of rows) lines.push("• "+row.record_id+": "+await crypt(row.payload_ciphertext,env.QUEUE_ENCRYPTION_KEY,"decrypt",row.payload_ciphertext));
    await reply(lines.length?"موارد ذخیره‌شده:\n"+lines.join("\n"):"مورد ذخیره‌شده‌ای وجود ندارد.");
    return {status:"promises_listed",count:rows.length};
  }
  if (command === "delpromises") {
    const id=cleanText(arg,20); if(!/^[a-f0-9]{10}$/i.test(id)){await reply("روش استفاده: .delpromises شناسه");return {status:"invalid_record_id"};}
    const result=await env.NATIVE_DB.prepare("UPDATE native_interaction_records SET status = 'deleted', updated_at = ? WHERE record_id = ? AND owner_scope = ? AND kind = 'promise' AND status = 'active'").bind(now,id,OWNER_SCOPE).run();
    await reply(result?.meta?.changes?"مورد "+id+" حذف شد.":"موردی با این شناسه پیدا نشد."); return {status:result?.meta?.changes?"promise_deleted":"promise_not_found"};
  }
  if (command === "contract") {
    if(/^list$/i.test(arg)){
      const rows=await listRecords(env,"contract");const lines=[];
      for(const row of rows)lines.push("• "+row.record_id+": "+await crypt(row.payload_ciphertext,env.QUEUE_ENCRYPTION_KEY,"decrypt",row.payload_ciphertext));
      await reply(lines.length?"پیش‌نویس‌های توافق:\n"+lines.join("\n"):"توافقی ثبت نشده است.");
      return {status:"contracts_listed",count:rows.length};
    }
    const value=cleanText(arg,1000);if(!value){await reply("روش استفاده: .contract متن توافق | .contract list");return {status:"invalid_input"};}
    const id=await saveRecord(env,"contract",value,now);await reply("پیش‌نویس توافق ذخیره شد: "+id+"\nاین ثبت، امضای دوطرفه یا قرارداد حقوقی محسوب نمی‌شود.");
    return {status:"contract_draft_saved",id};
  }
  if (command === "steps") {
    const value=cleanText(arg,1000);if(!value){await reply("روش استفاده: .steps مرحله ۱ ; مرحله ۲ ; مرحله ۳");return {status:"invalid_input"};}
    const steps=value.split(";").map(item=>cleanText(item,180)).filter(Boolean).slice(0,12);
    if(!steps.length){await reply("حداقل یک مرحله وارد کن.");return {status:"invalid_input"};}
    const id=await saveRecord(env,"steps",JSON.stringify(steps),now);
    await reply("چک‌لیست "+id+" ساخته شد:\n"+steps.map((step,index)=>(index+1)+". "+step).join("\n")+"\nثبت پیشرفت: .stepsdone شناسه شماره");
    return {status:"steps_created",id,count:steps.length};
  }
  if (command === "stepsdone") {
    const [id,number]=arg.split(/\s+/);const stepNumber=Number(number);
    const result=await env.NATIVE_DB.prepare("SELECT payload_ciphertext FROM native_interaction_records WHERE record_id = ? AND owner_scope = ? AND kind = 'steps' AND status = 'active' LIMIT 1").bind(id,OWNER_SCOPE).all();
    const row=result?.results?.[0];
    if(!row||!Number.isInteger(stepNumber)||stepNumber<1){await reply("شناسه یا شماره مرحله معتبر نیست.");return {status:"steps_not_found"};}
    const steps=JSON.parse(await crypt(row.payload_ciphertext,env.QUEUE_ENCRYPTION_KEY,"decrypt",row.payload_ciphertext));
    if(stepNumber>steps.length){await reply("شماره مرحله در این چک‌لیست وجود ندارد.");return {status:"invalid_step"};}
    steps[stepNumber-1]="✓ "+steps[stepNumber-1].replace(/^✓\s*/,"");
    const ciphertext=await crypt(JSON.stringify(steps),env.QUEUE_ENCRYPTION_KEY,"encrypt");
    await env.NATIVE_DB.prepare("UPDATE native_interaction_records SET payload_ciphertext = ?, updated_at = ? WHERE record_id = ? AND owner_scope = ? AND kind = 'steps' AND status = 'active'").bind(ciphertext,now,id,OWNER_SCOPE).run();
    await reply("پیشرفت ثبت شد:\n"+steps.map((step,index)=>(index+1)+". "+step).join("\n"));
    return {status:"step_completed",id,step:stepNumber};
  }
  if (command === "stop" || command === "cancel" || command === "stopsync") {
    const result=await env.NATIVE_DB.prepare("UPDATE native_interaction_records SET status = 'cancelled', updated_at = ? WHERE owner_scope = ? AND status = 'active' AND kind IN ('contract','steps','onreply','sync')").bind(now,OWNER_SCOPE).run();
    await reply("درخواست توقف ثبت شد. "+Number(result?.meta?.changes||0)+" مورد فعال لغو شد.");
    return {status:"interactions_cancelled",count:Number(result?.meta?.changes||0)};
  }
  if (command === "sync") {
    await reply("برای یادآوری زمان‌بندی‌شده از سامانهٔ موجود استفاده کن:\n/remind 2026-12-20T18:30:00+01:00 | متن یادآوری\nلغو: /cancelremind شناسه");
    return {status:"reminder_guidance"};
  }
  if (command === "ask") {
    const value=cleanText(arg,500);if(!value){await reply("روش استفاده: .ask پرسش بله/خیر");return {status:"invalid_input"};}
    const id=await saveRecord(env,"ask",value,now);await reply("❓ پرسش ثبت شد: "+value+"\nشناسه: "+id+"\nثبت پاسخ چندنفره و دکمهٔ رأی‌گیری هنوز فعال نیست.");
    return {status:"ask_saved",id};
  }
  if (command === "veto") {
    await reply("فرایند چندمرحله‌ای Veto به رأی‌گیری گروهی و callback چندکاربره نیاز دارد؛ فعلاً از /poll برای نظرسنجی خصوصی استفاده کن.");
    return {status:"veto_not_available"};
  }
  if (command === "quiz") { await reply("روش استفاده: /quiz پرسش | پاسخ درست ; گزینه دیگر"); return {status:"quiz_guidance"}; }
  if (command === "read") { await reply("Bot API وضعیت دقیق خوانده‌شدن پیام را در اختیار این ربات نمی‌گذارد؛ فقط می‌توانی دریافت پیام را با .readack صریحاً تأیید کنی."); return {status:"read_receipt_limited"}; }
  if (command === "readack") { await reply("✅ دریافت پیام به‌صورت دستی و صریح تأیید شد."); return {status:"read_acknowledged"}; }
  if (command === "onreply") { await reply("پاسخ خودکار یک‌باره تا تکمیل رضایت مخاطب، انقضا و کنترل تکرار فعال نیست."); return {status:"onreply_not_available"}; }
  if (PLATFORM_LIMITED.has(command)) {
    const descriptions={
      burn:"حذف زمان‌دار تضمین‌شده نیست؛ Telegram پاک‌شدن نسخهٔ دریافت‌کننده را تضمین نمی‌کند.",
      swap:"مبادلهٔ فایل بین دو حساب نیازمند جریان رضایت و دسترسی متقابل است.",
      whisper:"ارسال خصوصی فقط به کاربری ممکن است که قبلاً ربات را شروع کرده باشد؛ تحویل محرمانه تضمین نمی‌شود.",
      lock:"رمزگذاری فایل باید پیش از بارگذاری در دستگاه فرستنده انجام شود؛ این Worker آن را شبیه‌سازی نمی‌کند.",
      unlock:"بازکردن فایل رمزگذاری‌شده باید روی دستگاه گیرنده انجام شود؛ کلید در چت یا Worker دریافت نمی‌شود.",
      filter:"مدیریت فیلتر گروهی در این ربات خصوصی‌محور فعال نیست و به مجوز مدیر گروه نیاز دارد.",
      clean:"حذف فرادادهٔ تصویر باید در پردازش محلی فایل انجام شود؛ مسیر Worker هنوز این قابلیت را ندارد.",
      typing:"وضعیت نوشتن فقط هنگام پردازش واقعی قابل نمایش است؛ افکت جعلی اجرا نمی‌شود.",
      voice:"ربات وانمود نمی‌کند فایل صوتی واقعی ضبط یا ارسال کرده است.",
      video:"ربات وانمود نمی‌کند فایل ویدئویی واقعی ضبط یا ارسال کرده است.",
      photo:"ربات وانمود نمی‌کند عکس واقعی ارسال شده است.",
      document:"ربات وانمود نمی‌کند سند واقعی ارسال شده است.",
      round:"ربات وانمود نمی‌کند ویدئوی گرد واقعی ضبط یا ارسال کرده است.",
      location:"موقعیت واقعی فقط با اشتراک‌گذاری صریح کاربر قابل دریافت است.",
      ban:"مدیریت اعضای گروه در این ربات خصوصی‌محور فعال نیست.",
      unban:"مدیریت اعضای گروه در این ربات خصوصی‌محور فعال نیست.",
      pin:"سنجاق‌کردن پیام به شناسهٔ گروه، پیام و مجوز مدیر نیاز دارد.",
      pdf:"برای فایل PDF از مسیر پردازش فایل/ابزار PDF در نسخهٔ محلی استفاده کن."
    };
    await reply("⏳ "+(descriptions[command]||"این قابلیت در این محیط در دسترس نیست."));
    return {status:"platform_limited",command};
  }
  return null;
}
