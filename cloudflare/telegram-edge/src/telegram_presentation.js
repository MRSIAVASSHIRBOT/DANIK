export function escapeTelegramRichHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0;
}

export function buildDashboardWidgetHtml(isOwner = false) {
  const ownerActions = isOwner ? [
    '<button class="tile" data-action="work"><span class="ico">✓</span><span class="tile-copy"><b>فضای کار</b><small>وظایف، یادداشت‌ها و یادآورها</small></span><span class="arrow">←</span></button>',
    '<button class="tile" data-action="owner"><span class="ico">⚙️</span><span class="tile-copy"><b>تنظیمات دستیار</b><small>مدل، نشست و سبک پاسخ</small></span><span class="arrow">←</span></button>',
    '<button class="tile" data-action="business"><span class="ico">▦</span><span class="tile-copy"><b>دستیار Business</b><small>مدیریت پاسخ‌گویی و اتصال</small></span><span class="arrow">←</span></button>',
  ] : [];
  return [
    '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>',
    ':root{color-scheme:light dark;--bg:var(--tg-theme-bg-color,#f6f5fb);--surface:var(--tg-theme-secondary-bg-color,#fff);--text:var(--tg-theme-text-color,#292642);--muted:var(--tg-theme-hint-color,#6e6a83);--line:rgba(120,105,171,.18);--a:#8978e8;--b:#c8beff;--strong:var(--tg-theme-link-color,#5f4fc2);--soft:rgba(137,120,232,.10)}',
    '*{box-sizing:border-box}body{margin:0;padding:12px;background:radial-gradient(ellipse at 4% 0%,rgba(137,120,232,.13),transparent 43%),var(--bg);color:var(--text);font:13px/1.65 system-ui,-apple-system,Segoe UI,sans-serif}',
    '.shell{max-width:760px;margin:auto}.head{display:flex;align-items:center;gap:11px;padding:4px 2px 15px}.logo{width:43px;height:43px;display:grid;place-items:center;flex:none;border:1px solid rgba(255,255,255,.55);border-radius:15px;background:linear-gradient(145deg,#eee9ff,#a89aff 60%,#6b5ad7);color:#281d54;font-size:19px;font-weight:950;box-shadow:0 7px 21px rgba(113,93,210,.22)}',
    'h1{font-size:16px;line-height:1.4;margin:0;font-weight:900;letter-spacing:.3px}.sub{color:var(--muted);font-size:10px;margin-top:3px}.version{margin-inline-start:auto;border:1px solid var(--line);border-radius:999px;padding:5px 9px;color:var(--muted);font-size:9px;white-space:nowrap}',
    '.hero{position:relative;overflow:hidden;padding:18px;border:1px solid rgba(137,120,232,.24);border-radius:21px;background:linear-gradient(115deg,rgba(137,120,232,.13),var(--surface) 78%);box-shadow:0 12px 30px rgba(48,39,89,.07),inset 0 1px rgba(255,255,255,.09)}.hero:after{content:"";position:absolute;width:135px;height:135px;border:1px solid rgba(137,120,232,.20);border-radius:50%;inset-inline-end:-67px;top:-92px;box-shadow:0 0 0 17px rgba(137,120,232,.045),0 0 0 36px rgba(137,120,232,.025);pointer-events:none}.eyebrow{display:flex;align-items:center;gap:7px;color:var(--strong);font-size:9px;font-weight:850;letter-spacing:1px}.dot{width:6px;height:6px;border-radius:50%;background:var(--a);box-shadow:0 0 0 4px rgba(137,120,232,.13)}',
    '.hero b{display:block;font-size:18px;line-height:1.5;margin-top:7px}.hero p{margin:5px 0 0;color:var(--muted);font-size:11px;line-height:1.9;max-width:560px}.quick{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}.quick span{font-size:9px;border:1px solid var(--line);border-radius:999px;padding:5px 9px;color:var(--text);background:var(--soft)}',
    '.section-title{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:17px 2px 9px}.section-title b{display:block;font-size:13px;font-weight:850}.section-title small{display:block;color:var(--muted);font-size:9px;margin-top:2px}.section-mark{width:31px;height:31px;display:grid;place-items:center;border:1px solid var(--line);border-radius:11px;background:var(--soft);color:var(--strong);font-size:15px}',
    '.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.tile{display:flex;align-items:center;gap:9px;min-width:0;min-height:75px;border:1px solid var(--line);border-radius:15px;padding:10px;text-align:right;background:var(--surface);color:var(--text);font:inherit;transition:transform .15s,border-color .15s,background .15s;box-shadow:inset 0 1px rgba(255,255,255,.045)}.tile:active{transform:scale(.985);border-color:var(--a);background:var(--soft)}.tile .ico{width:34px;height:34px;display:grid;place-items:center;flex:none;border:1px solid var(--line);border-radius:11px;background:var(--soft);font-size:18px}.tile-copy{min-width:0;flex:1}.tile b{display:block;font-size:11px;font-weight:850;line-height:1.45}.tile small{display:block;color:var(--muted);font-size:9px;line-height:1.6;margin-top:3px}.arrow{flex:none;color:var(--muted);font-size:12px}',
    '.owner-label{display:flex;align-items:center;gap:7px;margin:15px 2px 8px;color:var(--muted);font-size:9px;font-weight:800}.owner-label:after{content:"";height:1px;flex:1;background:var(--line)}.owner-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.owner-grid .tile:last-child:nth-child(odd){grid-column:1/-1}',
    '.result{display:none;margin-top:11px;padding:12px;border:1px solid var(--line);background:var(--surface);border-radius:14px;overflow-wrap:anywhere;box-shadow:0 8px 24px rgba(0,0,0,.06)}.result.show{display:block}.result h2{font-size:12px;margin:0 0 7px}.result p{margin:5px 0;color:var(--muted);font-size:10px;line-height:1.8}.actions{display:none;gap:8px;margin-top:8px}.result.show+.actions{display:flex}.actions button{min-height:34px;flex:1;text-align:center;padding:6px;background:var(--soft);border:1px solid var(--line);color:var(--text);border-radius:10px;font:inherit;font-size:10px}',
    '.foot{margin:14px 2px 1px;padding-top:10px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:8px;color:var(--muted);font-size:9px}.state{color:var(--strong)}.tile:focus-visible,button:focus-visible{outline:2px solid var(--b);outline-offset:3px}@media(min-width:560px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}.hero{padding:20px}.tile{min-height:86px;padding:12px}.owner-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.owner-grid .tile:last-child:nth-child(odd){grid-column:auto}}@media(prefers-reduced-motion:reduce){*{transition:none!important}}',
    '</style><body><main class="shell">',
    '<header class="head"><div class="logo">D</div><div><h1>DANIK</h1><div class="sub">فضای شخصی و دستیار گفت‌وگومحور</div></div><span class="version">دسترسی امن</span></header>',
    '<section class="hero"><div class="eyebrow"><span class="dot"></span>شروع سریع</div><b>درخواستت را مستقیم بنویس</b><p>برای شروع، یک پیام عادی بفرست. لازم نیست فرمان‌ها را حفظ کنی؛ هرجا راهنما یا ابزار لازم داشتی، از مسیرهای همین صفحه استفاده کن.' + (isOwner ? ' برای مدیریت کارها و یادآورها، دکمهٔ «فضای شخصی» کنار کادر پیام را باز کن.' : '') + '</p><div class="quick"><span>گفت‌وگوی طبیعی</span><span>راهنمای کاربردی</span><span>حریم خصوصی</span></div></section>',
    '<div class="section-title"><div><b>مسیرهای اصلی</b><small>ابزارهای پرکاربرد، مرتب و در دسترس</small></div><span class="section-mark">⌘</span></div>',
    '<section class="grid">',
    '<button class="tile" data-action="help"><span class="ico">💬</span><span class="tile-copy"><b>شروع و راهنما</b><small>راهنمای استفاده و گفت‌وگو با دستیار</small></span><span class="arrow">←</span></button>',
    '<button class="tile" data-action="privacy"><span class="ico">🛡️</span><span class="tile-copy"><b>حریم خصوصی</b><small>کنترل آرشیو و شیوه نگهداری داده‌ها</small></span><span class="arrow">←</span></button>',
    '<button class="tile" data-action="profile"><span class="ico">👤</span><span class="tile-copy"><b>حساب من</b><small>اطلاعات قابل مشاهده حساب تلگرام</small></span><span class="arrow">←</span></button>',
    '</section>',
    ...(isOwner ? [
      '<div class="owner-label">ابزارهای اختصاصی مالک</div><section class="owner-grid">',
      ...ownerActions,
      '</section>',
    ] : []),
    '<section class="result" id="result" aria-live="polite"><h2 id="title">اطلاعات</h2><div id="body"></div></section><div class="actions"><button id="hide" type="button">بستن جزئیات</button></div>',
    '<footer class="foot"><span>فارسی · راست‌چین · تعاملی</span><span class="state" id="status">آماده</span></footer>',
    '</main><script>(function(){',
    '"use strict";var result=document.getElementById("result"),title=document.getElementById("title"),body=document.getElementById("body"),status=document.getElementById("status");',
    'function show(data){if(!data||typeof data!=="object")return;title.textContent=String(data.title||"اطلاعات");body.replaceChildren();(Array.isArray(data.lines)?data.lines:[]).slice(0,12).forEach(function(line){var p=document.createElement("p");p.textContent=String(line);body.appendChild(p);});result.classList.add("show");status.textContent="به‌روزرسانی شد";}',
    'function ask(action){if(typeof TelegramWidget==="undefined"||typeof TelegramWidget.request!=="function"){status.textContent="این نسخه از Widget پشتیبانی نمی‌کند";return;}status.textContent="در حال دریافت…";TelegramWidget.request(action).then(function(answer){try{show(JSON.parse(answer.result||"{}"));}catch(_){status.textContent="پاسخ معتبر نبود";}},function(){status.textContent="ارتباط برقرار نشد";});}',
    'Array.prototype.forEach.call(document.querySelectorAll("[data-action]"),function(button){button.addEventListener("click",function(){ask(button.getAttribute("data-action"));});});',
    'document.getElementById("hide").addEventListener("click",function(){result.classList.remove("show");status.textContent="آماده";});',
    'if(typeof TelegramWidget!=="undefined"&&typeof TelegramWidget.onEvent==="function")TelegramWidget.onEvent("themeChanged",function(){status.textContent="پوسته به‌روزرسانی شد";});if(typeof TelegramWidget!=="undefined"&&typeof TelegramWidget.ready==="function")TelegramWidget.ready();',
    '})();</script></body></html>',
  ].join("");
}
export function buildDashboardFallbackHtml(isOwner = false) {
  const sections = [
    "<h1>✨ DANIK</h1>",
    "<blockquote>دستیار گفت‌وگومحور و رابط تلگرامی اکوسیستم</blockquote>",
    "<p>برای شروع، یک پیام عادی بفرست. لازم نیست فرمانی بلد باشی؛ برای دیدن راهنما <code>/help</code> را اجرا کن.</p>",
    "<h2>🔐 حریم خصوصی</h2>",
    "<p><code>/history</code> — مشاهده وضعیت آرشیو شخصی</p><p><code>/history on</code> — فعال‌سازی اختیاری ذخیره تاریخچه</p><p><code>/history off</code> — خاموش‌کردن و حذف آرشیو</p>",
    "<h2>🧭 راهنمای عمومی</h2>",
    "<p><code>/help</code> — فرمان‌ها و مثال‌ها</p><p><code>/website</code> — بازکردن وب‌سایت رسمی</p><p><code>/status</code> — وضعیت سرویس</p><p><code>/stop</code> — توقف پاسخ در حال تولید</p>",
  ];
  if (isOwner) {
    sections.push(
      "<h2>📌 کارهای شخصی تلگرام</h2>",
      "<p><code>/task</code>، <code>/tasks</code> و <code>/done ID</code> — وظایف</p><p><code>/memory</code>، <code>/memories</code> و <code>/forget ID</code> — یادداشت‌ها</p><p><code>/remind</code>، <code>/reminders</code> و <code>/cancelremind ID</code> — یادآوری‌ها</p>",
      "<blockquote>این داده‌ها در فضای شخصی DANIK ذخیره می‌شوند و فقط در دسترس مالک ربات هستند.</blockquote>",
      "<h2>🧠 تنظیمات دستیار</h2>",
      "<p><code>/model</code>، <code>/session</code> و <code>/persona</code> — تنظیم گفت‌وگو</p><p><code>/intent</code> — تحلیل هدف و پیش‌نمایش، بدون اجرا</p><p><code>/translate</code>، <code>/summarize</code> و <code>/research</code> — ابزارهای متنی</p>",
      "<h2>🏢 دستیار Telegram Business</h2>",
      "<p><code>/biz</code> — پنل کنترل اختیاری Business</p><p><code>/bizassist on|off</code> — پیش‌نویس پاسخ فارسی با تأیید مالک</p><p><code>/bizquick</code> — پاسخ‌های آماده</p><p><code>/bizpause</code> — توقف اضطراری خودکارسازی‌ها</p>",
      "<blockquote>فرمان‌های مالک فقط در گفت‌وگوی خصوصی مالک قابل استفاده‌اند.</blockquote>",
    );
  }
  return sections.join("");
}
export function buildGuideRichHtml(page = "start", isOwner = false) {
  const aliases = { general: "public", account: "public", security: "privacy", owner: "ai", tasks: "work", productivity: "work" };
  let selected = typeof page === "string" ? page.trim().toLowerCase() : "start";
  selected = aliases[selected] || selected;
  if (!["start", "public", "privacy", "ai", "work", "tools", "business"].includes(selected)) selected = "start";
  if (!isOwner && ["ai", "work", "tools", "business"].includes(selected)) selected = "public";
  const content = {
    start: [
      "<p>این راهنما برای استفاده سریع و درست از ربات نوشته شده است. هر فرمان با علامت <code>/</code> شروع می‌شود.</p>",
      "<h2>🚀 شروع در سه قدم</h2>",
      "<table bordered striped><tr><td>۱</td><td><code>/start</code> یا <code>/menu</code></td><td>بازکردن داشبورد</td></tr><tr><td>۲</td><td>یک فرمان از منوی تلگرام انتخاب کن</td><td>دیدن توضیح و قالب ورودی</td></tr><tr><td>۳</td><td>نمونه را با متن خودت جایگزین کن</td><td>ارسال فرمان</td></tr></table>",
      "<h2>🧭 صفحه‌های راهنما</h2>",
      "<p><code>/help public</code> — فرمان‌های عمومی</p><p><code>/help privacy</code> — حریم خصوصی</p>",
      isOwner ? "<p><code>/help ai</code> — دستیار و هوش مصنوعی</p><p><code>/help work</code> — وظایف، حافظه و یادآوری</p><p><code>/help tools</code> — ابزارهای محاسباتی و نظرسنجی</p><p><code>/help business</code> — دستیار Telegram Business</p>" : "",
      "<h2>🔐 دو سطح دسترسی</h2>",
      "<p>ابزارهای عمومی فقط اطلاعات خودِ فرستنده یا اطلاعات فعلی و عمومی گروه را نشان می‌دهند. فرمان‌های مدیریتی مالک فقط در گفت‌وگوی خصوصی مالک فعال‌اند.</p>",
      "<blockquote>نمایش یک فرمان در رابط کاربری جایگزین کنترل دسترسی سمت سرور نیست؛ هر فرمان حساس در خود Worker نیز بررسی می‌شود.</blockquote>",
    ],
    public: [
      "<h2>🏠 شروع و حساب کاربری</h2>",
      "<details><summary><code>/start</code> و <code>/menu</code> — داشبورد</summary><p>داشبورد تعاملی و میانبرهای اصلی را باز می‌کنند. در صورت ناسازگاری نسخه تلگرام، پیام Rich یا منوی جایگزین نشان داده می‌شود.</p></details>",
      "<details><summary><code>/website</code> — وب‌سایت رسمی</summary><p>پیوند ثابت وب‌سایت عمومی MR_SIAVASH_AI را نمایش می‌دهد. این فرمان حساب مشترک، نشست مشترک یا اتصال هویتی ایجاد نمی‌کند.</p></details>",
      "<details><summary><code>/me</code> و <code>/user</code> — پروفایل</summary><p>اطلاعات قابل مشاهده حساب فعلی مانند نام، نام کاربری، شناسه عددی و زبان را نمایش می‌دهند. تاریخ ساخت حساب از Bot API در دسترس نیست.</p></details>",
      "<details><summary><code>/stats</code> — گزارش فعالیت</summary><p>آمار گفت‌وگوی همین حساب با ربات را نشان می‌دهد. برای کاربران عمومی، آرشیو باید قبلاً با رضایت خودشان فعال شده باشد.</p></details>",
      "<h2>🔎 اطلاعات گروه و ابزارها</h2>",
      "<details><summary><code>/gpinfo @group</code> — گزارش آماری گروه</summary><p>اطلاعات تجمیعی مانند تعداد اعضا و مدیران را نمایش می‌دهد. هم ربات و هم درخواست‌دهنده باید در همان گروه/کانال مدیر باشند.</p></details>",
      "<details><summary><code>/uchk @group</code> و <code>/namechk @group</code> — اطلاعات عمومی</summary><p>عنوان، نوع و اطلاعات عمومی فعلی گروه یا کانال را بررسی می‌کنند. تاریخچه نام‌های قبلی افراد یا شناسه‌های خصوصی جست‌وجو نمی‌شوند.</p></details>",
      "<details><summary><code>/number +4915112345678</code> — بررسی قالب شماره</summary><p>فقط ساختار بین‌المللی E.164 را اعتبارسنجی می‌کند؛ مالک، هویت، موقعیت یا فعال‌بودن شماره را شناسایی نمی‌کند.</p></details>",
      "<details><summary><code>/sticker</code> — مشخصات استیکر</summary><p>یک استیکر را مستقیماً برای ربات بفرست. مشخصات ایمن و اطلاعات عمومی بسته نمایش داده می‌شود؛ شناسه فایل و اطلاعات سازنده افشا نمی‌شوند.</p></details>",
      "<h2>🎉 سرگرمی و افکت‌ها</h2>",
      "<p><code>/fun joke</code> — لطیفه. <code>/fun roll موضوع</code> — انتخاب تصادفی. <code>/fun time</code> — ساعت ایران.</p>",
      "<p><code>/fun type متن</code>، <code>/fun load</code>، <code>/fun hack</code> — افکت‌ها و شبیه‌سازهای کاملاً نمایشی؛ هیچ عملیات واقعی روی دستگاه انجام نمی‌شود.</p>",
      "<p><code>/fun love|happy|sad|angry|fal|lucky</code> — افکت یا پیام تألیفی. این موارد زیر یک فرمان قرار گرفته‌اند تا منوی تلگرام شلوغ نشود.</p>",
      "<h2>💬 گفت‌وگو و وضعیت</h2>",
      "<p>یک پیام عادی بفرست تا با دستیار گفت‌وگو کنی.</p><p><code>/stop</code> درخواست توقف پاسخ در حال تولید را ثبت می‌کند. <code>/status</code> وضعیت کلی آماده‌بودن سرویس را نمایش می‌دهد.</p>",
    ],
    privacy: [
      "<h2>🔐 وضعیت پیش‌فرض</h2>",
      "<p>برای کاربران عمومی، ذخیره تاریخچه خاموش است. فعال‌سازی کاملاً اختیاری است و فقط پیام‌های بعد از فعال‌سازی را شامل می‌شود.</p>",
      "<details><summary><code>/history on</code> — فعال‌کردن آرشیو</summary><p>از آن لحظه، پیام‌ها و پاسخ‌های بعدی همان حساب به‌شکل رمزگذاری‌شده ذخیره می‌شوند. پیام‌های قبل از فعال‌سازی بازیابی نمی‌شوند.</p></details>",
      "<details><summary><code>/history off</code> — خاموش‌کردن و حذف</summary><p>ذخیره‌سازی را خاموش می‌کند و آرشیو ذخیره‌شده همان حساب و تنظیم فعال‌بودن را حذف می‌کند.</p></details>",
      "<details><summary><code>/history clear</code> — پاک‌سازی آرشیو فعلی</summary><p>پیام‌های آرشیوی همان حساب را پاک می‌کند، اما اگر تاریخچه فعال بوده باشد تنظیم فعال باقی می‌ماند.</p></details>",
      "<details><summary><code>/search عبارت</code> — جست‌وجوی آرشیو</summary><p>فقط آرشیو متعلق به همان حساب را جست‌وجو می‌کند. برای کاربران عمومی ابتدا باید <code>/history on</code> اجرا شده باشد. عبارت جست‌وجو حداکثر ۸۰ نویسه است.</p></details>",
      "<p><code>/clear</code> برای کاربر عمومی همانند <code>/history clear</code> است؛ برای مالک فقط تاریخچه نشست گفت‌وگوی فعال را پاک می‌کند.</p>",
      "<blockquote>گفت‌وگوهای عمومی حداکثر ۳۰ روز نگهداری می‌شوند. ربات به تاریخچه گروه‌ها یا پیام‌های کاربران دیگر دسترسی آرشیوی ندارد.</blockquote>",
    ],
    ai: [
      "<h2>🧠 مدل هوش مصنوعی</h2>",
      "<details><summary><code>/model</code> — دیدن مدل‌های مجاز</summary><p>مدل فعال و فهرست مدل‌های مجاز محیط را نشان می‌دهد. هیچ مدل خارج از فهرست مجاز قابل انتخاب نیست.</p></details>",
      "<details><summary><code>/model MODEL_ID</code> — انتخاب مدل</summary><p>یک شناسه دقیق از فهرست <code>/model</code> را وارد کن. نمونه: <code>/model @cf/meta/llama-3.2-3b-instruct</code></p></details>",
      "<h2>🗂️ نشست‌های جداگانه</h2>",
      "<details><summary><code>/session</code> — فهرست نشست‌ها</summary><p>نام و شناسه نشست‌ها را نشان می‌دهد و نشست فعال را مشخص می‌کند.</p></details>",
      "<p><code>/session new نام</code> ساخت و فعال‌کردن نشست جدید.</p><p><code>/session use ID</code> جابه‌جایی به نشست با شناسه داده‌شده.</p><p><code>/session rename ID نام جدید</code> تغییر نام نشست غیرپیش‌فرض.</p><p><code>/session delete ID</code> حذف نشست و تاریخچه آن؛ نشست پیش‌فرض محافظت می‌شود.</p>",
      "<h2>🧭 تحلیل هدف</h2>",
      "<details><summary><code>/intent هدف</code> — پیش‌نمایش برنامه</summary><p>هدف، فرض‌ها، محدودیت‌ها، اطلاعات ناقص، معیارهای پذیرش و مراحل پیشنهادی را تحلیل می‌کند. ورودی حداکثر ۱۰۰۰ نویسه.</p><p>این فرمان فقط پیش‌نمایش می‌سازد؛ Task، ابزار یا عملیات خارجی را اجرا نمی‌کند.</p></details>",
      "<h2>🌐 ابزارهای متنی</h2>",
      "<p><code>/translate زبان | متن</code> ترجمه به زبان مقصد. نمونه: <code>/translate English | سلام، امروز حالت چطور است؟</code></p>",
      "<p><code>/summarize متن</code> خلاصه‌سازی متن حداکثر ۱۸۰۰ نویسه.</p>",
    ],
    work: [
      "<h2>📌 وظایف</h2>",
      "<blockquote>وظایف، یادداشت‌ها و یادآوری‌های این بخش در فضای خصوصی DANIK رمزگذاری و ذخیره می‌شوند؛ اتصال سرویس محلی SIA جداگانه و اختیاری است.</blockquote>",
      "<p><code>/task عنوان کار</code> — ثبت وظیفه. نمونه: <code>/task مرور درس شبکه</code></p>",
      "<p><code>/tasks</code> — نمایش حداکثر ۱۰ وظیفه باز.</p>",
      "<p><code>/done TASK_ID</code> — تکمیل وظیفه با شناسه ۸ رقمی. نمونه: <code>/done a1b2c3d4</code></p>",
      "<h2>🧠 یادداشت‌های رمزگذاری‌شده</h2>",
      "<p><code>/memory متن</code> — ذخیره یادداشت خصوصی تا ۱۲۰۰ نویسه.</p>",
      "<p><code>/memories</code> — نمایش حداکثر ۱۰ یادداشت اخیر.</p>",
      "<p><code>/forget MEMORY_ID</code> — حذف یک یادداشت با شناسه ۸ رقمی؛ این فرمان همه یادداشت‌ها را پاک نمی‌کند.</p>",
      "<h2>⏰ یادآوری</h2>",
      "<p><code>/remind YYYY-MM-DDTHH:MM:SS+01:00 | متن</code></p>",
      "<p>زمان باید ISO-8601 و دارای اختلاف منطقه زمانی باشد و بین یک دقیقه تا یک سال آینده قرار بگیرد.</p>",
      "<p>نمونه: <code>/remind 2026-12-10T18:30:00+01:00 | تمرین پایتون</code></p>",
      "<p><code>/reminders</code> — فهرست یادآوری‌های فعال (زمان‌ها به UTC نمایش داده می‌شوند).</p>",
      "<p><code>/cancelremind REMINDER_ID</code> — لغو یادآوری فعال با شناسه ۸ رقمی.</p>",
      "<blockquote>وظایف، یادداشت‌ها و یادآوری‌ها در فضای خصوصی DANIK نگهداری می‌شوند و فقط در دسترس مالک هستند.</blockquote>",
      "<h2>🔗 اتصال اختیاری به سرویس محلی SIA</h2>",
      "<p><code>/agents</code> — فهرست Agentهای مجاز سرویس محلی SIA؛ بدون نمایش دستورهای داخلی؛ نیازمند Scope مستقل <code>agents:read</code>.</p>",
      "<p><code>/agent هدف</code> — اجرای محدود روی سرویس محلی SIA؛ نیازمند Scope مستقل <code>agents:run</code> و بدون دسترسی پیش‌فرض به حافظه خصوصی.</p>",
      "<p><code>/devices</code> — نمایش فرادادهٔ دستگاه‌های جفت‌شده با سرویس محلی SIA، بدون نمایش اعتبارنامه‌ها.</p>",
      "<p><code>/winprocesses [1..15]</code> — فهرست فقط‌خواندنی پردازش‌های حساب فعلی Windows (نام، PID و حافظهٔ مصرفی)؛ بدون command line، مسیر اجرایی یا امکان توقف پردازش.</p>",
      "<p><code>/deviceopen DEVICE_UUID APP</code> — ثبت درخواست محدود برای بازکردن <code>notepad</code>، <code>calculator</code>، <code>explorer</code>، <code>browser</code> یا <code>chatgpt</code>.</p>",
      "<p><code>/devicestatus DEVICE_UUID TASK_UUID</code> — بررسی وضعیت همان درخواست در سرویس محلی SIA.</p>",
      "<p>این فرمان‌ها به اتصال سرویس محلی SIA، مصرف‌کنندهٔ محلی، Scopeهای جداگانهٔ ربات، مجوزهای مستقل مالک و جفت‌سازی دستگاه نیاز دارند. اگر هر بخش خاموش یا بدون مجوز باشد، درخواست رد می‌شود.</p>",
      "<blockquote>ثبت درخواست در صف به معنی اجرای برنامه نیست. هیچ فرمان Shell، اسکریپت دلخواه یا کنترل آزاد دستگاه از این مسیر پذیرفته نمی‌شود.</blockquote>",
    ],
    business: [
      "<h2>🏢 مرکز کنترل Telegram Business</h2>",
      "<p><code>/biz</code> — پنل تعاملی تنظیمات Business و وضعیت قابلیت‌ها.</p>",
      "<p><code>/bizpause</code> — توقف اضطراری همه خودکارسازی‌ها (پیشنهاد AI، پاسخ غیبت و خواندن خودکار) بدون حذف اتصال یا پاسخ‌های آماده.</p>",
      "<h2>🧠 پیشنهاد هوشمند پاسخ فارسی</h2>",
      "<p><code>/bizassist on</code> — برای پیام‌های جدید مشتری، سه پیش‌نویس فارسی (دوستانه، رسمی و کوتاه) تولید می‌کند. متن مشتری برای تولید پیشنهاد به Workers AI ارسال می‌شود؛ پاسخ فقط پس از انتخاب دکمه توسط مالک و تأیید مجدد مجوز <code>can_reply</code> به مشتری ارسال می‌شود. هیچ ارسال خودکاری در این حالت انجام نمی‌شود.</p>",
      "<p><code>/bizassist off</code> — خاموش‌کردن پیشنهاد هوشمند. پیش‌فرض خاموش است.</p>",
      "<h2>⚡ پاسخ‌های آماده</h2>",
      "<p><code>/bizquick add thanks | از پیام شما سپاسگزاریم.</code> — ذخیره پاسخ رمزگذاری‌شده با کلید کوتاه. حداکثر ۲۰ مورد.</p>",
      "<p><code>/bizquick</code> — فهرست پاسخ‌ها. <code>/bizquick del thanks</code> — حذف یک مورد.</p>",
      "<p>در حساب Business روی پیام مشتری Reply کن و <code>/bizquick thanks</code> بفرست؛ پاسخ به همان پیام متصل خواهد بود.</p>",
      "<h2>📬 مدیریت پیام</h2>",
      "<p><code>/bizreadmode on</code> — علامت‌گذاری پیام‌های ورودی جدید به‌عنوان خوانده‌شده، فقط با مجوز <code>can_read_messages</code>. <code>/bizreadmode off</code> برای توقف.</p>",
      "<p>روی یک پیام مشتری Reply کن و <code>/bizread</code> بفرست تا همان پیام خوانده‌شده علامت بخورد.</p>",
      "<p><code>/bizsummarize</code> — خلاصه فارسی پیام انتخاب‌شده را فقط برای مالک ارسال می‌کند.</p>",
      "<p><code>/biztranslate LANGUAGE</code> — ترجمه پیام انتخاب‌شده را فقط برای مالک می‌فرستد. نمونه: <code>/biztranslate English</code> یا <code>/biztranslate فارسی</code>.</p>",
      "<h2>🎨 استیکر</h2>",
      "<p><code>/bizsticker</code> روی پیام استیکر موجود، همان استیکر را از حساب Business در همان گفتگو دوباره می‌فرستد. تبدیل هر متن یا تصویر به فایل استیکر WEBP واقعی هنوز جزو این نسخه نیست.</p>",
      "<h2>⚙️ اتصال و پروفایل</h2>",
      "<p><code>/bizstatus</code> — آخرین اتصال و مجوزهای ثبت‌شده.</p>",
      "<p><code>/bizafk set متن</code>، <code>/bizafk on</code> و <code>/bizafk off</code> — پاسخ‌گوی ساده غیبت با محدودیت چهار ساعت برای هر مخاطب. در حالت AI روشن، پاسخ‌گوی غیبت اجرا نمی‌شود تا دو پاسخ به یک پیام ارسال نشود.</p>",
      "<p><code>/bizbio متن</code> و <code>/bizname نام | نام خانوادگی</code> — ویرایش پروفایل Business فقط با مجوز زندهٔ متناظر.</p>",
      "<blockquote>پیام مشتری به حافظه مالک، ابزارها، فرمان‌های خصوصی یا گفتگوهای خصوصی DANIK راه پیدا نمی‌کند. قابلیت‌های Business فقط با مجوز زنده همان اتصال انجام می‌شوند.</blockquote>",
      "<footer>تنظیمات ذخیره‌شده رمزگذاری می‌شوند. پیشنهاد AI پیش‌فرض خاموش است و هر ارسال به انتخاب مالک نیاز دارد.</footer>",
    ],
    tools: [
      "<h2>✨ مرکز یکپارچه تعاملات مالک</h2>",
      "<p><code>/interact</code> — راهنمای فرمان‌های تعاملی. این مرکز فقط در گفت‌وگوی خصوصی مالک فعال است.</p>",
      "<p><code>/interact on</code> و <code>/interact off</code> — فعال‌سازی یا توقف قابلیت‌های ذخیره‌سازی تعاملی.</p>",
      "<p><code>/interact promises add متن</code>، <code>/interact promises list</code> و <code>/interact promises delete ID</code> — مدیریت یادداشت‌ها و تعهدهای رمزگذاری‌شده.</p>",
      "<p><code>/interact contract متن</code> و <code>/interact contract list</code> — ذخیره و مشاهده پیش‌نویس توافق؛ امضای دوطرفه نیست.</p>",
      "<p><code>/interact steps مرحله۱ ; مرحله۲</code> و <code>/interact steps done ID شماره</code> — ساخت و پیگیری چک‌لیست.</p>",
      "<p><code>/interact ask پرسش | گزینه۱ ; گزینه۲</code> — ساخت نظرسنجی واقعی. <code>/interact sync ISO-8601 | متن</code> — ساخت یادآوری و <code>/interact stopsync ID</code> — لغو آن.</p>",
      "<blockquote>قابلیت‌های نیازمند گروه، حساب کاربری MTProto یا دریافت فایل هنوز در فهرست «در انتظار توسعه» هستند و به‌عنوان قابلیت فعال معرفی نمی‌شوند.</blockquote>",
      "<h2>🧰 فهرست ابزارها</h2>",
      "<p><code>/tools_local</code> — فهرست ابزارهای ثبت‌شده، اثر و محدودیت هر کدام را نشان می‌دهد. نام قدیمی <code>/tools-local</code> نیز همچنان پذیرفته می‌شود.</p>",
      "<h2>🧮 ابزارهای قطعی</h2>",
      "<p><code>/calc 12 * (3 + 4)</code> — محاسبه قطعی یک عبارت ریاضی؛ کد دلخواه اجرا نمی‌شود.</p>",
      "<p><code>/textstats متن موردنظر</code> — شمارش و تحلیل ساختاری متن.</p>",
      "<p><code>/jsoncheck {&quot;ok&quot;:true,&quot;count&quot;:3}</code> — اعتبارسنجی ساختار JSON؛ محتوای دلخواه اجرا نمی‌شود.</p>",
      "<h2>📖 پژوهش محدود و انتخابی</h2>",
      "<p><code>/research fa | python</code> — بازیابی مقاله از فهرست موضوع‌های آموزشی منتخب.</p>",
      "<p>موضوع‌های مجاز: python، software_engineering، artificial_intelligence، machine_learning، computer_networking، linux، mathematics، astronomy، geography، technical_english. جست‌وجوی URL دلخواه پشتیبانی نمی‌شود.</p>",
      "<h2>📊 نظرسنجی و آزمون</h2>",
      "<p><code>/poll پرسش | گزینه ۱ ; گزینه ۲</code> — نظرسنجی ناشناس با پاسخ تکی.</p>",
      "<p><code>/quiz پرسش | پاسخ درست ; گزینه دیگر</code> — آزمون؛ گزینه اول پاسخ درست است.</p>",
      "<p>۲ تا ۱۲ گزینه لازم است؛ پرسش حداکثر ۳۰۰ و هر گزینه حداکثر ۱۰۰ واحد UTF-16. نتیجه ارسال نامشخص به‌صورت خودکار تکرار نمی‌شود تا نظرسنجی تکراری ساخته نشود.</p>",
      "<footer>این ابزارها فقط برای مالک و در گفت‌وگوی خصوصی فعال هستند.</footer>",
    ],
  };
  const heading = {
    start: "🧭 شروع سریع",
    public: "🌐 فرمان‌های عمومی",
    privacy: "🔐 حریم خصوصی",
    ai: "🧠 دستیار و هوش مصنوعی",
    work: "📋 وظایف، حافظه و یادآوری",
    tools: "🧮 ابزارها و آزمون",
    business: "🏢 دستیار Telegram Business",
  }[selected];
  const intro = {
    start: "🚀 از این صفحه شروع کن؛ مسیر استفاده از ربات در چند قدم ساده توضیح داده شده است.",
    public: "🌍 فرمان‌هایی که برای استفاده عمومی و اطلاعات حساب خودت در دسترس هستند.",
    privacy: "🛡️ انتخاب‌های ذخیره‌سازی و کنترل داده‌ها در اختیار خودت است.",
    ai: "🧠 تنظیمات مدل و ابزارهای گفت‌وگوی هوشمند، فقط در محدوده مجاز مالک.",
    work: "📌 مدیریت وظایف، یادداشت‌های خصوصی و یادآوری‌های زمان‌دار.",
    tools: "🧰 ابزارهای قطعی و پژوهش محدود؛ همراه با ورودی نمونه و محدودیت‌ها.",
    business: "🏢 پاسخ‌گویی هوشمند و کنترل‌شده از طریق اتصال رسمی Telegram Business.",
  }[selected];
  return [
    "<h1>📚 راهنمای DANIK</h1>",
    "<blockquote>" + intro + "</blockquote>",
    "<h2>" + heading + "</h2>",
    ...(content[selected] || content.start),
  ].join("");
}
export function buildProfileRichHtml(profile, stats, historyEnabled) {
  const name = escapeTelegramRichHtml([profile?.firstName, profile?.lastName].filter(Boolean).join(" ") || "ثبت نشده");
  const username = profile?.username ? "@" + escapeTelegramRichHtml(profile.username) : "تنظیم نشده";
  const userId = escapeTelegramRichHtml(profile?.id ?? "نامشخص");
  const language = escapeTelegramRichHtml(profile?.languageCode || "ارسال نشده");
  const hasStats = stats && typeof stats === "object";
  const count = safeNumber(stats?.total_messages);
  const userMessages = safeNumber(stats?.user_messages);
  const aiMessages = safeNumber(stats?.assistant_messages);
  const archiveContent = hasStats
    ? "<table bordered striped><tr><td>✉️ پیام‌های ثبت‌شده شما: </td><td><b>" + userMessages + "</b></td></tr><tr><td>🤖 پاسخ‌های ثبت‌شده DANIK: </td><td><b>" + aiMessages + "</b></td></tr><tr><td>📦 مجموع رکوردها</td><td><b>" + count + "</b></td></tr></table>"
    : historyEnabled
      ? "<blockquote>⚠️ تاریخچه فعال است، اما آمار در حال حاضر قابل دریافت نیست.</blockquote>"
      : "<blockquote>🔒 آرشیو این حساب خاموش است. برای ذخیره پیام‌های بعدی، با انتخاب خودت <code>/history on</code> را ارسال کن.</blockquote>";
  const first = stats?.first_message_at ? escapeTelegramRichHtml(formatRichDate(stats.first_message_at)) : "ثبت نشده";
  const last = stats?.last_message_at ? escapeTelegramRichHtml(formatRichDate(stats.last_message_at)) : "ثبت نشده";
  return [
    "<h1>👤 پروفایل کاربری</h1>",
    "<blockquote>✨ نمای کلی حساب تلگرام متصل به دستیار</blockquote>",
    "<h2>🪪 اطلاعات حساب</h2>",
    "<table bordered striped><tr><td>نام نمایشی</td><td><b>" + name + "</b></td></tr><tr><td>نام کاربری</td><td>" + username + "</td></tr><tr><td>شناسه عددی خودت:</td><td><code>" + userId + "</code></td></tr><tr><td>زبان تلگرام</td><td>" + language + "</td></tr><tr><td>تاریخ ساخت حساب: </td><td>از Bot API قابل دریافت نیست</td></tr></table>",
    "<h2>📊 فعالیت در DANIK</h2>",
    archiveContent,
    "<details><summary>🕒 جزئیات زمان‌بندی</summary><p>🌱 اولین رکورد: " + first + "</p><p>🕘 آخرین رکورد: " + last + "</p></details>",
    "<footer>" + (historyEnabled ? "🟢 تاریخچه شخصی فعال است" : "⚪️ تاریخچه شخصی خاموش است") + " · این گزارش فقط پیام‌های گفت‌وگوی همین حساب با DANIK و اطلاعات قابل مشاهده همین حساب را نشان می‌دهد.</footer>",
  ].join("");
}

