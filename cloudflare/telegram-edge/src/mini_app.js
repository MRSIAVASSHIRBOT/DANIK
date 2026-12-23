import { createFrasoPostDraftFromBridge, decryptConversationPayload, encryptConversationPayload, getFrasoPostDraftStatus, PUBLIC_BOT_COMMANDS, OWNER_ONLY_BOT_COMMANDS } from "./native.js";
import { verifyTelegramWebAppInitData } from "./telegram_webapp_auth.js";

const OWNER_SCOPE = "owner";
const MAX_API_BODY_BYTES = 8 * 1024;
const MAX_REMINDER_AHEAD_SECONDS = 365 * 24 * 60 * 60;
const RECORD_ID_PATTERN = /^[a-f0-9]{8}$/i;
const REMINDER_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

const MINI_APP_HTML = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#f3f8f7">
<meta name="color-scheme" content="light dark">
<title>DANIK | فضای شخصی</title>
<script src="https://telegram.org/js/telegram-web-app.js?65"></script>
<style>
:root{color-scheme:light dark;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#f3f8f7;color:#173236;--bg:#f3f8f7;--surface:#fff;--surface-soft:#edf5f4;--text:#173236;--muted:#637d80;--line:rgba(20,75,77,.13);--accent:#20b8aa;--accent-strong:#087f77;--danger:#b84c58;--ok:#178575;--shadow:0 14px 36px rgba(20,65,66,.08)}
:root[data-theme="dark"]{color-scheme:dark;background:#0d191d;color:#e8f4f2;--bg:#0d191d;--surface:#15262b;--surface-soft:#1a3035;--text:#e8f4f2;--muted:#9bb2b2;--line:rgba(180,220,216,.14);--accent:#4bd4c4;--accent-strong:#8ce9dc;--danger:#ff9da7;--ok:#7be0c9;--shadow:0 16px 38px rgba(0,0,0,.24)}
*{box-sizing:border-box}
html{min-height:100%;background:var(--bg)}
body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 92% -12%,rgba(32,184,170,.13),transparent 43%),var(--bg);color:var(--text);padding:0 16px calc(28px + env(safe-area-inset-bottom))}
button,input,textarea{font:inherit}
button{cursor:pointer;touch-action:manipulation}
button:disabled{cursor:wait;opacity:.62}
.shell{max-width:760px;margin:0 auto;padding:16px 0 30px}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 2px 18px}
.brand{display:flex;align-items:center;gap:11px;min-width:0}
.mark{width:44px;height:44px;flex:none;border-radius:16px;display:grid;place-items:center;background:linear-gradient(145deg,#8de9dc,#25b9ab 68%,#087e77);border:1px solid rgba(255,255,255,.55);color:#082e2d;font-weight:900;font-size:21px;box-shadow:0 8px 24px rgba(32,184,170,.2)}
.brand strong{display:block;font-size:16px;letter-spacing:.3px}.brand small{display:block;color:var(--muted);font-size:11px;margin-top:4px}
.status{font-size:10px;color:var(--ok);border:1px solid color-mix(in srgb,var(--ok) 30%,transparent);background:color-mix(in srgb,var(--ok) 10%,var(--surface));padding:7px 10px;border-radius:999px;white-space:nowrap}
.hero{position:relative;overflow:hidden;padding:22px;border:1px solid var(--line);border-radius:25px;background:linear-gradient(125deg,color-mix(in srgb,var(--accent) 15%,var(--surface)),var(--surface) 72%);box-shadow:var(--shadow)}
:root[data-theme="dark"] .hero{background:linear-gradient(125deg,rgba(42,142,132,.23),var(--surface) 76%)}
.hero:after{content:"";position:absolute;width:170px;height:170px;border:1px solid color-mix(in srgb,var(--accent) 18%,transparent);border-radius:50%;inset-inline-end:-78px;top:-95px;box-shadow:0 0 0 20px color-mix(in srgb,var(--accent) 5%,transparent),0 0 0 42px color-mix(in srgb,var(--accent) 3%,transparent);pointer-events:none}
.eyebrow{font-size:10px;color:var(--accent-strong);font-weight:750;letter-spacing:1.2px}
h1{font-size:25px;line-height:1.5;margin:9px 0 7px;letter-spacing:-.4px}
.hero p{color:var(--muted);line-height:1.95;margin:0;font-size:13px;max-width:560px}
.notice{font-size:11px;color:var(--muted);line-height:1.9;margin:13px 2px 0}
.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin:14px 0}
.stat{position:relative;overflow:hidden;border:1px solid var(--line);background:var(--surface);border-radius:17px;padding:13px;box-shadow:0 7px 20px rgba(20,65,66,.035)}
.stat:before{content:"";position:absolute;inset:0 auto 0 0;width:3px;background:var(--accent);opacity:.75}
.stat b{display:block;font-size:22px;font-variant-numeric:tabular-nums;color:var(--text)}.stat span{font-size:10px;color:var(--muted);display:block;margin-top:5px}
nav{display:flex;gap:7px;overflow-x:auto;overscroll-behavior-inline:contain;scroll-snap-type:x proximity;margin:17px 0 12px;padding:2px 1px 7px;scrollbar-width:thin}
nav button{flex:none;scroll-snap-align:start;border:1px solid var(--line);background:var(--surface);color:var(--muted);border-radius:13px;padding:11px 14px;font-size:12px;white-space:nowrap;transition:background .16s,border-color .16s,color .16s}
nav button[aria-current="page"]{background:var(--accent);color:#072f2d;border-color:var(--accent);font-weight:750;box-shadow:0 5px 16px rgba(32,184,170,.18)}
.panel{display:none;border:1px solid var(--line);background:var(--surface);border-radius:21px;padding:17px;box-shadow:var(--shadow)}
.panel.active{display:block;animation:panel-in .18s ease-out}
@keyframes panel-in{from{opacity:.55;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
.panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
h2{font-size:17px;margin:0;letter-spacing:-.2px}.panel-head p{font-size:11px;color:var(--muted);margin:5px 0 0;line-height:1.7}
form{display:grid;gap:9px;padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--surface-soft);margin-bottom:14px}
label{font-size:11px;color:var(--muted);font-weight:650}
input,textarea{width:100%;border:1px solid var(--line);background:var(--bg);color:var(--text);border-radius:12px;padding:12px;outline:none;min-height:45px}
input:focus,textarea:focus{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 17%,transparent)}
textarea{min-height:92px;resize:vertical;line-height:1.8}
.primary{border:1px solid var(--accent);background:linear-gradient(125deg,var(--accent),color-mix(in srgb,var(--accent) 70%,#087e77));color:#062f2d;font-weight:800;border-radius:12px;padding:12px 15px;min-height:44px}
.secondary{border:1px solid var(--line);background:var(--surface-soft);color:var(--text);border-radius:11px;padding:9px 12px;font-size:11px;min-height:36px}
.danger{border-color:color-mix(in srgb,var(--danger) 38%,transparent);color:var(--danger);background:color-mix(in srgb,var(--danger) 9%,var(--surface))}
.items{display:grid;gap:9px}
.command-toolbar{display:grid;gap:9px;margin-bottom:12px}.command-list{display:grid;gap:9px}.command-card{border:1px solid var(--line);background:var(--surface-soft);border-radius:15px;padding:13px}.command-top{display:flex;align-items:center;justify-content:space-between;gap:10px}.command-name{direction:ltr;unicode-bidi:isolate;color:var(--accent-strong);font-size:13px;font-weight:800}.command-scope{font-size:10px;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:4px 8px;white-space:nowrap}.command-description{font-size:12px;line-height:1.8;color:var(--muted);margin-top:8px}.command-actions{display:flex;justify-content:flex-start;margin-top:9px}
.item{border:1px solid var(--line);background:var(--surface-soft);border-radius:15px;padding:13px;min-width:0}
.item-main{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.85;font-size:13px}
.item-meta{display:flex;align-items:center;justify-content:space-between;gap:10px;color:var(--muted);font-size:10px;margin-top:9px;flex-wrap:wrap}
.item-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
.empty{padding:19px;text-align:center;border:1px dashed color-mix(in srgb,var(--accent) 35%,var(--line));color:var(--muted);border-radius:15px;font-size:12px;line-height:1.9;background:color-mix(in srgb,var(--accent) 4%,var(--surface))}
.toast{position:fixed;left:16px;right:16px;bottom:calc(18px + env(safe-area-inset-bottom));max-width:720px;margin:auto;background:var(--surface);border:1px solid var(--accent);color:var(--text);border-radius:13px;padding:12px 14px;box-shadow:0 10px 35px rgba(0,0,0,.2);font-size:12px;display:none;z-index:5}
footer{text-align:center;color:var(--muted);font-size:10px;line-height:1.9;padding:18px 8px}
[hidden]{display:none!important}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
@media(min-width:620px){body{padding-left:22px;padding-right:22px}.shell{padding-top:22px}.hero{padding:28px}.panel{padding:22px}h1{font-size:29px}nav{flex-wrap:wrap;overflow:visible}.stat{padding:15px}}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
</style>
</head>
<body>
<main class="shell">
<header>
  <div class="brand"><div class="mark" aria-hidden="true">D</div><div><strong>DANIK</strong><small>فضای کار و زندگی دیجیتال</small></div></div>
  <span class="status" id="connection">در حال اتصال</span>
</header>
<section class="hero">
  <div class="eyebrow">DANIK · PERSONAL SPACE</div>
  <h1>کارهای مهمت، یک‌جا</h1>
  <p>کارها، یادداشت‌ها و یادآورها را از یک فضای ساده مدیریت کن؛ برای گفت‌وگو با دستیار، همین چت تلگرام در دسترس است.</p>
</section>
<div class="stats" aria-label="خلاصه فضای شخصی">
  <div class="stat"><b id="task-count">—</b><span>کار باز</span></div>
  <div class="stat"><b id="memory-count">—</b><span>یادداشت</span></div>
  <div class="stat"><b id="reminder-count">—</b><span>یادآور فعال</span></div>
</div>
<nav aria-label="بخش‌های برنامه">
  <button type="button" data-tab="overview" aria-current="page">نمای کلی</button>
  <button type="button" data-tab="tasks">کارها</button>
  <button type="button" data-tab="memories">یادداشت‌ها</button>
  <button type="button" data-tab="reminders">یادآورها</button>
  <button type="button" data-tab="commands">فرمان‌ها</button>
  <button type="button" data-tab="fraso">فراسو</button>
</nav>
<section class="panel active" id="panel-overview">
  <div class="panel-head"><div><h2>خلاصه فضای شخصی</h2><p>اطلاعات فقط برای حساب مالک ربات نمایش داده می‌شود.</p></div></div>
  <div class="item" id="bridge-health"><div class="item-main">وضعیت اتصال ابزارهای محلی در حال بررسی است…</div><div class="item-meta"><span>آخرین وضعیت ارتباط در همین‌جا نمایش داده می‌شود.</span></div></div>
  <div class="items" id="recent-items"><div class="empty">برای دریافت اطلاعات، برنامه را از دکمهٔ Open App در تلگرام باز کن.</div></div>
  <p class="notice">این فضا فقط برای حساب مالک در دسترس است. متن کارها، یادداشت‌ها و یادآورها پیش از ذخیره‌سازی رمزگذاری می‌شوند.</p>
</section>
<section class="panel" id="panel-tasks">
  <div class="panel-head"><div><h2>کارهای شخصی</h2><p>کار جدید ثبت کن و پس از انجام، آن را تکمیل کن.</p></div></div>
  <form id="task-form">
    <label for="task-title">عنوان کار</label>
    <input id="task-title" name="title" maxlength="200" required placeholder="مثلاً مرور مبانی پایتون">
    <button class="primary" type="submit">ثبت کار</button>
  </form>
  <div class="items" id="task-list"><div class="empty">هنوز کاری ثبت نشده است.</div></div>
</section>
<section class="panel" id="panel-memories">
  <div class="panel-head"><div><h2>یادداشت‌های شخصی</h2><p>متن یادداشت پیش از ذخیره‌سازی رمزگذاری می‌شود.</p></div></div>
  <form id="memory-form">
    <label for="memory-content">یادداشت</label>
    <textarea id="memory-content" name="content" maxlength="1500" required placeholder="یک نکته یا یادداشت مهم…"></textarea>
    <button class="primary" type="submit">ذخیره یادداشت</button>
  </form>
  <div class="items" id="memory-list"><div class="empty">هنوز یادداشتی ذخیره نشده است.</div></div>
</section>
<section class="panel" id="panel-reminders">
  <div class="panel-head"><div><h2>یادآورها</h2><p>زمان را بر اساس منطقه زمانی دستگاه انتخاب کن.</p></div></div>
  <form id="reminder-form">
    <label for="reminder-content">متن یادآور</label>
    <input id="reminder-content" name="content" maxlength="500" required placeholder="مثلاً مرور درس شبکه">
    <label for="reminder-date">زمان یادآوری</label>
    <input id="reminder-date" name="due_at" type="datetime-local" required>
    <button class="primary" type="submit">ساخت یادآور</button>
  </form>
  <div class="items" id="reminder-list"><div class="empty">یادآور فعالی وجود ندارد.</div></div>
</section>
<section class="panel" id="panel-fraso">
  <div class="panel-head"><div><h2>استودیوی انتشار فراسو</h2><p>پیش‌نویس را بساز؛ تأیید نهایی در گفت‌وگوی خصوصی تلگرام انجام می‌شود.</p></div></div>
  <form id="fraso-form">
    <label for="fraso-text">متن پست کانال</label>
    <textarea id="fraso-text" name="text" maxlength="3800" required placeholder="متن پست فراسو را اینجا بنویس…"></textarea>
    <div class="item-meta"><span id="fraso-character-count">۰ / ۳۸۰۰</span><span>فقط متن در این نسخه</span></div>
    <button class="primary" id="fraso-submit" type="submit">ساخت پیش‌نویس و ارسال برای تأیید</button>
  </form>
  <article class="item" id="fraso-status" aria-live="polite"><div class="item-main">هنوز پیش‌نویسی ساخته نشده است.</div><div class="item-meta"><span>انتشار مستقیم از این صفحه غیرفعال است.</span></div></article>
  <div class="item-actions"><button class="secondary" id="refresh-fraso-status" type="button" disabled>به‌روزرسانی وضعیت</button></div>
  <p class="notice">پس از ساخت پیش‌نویس، ربات یک پیام خصوصی شامل پیش‌نمایش و دکمه‌های «تأیید و انتشار» و «لغو» می‌فرستد. تا وقتی تأیید نکنی، چیزی در کانال منتشر نمی‌شود.</p>
</section>
<section class="panel" id="panel-commands">
  <div class="panel-head"><div><h2>فرمان‌های ربات</h2><p>فهرست به‌روز فرمان‌های عمومی و مالک؛ اجرای فرمان در گفت‌وگوی تلگرام انجام می‌شود.</p></div></div>
  <div class="command-toolbar">
    <input id="command-search" type="search" maxlength="80" placeholder="جست‌وجوی نام یا توضیح فرمان…" aria-label="جست‌وجوی فرمان‌ها">
    <div class="item-meta"><span id="commands-count">در حال دریافت فهرست…</span><button class="secondary" id="close-mini-app" type="button">بازگشت به گفت‌وگو</button></div>
  </div>
  <div class="command-list" id="command-list"><div class="empty">برای دریافت فهرست فرمان‌ها، برنامه را از داخل تلگرام باز کن.</div></div>
  <p class="notice">فرمان‌های مالک فقط پس از اعتبارسنجی نشست رسمی تلگرام به این صفحه تحویل داده می‌شوند. برای اجرا، فرمان را کپی کن و در گفت‌وگوی ربات بفرست.</p>
</section>
<footer>داده‌های خصوصی با نشست تأییدشده تلگرام و دسترسی مالک کنترل می‌شوند. از اشتراک‌گذاری این صفحه یا حساب تلگرام خودداری کن.</footer>
</main>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script>
(function(){
"use strict";
var tg=window.Telegram&&window.Telegram.WebApp;
var initData=tg&&typeof tg.initData==="string"?tg.initData:"";
var state={tasks:[],memories:[],reminders:[],commands:[],commandsLoaded:false,bridgeHealth:null,frasoDraftId:null};
var panels=["overview","tasks","memories","reminders","commands","fraso"];
var toastTimer=null;
var connection=document.getElementById("connection");
function syncTheme(){var scheme=tg&&tg.colorScheme==="dark"?"dark":"light";document.documentElement.dataset.theme=scheme;var meta=document.querySelector("meta[name=theme-color]");if(meta)meta.setAttribute("content",scheme==="dark"?"#0d191d":"#f3f8f7")}
if(tg&&typeof tg.onEvent==="function")tg.onEvent("themeChanged",syncTheme);syncTheme();
function showToast(message){var node=document.getElementById("toast");node.textContent=message;node.style.display="block";if(toastTimer)clearTimeout(toastTimer);toastTimer=setTimeout(function(){node.style.display="none"},3200)}
function showPanel(name){panels.forEach(function(key){document.getElementById("panel-"+key).classList.toggle("active",key===name)});document.querySelectorAll("nav button[data-tab]").forEach(function(button){if(button.dataset.tab===name)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current")});if(tg&&tg.BackButton&&typeof tg.BackButton.hide==="function")tg.BackButton.hide()}
function element(tag,className,text){var node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node}
function makeEmpty(text){return element("div","empty",text)}
function localDate(seconds){if(!Number.isFinite(Number(seconds)))return "زمان نامشخص";return new Date(Number(seconds)*1000).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short"})}
function api(path,method,payload){var headers={"X-Telegram-Init-Data":initData};if(payload!==undefined)headers["content-type"]="application/json";return fetch(path,{method:method||"GET",headers:headers,body:payload===undefined?undefined:JSON.stringify(payload),cache:"no-store"}).then(async function(response){var data=await response.json().catch(function(){return {}});if(!response.ok)throw new Error(data.error||"request_failed");return data})}
function renderTasks(){var root=document.getElementById("task-list");root.replaceChildren();if(!state.tasks.length){root.appendChild(makeEmpty("هنوز کاری ثبت نشده است."));return}state.tasks.forEach(function(item){var card=element("article","item");card.appendChild(element("div","item-main",item.title));var meta=element("div","item-meta");meta.appendChild(element("span","","ثبت‌شده: "+localDate(item.created_at)));meta.appendChild(element("span","","باز"));card.appendChild(meta);var actions=element("div","item-actions");var done=element("button","secondary","انجام شد");done.type="button";done.dataset.action="complete-task";done.dataset.id=item.id;actions.appendChild(done);card.appendChild(actions);root.appendChild(card)})}
function renderMemories(){var root=document.getElementById("memory-list");root.replaceChildren();if(!state.memories.length){root.appendChild(makeEmpty("هنوز یادداشتی ذخیره نشده است."));return}state.memories.forEach(function(item){var card=element("article","item");card.appendChild(element("div","item-main",item.content));var meta=element("div","item-meta");meta.appendChild(element("span","","ثبت‌شده: "+localDate(item.created_at)));meta.appendChild(element("span","","رمزگذاری‌شده"));card.appendChild(meta);var actions=element("div","item-actions");var remove=element("button","secondary danger","حذف یادداشت");remove.type="button";remove.dataset.action="delete-memory";remove.dataset.id=item.id;actions.appendChild(remove);card.appendChild(actions);root.appendChild(card)})}
function renderReminders(){var root=document.getElementById("reminder-list");root.replaceChildren();if(!state.reminders.length){root.appendChild(makeEmpty("یادآور فعالی وجود ندارد."));return}state.reminders.forEach(function(item){var card=element("article","item");card.appendChild(element("div","item-main",item.content));var meta=element("div","item-meta");meta.appendChild(element("span","","زمان: "+localDate(item.due_at)));meta.appendChild(element("span","","فعال"));card.appendChild(meta);var actions=element("div","item-actions");var cancel=element("button","secondary danger","لغو یادآور");cancel.type="button";cancel.dataset.action="cancel-reminder";cancel.dataset.id=item.id;actions.appendChild(cancel);card.appendChild(actions);root.appendChild(card)})}
function renderOverview(){var root=document.getElementById("recent-items");root.replaceChildren();var latest=[];state.tasks.slice(0,3).forEach(function(item){latest.push({kind:"کار",text:item.title,at:item.created_at})});state.memories.slice(0,2).forEach(function(item){latest.push({kind:"یادداشت",text:item.content,at:item.created_at})});state.reminders.slice(0,2).forEach(function(item){latest.push({kind:"یادآور",text:item.content,at:item.due_at})});latest.sort(function(a,b){return b.at-a.at});if(!latest.length){root.appendChild(makeEmpty("هنوز داده‌ای ثبت نشده است. از بخش‌های کارها، یادداشت‌ها یا یادآورها شروع کن."));return}latest.slice(0,6).forEach(function(item){var card=element("article","item");card.appendChild(element("div","item-main",item.text));var meta=element("div","item-meta");meta.appendChild(element("span","",item.kind));meta.appendChild(element("span","",localDate(item.at)));card.appendChild(meta);root.appendChild(card)})}
function renderBridgeHealth(){var root=document.getElementById("bridge-health");if(!root)return;root.replaceChildren();var health=state.bridgeHealth;if(!health){root.appendChild(element("div","item-main","وضعیت اتصال ابزارهای محلی دریافت نشد."));return}var online=health.online===true;root.appendChild(element("div","item-main",online?"اتصال ابزارهای محلی فعال است":"اتصال ابزارهای محلی در دسترس نیست"));var detail=health.last_seen_at?"آخرین ارتباط موفق: "+localDate(health.last_seen_at):"هنوز ارتباط موفقی ثبت نشده است.";root.appendChild(element("div","item-meta",detail))}
async function refreshBridgeHealth(){var data=await api("/mini-app/api/connection","GET");state.bridgeHealth=data.local_bridge||null;renderBridgeHealth()}
function renderCommands(){var root=document.getElementById("command-list");var query=document.getElementById("command-search").value.trim().toLocaleLowerCase();root.replaceChildren();var filtered=state.commands.filter(function(item){return ("/"+item.command+" "+item.description).toLocaleLowerCase().includes(query)});document.getElementById("commands-count").textContent=filtered.length+" از "+state.commands.length+" فرمان";if(!filtered.length){root.appendChild(makeEmpty(query?"فرمانی با این جست‌وجو پیدا نشد.":"فهرست فرمانی در دسترس نیست."));return}filtered.forEach(function(item){var card=element("article","command-card");var top=element("div","command-top");top.appendChild(element("code","command-name","/"+item.command));top.appendChild(element("span","command-scope",item.scope==="public"?"عمومی":"مالک"));card.appendChild(top);card.appendChild(element("div","command-description",item.description));var actions=element("div","command-actions");var copy=element("button","secondary","کپی فرمان");copy.type="button";copy.dataset.action="copy-command";copy.dataset.command=item.command;actions.appendChild(copy);card.appendChild(actions);root.appendChild(card)})}
async function refreshCommands(){var data=await api("/mini-app/api/commands","GET");state.commands=(data.publicCommands||[]).map(function(item){return Object.assign({scope:"public"},item)}).concat((data.ownerCommands||[]).map(function(item){return Object.assign({scope:"owner"},item)}));state.commandsLoaded=true;renderCommands()}
function render(){document.getElementById("task-count").textContent=String(state.tasks.length);document.getElementById("memory-count").textContent=String(state.memories.length);document.getElementById("reminder-count").textContent=String(state.reminders.length);renderTasks();renderMemories();renderReminders();renderOverview()}
async function refresh(){var data=await api("/mini-app/api/dashboard","GET");state.tasks=data.tasks||[];state.memories=data.memories||[];state.reminders=data.reminders||[];render();connection.textContent="متصل به DANIK";connection.style.color="var(--ok)";refreshBridgeHealth().catch(function(){state.bridgeHealth=null;renderBridgeHealth()})}
function setDateMinimum(){var value=new Date(Date.now()+60000);value.setMinutes(value.getMinutes()-value.getTimezoneOffset());document.getElementById("reminder-date").min=value.toISOString().slice(0,16)}
document.querySelector("nav").addEventListener("click",function(event){var button=event.target.closest("button[data-tab]");if(!button)return;showPanel(button.dataset.tab);if(button.dataset.tab==="commands"&&!state.commandsLoaded)refreshCommands().catch(function(){document.getElementById("commands-count").textContent="دریافت فهرست ناموفق بود";showToast("فهرست فرمان‌ها دریافت نشد. اتصال را بررسی کن.")})});
document.getElementById("command-search").addEventListener("input",renderCommands);
document.getElementById("fraso-text").addEventListener("input",function(){document.getElementById("fraso-character-count").textContent=String(this.value.length)+" / ۳۸۰۰"});
async function refreshFrasoStatus(){if(!state.frasoDraftId)return;var data=await api("/mini-app/api/fraso/drafts/"+encodeURIComponent(state.frasoDraftId),"GET");var root=document.getElementById("fraso-status");root.replaceChildren();var labels={pending:"پیش‌نویس در انتظار تأیید تلگرامی است.",sending:"در حال ارسال…",sent:"پست با موفقیت در کانال منتشر شده است.",cancelled:"پیش‌نویس لغو شده است.",delivery_unknown:"نتیجه ارسال قطعی نیست؛ کانال را بررسی کن و دوباره ارسال نکن.",unknown:"وضعیت پیش‌نویس مشخص نیست."};root.appendChild(element("div","item-main",labels[data.status]||labels.unknown));var details=[];if(data.telegramMessageId)details.push("شناسه پیام: "+data.telegramMessageId);if(data.expiresAt&&data.status==="pending")details.push("اعتبار تا: "+localDate(data.expiresAt));if(data.publishedAt)details.push("زمان انتشار: "+localDate(data.publishedAt));root.appendChild(element("div","item-meta",details.join(" · ")||"شناسه پیش‌نویس: "+state.frasoDraftId));}
document.getElementById("refresh-fraso-status").addEventListener("click",function(){refreshFrasoStatus().then(function(){showToast("وضعیت به‌روزرسانی شد.")}).catch(function(){showToast("دریافت وضعیت پیش‌نویس ناموفق بود.")})});
document.getElementById("fraso-form").addEventListener("submit",async function(event){event.preventDefault();var input=document.getElementById("fraso-text");var postText=input.value.trim();var button=document.getElementById("fraso-submit");if(!postText)return;button.disabled=true;try{var data=await api("/mini-app/api/fraso/drafts","POST",{text:postText});state.frasoDraftId=data.post_id;document.getElementById("refresh-fraso-status").disabled=false;await refreshFrasoStatus();showToast("پیش‌نویس ساخته شد؛ پیام تأیید را در تلگرام بررسی کن.");if(tg&&tg.HapticFeedback)tg.HapticFeedback.notificationOccurred("success")}catch(error){showToast(error&&error.message==="channel_permission_missing"?"ربات مجوز انتشار در کانال ندارد.":"ساخت پیش‌نویس انجام نشد؛ اتصال و دسترسی کانال را بررسی کن.")}finally{button.disabled=false}});
document.getElementById("close-mini-app").addEventListener("click",function(){if(tg&&typeof tg.close==="function")tg.close()});
document.addEventListener("click",async function(event){var button=event.target.closest(\'button[data-action="copy-command"]\');if(!button)return;var value="/"+button.dataset.command;if(!/^\\/[a-z0-9_]{1,32}$/.test(value))return;try{if(navigator.clipboard&&typeof navigator.clipboard.writeText==="function"){await navigator.clipboard.writeText(value)}else{var field=document.createElement("textarea");field.value=value;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";document.body.appendChild(field);field.select();var copied=document.execCommand("copy");field.remove();if(!copied)throw new Error("clipboard_unavailable")}showToast("فرمان "+value+" کپی شد؛ آن را در گفت‌وگوی ربات ارسال کن.");if(tg&&tg.HapticFeedback)tg.HapticFeedback.notificationOccurred("success")}catch(_){showToast("کپی خودکار در این مرورگر پشتیبانی نشد.")}});
document.getElementById("task-form").addEventListener("submit",async function(event){event.preventDefault();var input=document.getElementById("task-title");var title=input.value.trim();if(!title)return;try{await api("/mini-app/api/tasks","POST",{title:title});input.value="";await refresh();showToast("کار ثبت شد.")}catch(_){showToast("ثبت کار انجام نشد. اتصال را بررسی کن.")}});
document.getElementById("memory-form").addEventListener("submit",async function(event){event.preventDefault();var input=document.getElementById("memory-content");var content=input.value.trim();if(!content)return;try{await api("/mini-app/api/memories","POST",{content:content});input.value="";await refresh();showToast("یادداشت به‌صورت رمزگذاری‌شده ذخیره شد.")}catch(_){showToast("ذخیره یادداشت انجام نشد.")}});
document.getElementById("reminder-form").addEventListener("submit",async function(event){event.preventDefault();var content=document.getElementById("reminder-content").value.trim();var value=document.getElementById("reminder-date").value;if(!content||!value)return;try{await api("/mini-app/api/reminders","POST",{content:content,due_at:new Date(value).toISOString()});document.getElementById("reminder-content").value="";document.getElementById("reminder-date").value="";setDateMinimum();await refresh();showToast("یادآور ساخته شد.")}catch(_){showToast("زمان یادآور باید بین یک دقیقه تا یک سال آینده باشد.")}});
document.addEventListener("click",async function(event){var button=event.target.closest("button[data-action]");if(!button)return;var action=button.dataset.action;var id=button.dataset.id;if(!id)return;button.disabled=true;try{if(action==="complete-task")await api("/mini-app/api/tasks/"+id,"PATCH",{status:"done"});else if(action==="delete-memory")await api("/mini-app/api/memories/"+id,"DELETE");else if(action==="cancel-reminder")await api("/mini-app/api/reminders/"+id,"PATCH",{status:"cancelled"});else return;await refresh();showToast(action==="complete-task"?"کار تکمیل شد.":action==="delete-memory"?"یادداشت حذف شد.":"یادآور لغو شد.")}catch(_){button.disabled=false;showToast("عملیات انجام نشد. دوباره تلاش کن.")}});
setDateMinimum();
if(!tg||!initData){connection.textContent="نشست تلگرام لازم است";showToast("این برنامه را از دکمه Open App داخل تلگرام باز کن.");return}
tg.ready();if(typeof tg.expand==="function")tg.expand();
refresh().catch(function(){connection.textContent="خطا در اتصال";connection.style.color="var(--danger)";showToast("احراز هویت یا دریافت اطلاعات انجام نشد. برنامه را از تلگرام دوباره باز کن.")});
})();
</script>
</body>
</html>`;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  });
}

export function buildMiniAppPage() {
  return new Response(MINI_APP_HTML, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": "default-src 'none'; script-src https://telegram.org 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors https://web.telegram.org https://*.telegram.org",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "permissions-policy": "camera=(), microphone=(), geolocation=()",
    },
  });
}

async function readJsonBody(request) {
  if (!request.body) return { ok: false, status: 400 };
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_API_BODY_BYTES) return { ok: false, status: 413 };
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > MAX_API_BODY_BYTES) {
        await reader.cancel();
        return { ok: false, status: 413 };
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  let raw = "";
  try {
    raw = new TextDecoder("utf-8", { fatal: true }).decode(
      chunks.reduce((all, chunk) => {
        const merged = new Uint8Array(all.length + chunk.length);
        merged.set(all);
        merged.set(chunk, all.length);
        return merged;
      }, new Uint8Array()),
    );
  } catch {
    return { ok: false, status: 400 };
  }
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, status: 400 };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, status: 400 };
  return { ok: true, value };
}

function validRecordId(value) {
  return typeof value === "string" && RECORD_ID_PATTERN.test(value);
}

function requireNativeDatabase(env) {
  if (!env?.NATIVE_DB || typeof env.NATIVE_DB.prepare !== "function") {
    throw new Error("native_database_unavailable");
  }
  if (typeof env.QUEUE_ENCRYPTION_KEY !== "string") {
    throw new Error("native_encryption_unavailable");
  }
}

async function dashboardData(env) {
  const [taskRows, memoryRows, reminderRows] = await Promise.all([
    env.NATIVE_DB.prepare(
      "SELECT task_id, title_ciphertext, created_at FROM native_tasks WHERE owner_scope = ? AND status = 'open' ORDER BY created_at DESC LIMIT 20",
    ).bind(OWNER_SCOPE).all(),
    env.NATIVE_DB.prepare(
      "SELECT memory_id, content_ciphertext, created_at FROM native_memory_items WHERE owner_scope = ? ORDER BY created_at DESC LIMIT 20",
    ).bind(OWNER_SCOPE).all(),
    env.NATIVE_DB.prepare(
      "SELECT reminder_id, payload_ciphertext, due_at, created_at FROM native_reminders WHERE owner_scope = ? AND status = 'pending' ORDER BY due_at ASC LIMIT 20",
    ).bind(OWNER_SCOPE).all(),
  ]);

  const tasks = await Promise.all((taskRows?.results || []).map(async row => ({
    id: row.task_id,
    title: await decryptConversationPayload(row.title_ciphertext, env.QUEUE_ENCRYPTION_KEY),
    created_at: Number(row.created_at),
  })));
  const memories = await Promise.all((memoryRows?.results || []).map(async row => ({
    id: row.memory_id,
    content: await decryptConversationPayload(row.content_ciphertext, env.QUEUE_ENCRYPTION_KEY),
    created_at: Number(row.created_at),
  })));
  const reminders = await Promise.all((reminderRows?.results || []).map(async row => ({
    id: row.reminder_id,
    content: await decryptConversationPayload(row.payload_ciphertext, env.QUEUE_ENCRYPTION_KEY),
    due_at: Number(row.due_at),
    created_at: Number(row.created_at),
  })));

  return { tasks, memories, reminders };
}

export async function handleMiniAppApi(request, env, url = new URL(request.url)) {
  if (request.method === "OPTIONS") {
    return json({ error: "method_not_allowed" }, 405);
  }
  const session = await verifyTelegramWebAppInitData(
    request.headers.get("X-Telegram-Init-Data") || "",
    env,
  );
  if (!session) return json({ error: "unauthorized" }, 401);

  try {
    const path = url.pathname;
    if (path === "/mini-app/api/commands") {
      if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
      return json({ ok: true, publicCommands: PUBLIC_BOT_COMMANDS, ownerCommands: OWNER_ONLY_BOT_COMMANDS });
    }
    if (path === "/mini-app/api/connection") {
      if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
      if (!env?.DB || typeof env.DB.prepare !== "function") return json({ error: "bridge_status_unavailable" }, 503);
      const [row, hubRow] = await Promise.all([
        env.DB.prepare("SELECT last_seen_at FROM bridge_runtime_status WHERE id = 1").first(),
        env.DB.prepare("SELECT status, scopes_json, checked_at FROM bridge_hub_status WHERE id = 1").first(),
      ]);
      const lastSeen = Number.isSafeInteger(Number(row?.last_seen_at)) ? Number(row.last_seen_at) : null;
      const age = lastSeen === null ? null : Math.max(0, Math.floor(Date.now() / 1000) - lastSeen);
      const checkedAt = Number.isSafeInteger(Number(hubRow?.checked_at)) ? Number(hubRow.checked_at) : null;
      const hubAge = checkedAt === null ? null : Math.max(0, Math.floor(Date.now() / 1000) - checkedAt);
      let scopes = [];
      try {
        const parsedScopes = JSON.parse(hubRow?.scopes_json || "[]");
        if (Array.isArray(parsedScopes) && parsedScopes.length <= 16 && parsedScopes.every(scope => typeof scope === "string" && /^[a-z]+:[a-z]+$/.test(scope))) {
          scopes = [...new Set(parsedScopes)].sort();
        }
      } catch { /* malformed status metadata is displayed without scopes */ }
      let hubStatus = typeof hubRow?.status === "string" ? hubRow.status : "unknown";
      if (!["authenticated", "not_paired", "disabled", "unavailable", "scope_missing"].includes(hubStatus)) hubStatus = "unknown";
      if (hubAge !== null && hubAge > 90 && hubStatus !== "disabled") hubStatus = "stale";
      return json({
        ok: true,
        local_bridge: {
          online: age !== null && age <= 45,
          last_seen_at: lastSeen,
          age_seconds: age,
        },
        hub_pairing: {
          status: hubStatus,
          scopes: hubStatus === "authenticated" || hubStatus === "stale" ? scopes : [],
          checked_at: checkedAt,
          age_seconds: hubAge,
        },
      });
    }
    requireNativeDatabase(env);
    if (path === "/mini-app/api/dashboard") {
      if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
      return json({ ok: true, ...await dashboardData(env) });
    }

    if (path === "/mini-app/api/fraso/drafts") {
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return json({ error: "invalid_payload" }, parsed.status);
      if (Object.keys(parsed.value).sort().join(",") !== "text") return json({ error: "invalid_payload" }, 400);
      const postText = typeof parsed.value.text === "string" ? parsed.value.text : "";
      if (!postText.trim() || postText.length > 3800) return json({ error: "invalid_post_text", max_characters: 3800 }, 400);
      const result = await createFrasoPostDraftFromBridge(env, postText);
      if (result.status === "post_draft_created") return json({ ok: true, status: result.status, post_id: result.postId, confirmation: "telegram_owner" }, 201);
      const statusCode = result.status === "invalid_post" ? 400
        : ["channel_permission_missing", "invalid_channel"].includes(result.status) ? 409
        : ["not_configured", "owner_not_configured", "unavailable"].includes(result.status) ? 503
        : 502;
      return json({ error: result.status }, statusCode);
    }
    const frasoDraftMatch = path.match(/^\/mini-app\/api\/fraso\/drafts\/([0-9a-f-]{36})$/i);
    if (frasoDraftMatch) {
      if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
      const result = await getFrasoPostDraftStatus(env, frasoDraftMatch[1]);
      if (result.status === "not_found") return json({ error: "not_found" }, 404);
      if (result.status === "unavailable") return json({ error: "storage_unavailable" }, 503);
      if (result.status === "invalid_post_id") return json({ error: "invalid_post_id" }, 400);
      return json({ ok: true, ...result });
    }
    if (path === "/mini-app/api/tasks") {
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return json({ error: "invalid_payload" }, parsed.status);
      if (Object.keys(parsed.value).sort().join(",") !== "title") return json({ error: "invalid_payload" }, 400);
      const title = typeof parsed.value.title === "string" ? parsed.value.title.trim() : "";
      if (!title || title.length > 200) return json({ error: "invalid_title" }, 400);
      const id = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
      const now = Math.floor(Date.now() / 1000);
      const ciphertext = await encryptConversationPayload(title, env.QUEUE_ENCRYPTION_KEY);
      await env.NATIVE_DB.prepare(
        "INSERT INTO native_tasks (task_id, owner_scope, title_ciphertext, status, created_at, updated_at) VALUES (?, ?, ?, 'open', ?, ?)",
      ).bind(id, OWNER_SCOPE, ciphertext, now, now).run();
      return json({ ok: true, id }, 201);
    }

    const taskMatch = path.match(/^\/mini-app\/api\/tasks\/([a-f0-9]{8})$/i);
    if (taskMatch) {
      if (request.method !== "PATCH") return json({ error: "method_not_allowed" }, 405);
      const parsed = await readJsonBody(request);
      if (!parsed.ok || Object.keys(parsed.value || {}).sort().join(",") !== "status" || parsed.value.status !== "done") {
        return json({ error: "invalid_payload" }, parsed.ok ? 400 : parsed.status);
      }
      const result = await env.NATIVE_DB.prepare(
        "UPDATE native_tasks SET status = 'done', updated_at = ? WHERE task_id = ? AND owner_scope = ? AND status = 'open'",
      ).bind(Math.floor(Date.now() / 1000), taskMatch[1], OWNER_SCOPE).run();
      if (!Number(result?.meta?.changes || 0)) return json({ error: "not_found" }, 404);
      return json({ ok: true });
    }

    if (path === "/mini-app/api/memories") {
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return json({ error: "invalid_payload" }, parsed.status);
      if (Object.keys(parsed.value).sort().join(",") !== "content") return json({ error: "invalid_payload" }, 400);
      const content = typeof parsed.value.content === "string" ? parsed.value.content.trim() : "";
      if (!content || content.length > 1500) return json({ error: "invalid_content" }, 400);
      const id = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
      const now = Math.floor(Date.now() / 1000);
      const ciphertext = await encryptConversationPayload(content, env.QUEUE_ENCRYPTION_KEY);
      await env.NATIVE_DB.prepare(
        "INSERT INTO native_memory_items (memory_id, owner_scope, content_ciphertext, created_at) VALUES (?, ?, ?, ?)",
      ).bind(id, OWNER_SCOPE, ciphertext, now).run();
      return json({ ok: true, id }, 201);
    }

    const memoryMatch = path.match(/^\/mini-app\/api\/memories\/([a-f0-9]{8})$/i);
    if (memoryMatch) {
      if (request.method !== "DELETE") return json({ error: "method_not_allowed" }, 405);
      const result = await env.NATIVE_DB.prepare(
        "DELETE FROM native_memory_items WHERE memory_id = ? AND owner_scope = ?",
      ).bind(memoryMatch[1], OWNER_SCOPE).run();
      if (!Number(result?.meta?.changes || 0)) return json({ error: "not_found" }, 404);
      return json({ ok: true });
    }

    if (path === "/mini-app/api/reminders") {
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return json({ error: "invalid_payload" }, parsed.status);
      if (Object.keys(parsed.value).sort().join(",") !== "content,due_at") return json({ error: "invalid_payload" }, 400);
      const content = typeof parsed.value.content === "string" ? parsed.value.content.trim() : "";
      const timestamp = parsed.value.due_at;
      if (!content || content.length > 500 || typeof timestamp !== "string" || !REMINDER_TIMESTAMP_PATTERN.test(timestamp)) {
        return json({ error: "invalid_reminder" }, 400);
      }
      const dueMs = Date.parse(timestamp);
      const nowMs = Date.now();
      if (
        !Number.isFinite(dueMs) ||
        dueMs < nowMs + 60_000 ||
        dueMs > nowMs + MAX_REMINDER_AHEAD_SECONDS * 1000
      ) return json({ error: "invalid_reminder_time" }, 400);
      const id = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
      const now = Math.floor(nowMs / 1000);
      const ciphertext = await encryptConversationPayload(content, env.QUEUE_ENCRYPTION_KEY);
      await env.NATIVE_DB.prepare(
        "INSERT INTO native_reminders (reminder_id, owner_scope, payload_ciphertext, due_at, status, lease_until, created_at, updated_at) VALUES (?, ?, ?, ?, 'pending', 0, ?, ?)",
      ).bind(id, OWNER_SCOPE, ciphertext, Math.floor(dueMs / 1000), now, now).run();
      return json({ ok: true, id }, 201);
    }

    const reminderMatch = path.match(/^\/mini-app\/api\/reminders\/([a-f0-9]{8})$/i);
    if (reminderMatch) {
      if (request.method !== "PATCH") return json({ error: "method_not_allowed" }, 405);
      const parsed = await readJsonBody(request);
      if (!parsed.ok || Object.keys(parsed.value || {}).sort().join(",") !== "status" || parsed.value.status !== "cancelled") {
        return json({ error: "invalid_payload" }, parsed.ok ? 400 : parsed.status);
      }
      const result = await env.NATIVE_DB.prepare(
        "UPDATE native_reminders SET status = 'cancelled', updated_at = ? WHERE reminder_id = ? AND owner_scope = ? AND status = 'pending'",
      ).bind(Math.floor(Date.now() / 1000), reminderMatch[1], OWNER_SCOPE).run();
      if (!Number(result?.meta?.changes || 0)) return json({ error: "not_found" }, 404);
      return json({ ok: true });
    }

    return json({ error: "not_found" }, 404);
  } catch {
    return json({ error: "mini_app_operation_failed" }, 500);
  }
}

export const __test = Object.freeze({ readJsonBody, dashboardData, validRecordId });