export function buildStatsRichHtml(stats, historyEnabled = true) {
  const total = safeNumber(stats?.total_messages);
  const user = safeNumber(stats?.user_messages);
  const assistant = safeNumber(stats?.assistant_messages);
  const first = stats?.first_message_at ? escapeTelegramRichHtml(formatRichDate(stats.first_message_at)) : "ثبت نشده";
  const last = stats?.last_message_at ? escapeTelegramRichHtml(formatRichDate(stats.last_message_at)) : "ثبت نشده";
  const status = historyEnabled
    ? "<blockquote>🟢 آرشیو شخصی فعال است؛ آمار زیر مربوط به داده‌های ذخیره‌شده همین حساب است.</blockquote>"
    : "<blockquote>🔒 آرشیو شخصی خاموش است؛ این گزارش ممکن است خالی باشد. برای ذخیره پیام‌های بعدی، <code>/history on</code> را بفرست.</blockquote>";
  return [
    "<h1>📊 گزارش فعالیت</h1>",
    "<p>نمای کلی گفت‌وگوی شخصی شما با <b>DANIK</b></p>",
    status,
    "<h2>📈 خلاصه آماری</h2>",
    "<table bordered striped><tr><td>💬 مجموع پیام‌ها</td><td><b>" + total + "</b></td></tr><tr><td>👤 پیام‌های شما</td><td><b>" + user + "</b></td></tr><tr><td>🤖 پاسخ‌های دستیار</td><td><b>" + assistant + "</b></td></tr></table>",
    "<details><summary>🗓️ بازه فعالیت</summary><p>⏮️ اولین پیام ثبت‌شده: " + first + "</p><p>⏭️ آخرین پیام ثبت‌شده: " + last + "</p></details>",
    "<footer>🛡️ حریم خصوصی: این آمار فقط متعلق به حساب فعلی است و نمایانگر فعالیت شما در کل تلگرام نیست.</footer>",
  ].join("");
}

export function buildSearchRichHtml(query, matches) {
  const rows = (Array.isArray(matches) ? matches : []).slice(0, 6);
  const body = rows.length
    ? rows.map((item, index) => "<details><summary>🔎 نتیجه " + (index + 1) + " · " + escapeTelegramRichHtml(item.role === "user" ? "پیام شما" : "پاسخ DANIK") + "</summary><p>" + escapeTelegramRichHtml(item.excerpt) + "</p><footer>🕒 " + escapeTelegramRichHtml(item.timestamp) + "</footer></details>").join("")
    : "<blockquote>📭 نتیجه‌ای پیدا نشد. عبارت دیگری را امتحان کن یا ابتدا فعال‌بودن آرشیو شخصی را بررسی کن.</blockquote>";
  return [
    "<h1>🔎 جست‌وجوی آرشیو</h1>",
    "<p>عبارت جست‌وجو: <b>" + escapeTelegramRichHtml(query) + "</b></p>",
    "<blockquote>📌 " + rows.length + " نتیجه از آرشیو خصوصی همین حساب نمایش داده می‌شود.</blockquote>",
    body,
    "<footer>🔐 فقط پیام‌های آرشیو شخصی شما جست‌وجو شده‌اند؛ هیچ گروه یا حساب دیگری بررسی نشده است.</footer>",
  ].join("");
}

export function buildGroupRichHtml(chat, memberCount, adminCount) {
  const rawUsername = typeof chat?.username === "string" ? chat.username.replace(/^@/, "") : "";
  const username = rawUsername ? "@" + escapeTelegramRichHtml(rawUsername) : "عمومی نیست";
  const countLabel = (value) => Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString("en-US") : "در دسترس نیست";
  const groupType = escapeTelegramRichHtml(chat?.type || "نامشخص");
  const title = escapeTelegramRichHtml(chat?.title || "بدون عنوان");
  return [
    "<h1>🏘️ گزارش گروه یا کانال</h1>",
    "<blockquote>📡 اطلاعات فعلی و مجاز مقصد تلگرامی</blockquote>",
    "<h2>🪪 مشخصات مقصد</h2>",
    "<p><b>" + title + "</b></p>",
    "<table bordered striped><tr><td>🧩 نوع گفتگو</td><td>" + groupType + "</td></tr><tr><td>🔗 نام کاربری</td><td>" + username + "</td></tr><tr><td>🆔 شناسه مقصد</td><td><code>" + escapeTelegramRichHtml(chat?.id ?? "نامشخص") + "</code></td></tr></table>",
    "<h2>👥 آمار اعضا</h2>",
    "<table bordered striped><tr><td>👤 تعداد اعضا: </td><td><b>" + countLabel(memberCount) + "</b></td></tr><tr><td>🛡️ تعداد مدیران: </td><td><b>" + countLabel(adminCount) + "</b></td></tr></table>",
    chat?.description ? "<h2>📝 توضیحات</h2><p>" + escapeTelegramRichHtml(chat.description) + "</p>" : "",
    "<footer>🔒 فقط اطلاعات عمومی فعلی و آمار مجاز نمایش داده می‌شود. فهرست اعضا، حساب‌های شخصی و تاریخچه نام‌های قبلی افراد بررسی نمی‌شود.</footer>",
  ].join("");
}

export function buildStickerRichHtml(sticker, stickerSet) {
  const format = sticker?.isVideo ? "🎬 ویدئویی" : sticker?.isAnimated ? "✨ متحرک" : "🖼️ ثابت";
  const dimensions = sticker?.width && sticker?.height
    ? safeNumber(sticker.width) + " × " + safeNumber(sticker.height) + " px"
    : "نامشخص";
  return [
    "<h1>🎨 مشخصات استیکر</h1>",
    "<blockquote>✨ جزئیات فایل استیکر ارسالی</blockquote>",
    "<table bordered striped><tr><td>😀 ایموجی</td><td><b>" + escapeTelegramRichHtml(sticker?.emoji || "ثبت نشده") + "</b></td></tr><tr><td>📐 ابعاد</td><td>" + dimensions + "</td></tr><tr><td>🎞️ قالب</td><td>" + format + "</td></tr><tr><td>📦 بسته</td><td>" + escapeTelegramRichHtml(sticker?.setName || "بدون بسته") + "</td></tr></table>",
    stickerSet ? "<h2>📚 اطلاعات بسته</h2><table bordered striped><tr><td>عنوان بسته</td><td>" + escapeTelegramRichHtml(stickerSet.title || "ثبت نشده") + "</td></tr><tr><td>تعداد استیکرهای بسته: </td><td><b>" + safeNumber(stickerSet.count) + "</b></td></tr></table>" : "<blockquote>ℹ️ اطلاعات بسته استیکر در دسترس نبود یا این استیکر به بسته عمومی متصل نیست.</blockquote>",
    "<footer>🛡️ شناسه فایل و اطلاعات سازنده نمایش داده نمی‌شود؛ اطلاعات خصوصی سازنده افشا نمی‌شود.</footer>",
  ].join("");
}

export function buildAssistantRichHtml(answer) {
  const normalized = String(answer ?? "").slice(0, 3500);
  return "<p>" + escapeTelegramRichHtml(normalized).replace(/\r\n|\r|\n/g, "<br/>") + "</p>";
}

function formatRichDate(value) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return "ثبت نشده";
  return new Date(seconds * 1000).toISOString().replace("T", " ").replace(".000Z", " UTC").replace("Z", " UTC");
}
