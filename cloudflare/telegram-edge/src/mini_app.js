import { createFrasoPostDraftFromBridge, decryptConversationPayload, encryptConversationPayload, encryptNativeTaskPayload, decryptNativeTaskPayload, encryptNativeMemoryPayload, decryptNativeMemoryPayload, getFrasoPostDraftStatus, getMiniAppOwnerAssistantSettings, updateMiniAppOwnerAssistantSettings, runNativeMiniAppTool, PUBLIC_BOT_COMMANDS, OWNER_ONLY_BOT_COMMANDS } from "./native.js";
import { listRegisteredTools } from "./tool_registry.js";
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
<meta name="theme-color" content="#f6f5fb">
<meta name="color-scheme" content="light dark">
<title>DANIK | فضای شخصی</title>
<script src="https://telegram.org/js/telegram-web-app.js?65"></script>
<style>
:root{color-scheme:light dark;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#f6f5fb;color:#292642;--bg:#f6f5fb;--surface:#fff;--surface-soft:#f8f7fc;--surface-raised:#fff;--text:#292642;--muted:#6e6a83;--line:#e7e4f0;--accent:#8978e8;--accent-strong:#5f4fc2;--accent-soft:#f0edff;--danger:#b84c65;--ok:#287663;--shadow:0 18px 48px rgba(48,39,89,.075);--shadow-soft:0 7px 22px rgba(48,39,89,.045)}
:root[data-theme="dark"]{color-scheme:dark;background:#13121f;color:#f2efff;--bg:#13121f;--surface:#1c1b2c;--surface-soft:#222137;--surface-raised:#29273e;--text:#f2efff;--muted:#aaa6c1;--line:rgba(202,194,255,.14);--accent:#b3a5ff;--accent-strong:#d2c9ff;--accent-soft:rgba(179,165,255,.14);--danger:#ff9aab;--ok:#84d9c2;--shadow:0 20px 55px rgba(0,0,0,.28);--shadow-soft:0 8px 26px rgba(0,0,0,.18)}
*{box-sizing:border-box}
html{min-height:100%;background:var(--bg);scroll-behavior:smooth}
body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 92% -12%,color-mix(in srgb,var(--accent) 12%,transparent),transparent 38%),radial-gradient(ellipse at 0% 50%,color-mix(in srgb,var(--accent) 5%,transparent),transparent 34%),var(--bg);color:var(--text);padding:0 18px calc(30px + env(safe-area-inset-bottom))}
button,input,textarea{font:inherit}
button{cursor:pointer;touch-action:manipulation}
button:disabled{cursor:wait;opacity:.62}
button:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.app-shell{width:100%;max-width:1120px;margin:0 auto;padding:18px 0 34px}
.topbar{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:4px 2px 20px}
.brand{display:flex;align-items:center;gap:12px;min-width:0}
.brand-mark{width:47px;height:47px;flex:none;position:relative;display:grid;place-items:center;border-radius:16px;background:linear-gradient(145deg,#eee9ff 0%,#a89aff 58%,#6b5ad7 100%);box-shadow:0 10px 24px rgba(113,93,210,.22),inset 0 1px rgba(255,255,255,.7);border:1px solid rgba(255,255,255,.72);color:#281d54}
.brand-mark span{font-size:23px;font-weight:950;letter-spacing:-2px;transform:translateY(-1px)}
.brand-copy strong{display:block;font-size:17px;font-weight:900;letter-spacing:.5px}
.brand-copy small{display:block;color:var(--muted);font-size:11px;margin-top:3px}
.topbar-meta{display:flex;align-items:center;justify-content:flex-end;gap:9px;flex-wrap:wrap}
.status{display:inline-flex;align-items:center;gap:7px;min-height:33px;padding:7px 11px;border:1px solid color-mix(in srgb,var(--ok) 26%,var(--line));border-radius:999px;color:var(--ok);background:color-mix(in srgb,var(--ok) 7%,var(--surface));font-size:10px;font-weight:750;white-space:nowrap}
.status:before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;box-shadow:0 0 0 4px color-mix(in srgb,currentColor 13%,transparent)}
.topbar-action{display:inline-flex;align-items:center;gap:7px;min-height:36px;border:1px solid var(--line);border-radius:11px;padding:8px 11px;background:var(--surface);color:var(--muted);font-size:11px;font-weight:650}
.topbar-action:hover{border-color:var(--accent);color:var(--accent-strong)}
.hero{display:grid;grid-template-columns:minmax(0,1fr) 250px;align-items:center;gap:18px;position:relative;overflow:hidden;padding:28px 30px;border:1px solid color-mix(in srgb,var(--accent) 24%,var(--line));border-radius:27px;background:linear-gradient(112deg,color-mix(in srgb,var(--accent) 13%,var(--surface)),var(--surface) 72%);box-shadow:var(--shadow)}
:root[data-theme="dark"] .hero{background:linear-gradient(112deg,rgba(132,115,225,.20),var(--surface) 76%)}
.hero:after{content:"";position:absolute;width:220px;height:220px;border:1px solid color-mix(in srgb,var(--accent) 17%,transparent);border-radius:50%;inset-inline-end:-105px;top:-150px;box-shadow:0 0 0 25px color-mix(in srgb,var(--accent) 4%,transparent),0 0 0 52px color-mix(in srgb,var(--accent) 3%,transparent);pointer-events:none}
.hero-content{position:relative;z-index:1}
.eyebrow{display:flex;align-items:center;gap:8px;color:var(--accent-strong);font-size:10px;font-weight:850;letter-spacing:1.1px}
.eyebrow-dot{width:7px;height:7px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 5px color-mix(in srgb,var(--accent) 12%,transparent)}
h1{font-size:clamp(25px,4vw,36px);line-height:1.5;margin:12px 0 8px;letter-spacing:-.7px;font-weight:900}
h1 span{color:var(--accent-strong)}
.hero p{max-width:630px;color:var(--muted);font-size:13px;line-height:2;margin:0}
.hero-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:19px}
.hero-button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:43px;border-radius:12px;padding:10px 15px;font-size:11px;font-weight:800;transition:transform .16s,border-color .16s,background .16s}
.hero-button:active{transform:translateY(1px)}
.hero-button.primary{border:1px solid var(--accent);background:var(--accent);color:#211744;box-shadow:0 7px 18px color-mix(in srgb,var(--accent) 23%,transparent)}
.hero-button.secondary{border:1px solid var(--line);background:var(--surface);color:var(--text)}
.hero-art{position:relative;min-height:170px;display:grid;place-items:center}
.art-orbit{position:absolute;width:155px;height:155px;border:1px solid color-mix(in srgb,var(--accent) 24%,transparent);border-radius:50%;box-shadow:0 0 0 17px color-mix(in srgb,var(--accent) 4%,transparent),0 0 0 37px color-mix(in srgb,var(--accent) 3%,transparent)}
.art-core{position:relative;z-index:1;width:90px;height:90px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.5);border-radius:28px;background:linear-gradient(145deg,#eee9ff,#a89aff 58%,#6b5ad7);color:#281d54;font-size:38px;font-weight:950;box-shadow:0 18px 40px rgba(113,93,210,.24),inset 0 1px rgba(255,255,255,.8);transform:rotate(-7deg)}
.art-chip{position:absolute;z-index:2;display:flex;align-items:center;gap:7px;padding:8px 11px;border:1px solid var(--line);border-radius:12px;background:var(--surface);box-shadow:var(--shadow-soft);font-size:10px;font-weight:750;color:var(--text);white-space:nowrap}
.art-chip.one{top:12px;inset-inline-start:5px}.art-chip.two{bottom:13px;inset-inline-end:0}
.art-chip i{display:block;width:7px;height:7px;border-radius:50%;background:var(--accent)}
.metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:15px 0 19px}
.stat{display:flex;align-items:center;gap:12px;min-width:0;padding:15px 16px;border:1px solid var(--line);border-radius:17px;background:var(--surface);box-shadow:var(--shadow-soft)}
.stat-icon{width:39px;height:39px;flex:none;display:grid;place-items:center;border-radius:13px;background:var(--accent-soft);color:var(--accent-strong);font-size:17px;font-weight:900}
.stat b{display:block;font-size:23px;line-height:1.2;font-variant-numeric:tabular-nums;color:var(--text)}
.stat span{display:block;margin-top:4px;color:var(--muted);font-size:10px}
.workspace-grid{display:grid;grid-template-columns:210px minmax(0,1fr);align-items:start;gap:15px}
.sidebar{position:sticky;top:14px;padding:15px;border:1px solid var(--line);border-radius:20px;background:var(--surface);box-shadow:var(--shadow-soft)}
.sidebar-heading{padding:2px 7px 11px;color:var(--muted);font-size:10px;font-weight:850;letter-spacing:.6px}
nav{display:grid;gap:5px}
nav button{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;border:1px solid transparent;border-radius:12px;padding:9px 10px;background:transparent;color:var(--muted);text-align:right;font-size:11px;font-weight:700;transition:background .16s,border-color .16s,color .16s}
.nav-icon{width:27px;height:27px;flex:none;display:grid;place-items:center;border:1px solid var(--line);border-radius:9px;background:var(--surface-soft);color:var(--muted);font-size:13px}
nav button:hover{background:var(--surface-soft);color:var(--text)}
nav button[aria-selected="true"]{background:var(--accent-soft);border-color:color-mix(in srgb,var(--accent) 22%,transparent);color:var(--accent-strong)}
nav button[aria-selected="true"] .nav-icon{border-color:color-mix(in srgb,var(--accent) 24%,transparent);background:var(--surface);color:var(--accent-strong)}
.sidebar-footer{display:flex;align-items:flex-start;gap:9px;margin-top:16px;padding:12px 9px;border-top:1px solid var(--line);color:var(--muted);font-size:10px;line-height:1.9}
.sidebar-footer .shield{flex:none;color:var(--accent-strong);font-size:16px}
.content-area{min-width:0}
.panel{display:none;min-width:0;border:1px solid var(--line);border-radius:21px;padding:20px;background:var(--surface);box-shadow:var(--shadow)}
.panel.active{display:block;animation:panel-in .2s ease-out}
@keyframes panel-in{from{opacity:.55;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}
.panel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:17px}
.panel-kicker{display:block;margin-bottom:5px;color:var(--accent-strong);font-size:9px;font-weight:850;letter-spacing:1px}
h2{font-size:18px;line-height:1.5;margin:0;letter-spacing:-.25px}
.panel-head p{font-size:11px;color:var(--muted);margin:5px 0 0;line-height:1.85}
.panel-badge{flex:none;border:1px solid var(--line);border-radius:999px;padding:6px 9px;color:var(--muted);font-size:9px;font-weight:700}
.overview-grid{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(220px,.7fr);gap:13px;align-items:start}
.overview-main,.overview-side{min-width:0}
.section-caption{margin:0 2px 10px;color:var(--muted);font-size:10px;font-weight:750}
.surface-card{border:1px solid var(--line);border-radius:16px;padding:14px;background:var(--surface-soft)}
.connection-card{margin-bottom:11px}
.connection-card h3,.trust-card h3{margin:0 0 9px;font-size:12px}
#bridge-health{border:0;background:transparent;padding:0;box-shadow:none}
#bridge-health .item-main{font-weight:750}
.trust-card{background:linear-gradient(135deg,var(--accent-soft),var(--surface-soft));border-color:color-mix(in srgb,var(--accent) 20%,var(--line))}
.trust-card p{color:var(--muted);font-size:10px;line-height:1.9;margin:0}
.notice{font-size:10px;color:var(--muted);line-height:1.9;margin:12px 2px 0}
.items{display:grid;gap:9px;min-width:0}
.item{border:1px solid var(--line);background:var(--surface-soft);border-radius:15px;padding:13px;min-width:0}
.item-main{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.9;font-size:12px}
.item-meta{display:flex;align-items:center;justify-content:space-between;gap:9px;color:var(--muted);font-size:9px;margin-top:8px;flex-wrap:wrap}
.item-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
.empty{padding:22px 16px;text-align:center;border:1px dashed color-mix(in srgb,var(--accent) 32%,var(--line));color:var(--muted);border-radius:15px;font-size:11px;line-height:2;background:color-mix(in srgb,var(--accent) 3%,var(--surface))}
.entry-form{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:9px;margin-bottom:15px;padding:13px;border:1px solid var(--line);border-radius:16px;background:var(--surface-soft)}
.entry-form label{grid-column:1/-1;font-size:10px;color:var(--muted);font-weight:750}
.entry-form input,.entry-form textarea{grid-column:1/-1}
.entry-form input,.entry-form textarea{width:100%;min-width:0;border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:11px;padding:12px;outline:none;min-height:45px}
.entry-form input:focus,.entry-form textarea:focus{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 15%,transparent)}
.entry-form textarea{min-height:100px;resize:vertical;line-height:1.85}
.primary,.secondary{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:40px;border-radius:11px;padding:10px 14px;font-size:10px;font-weight:800}
.primary{border:1px solid var(--accent);background:var(--accent);color:#211744}
.secondary{border:1px solid var(--line);background:var(--surface);color:var(--text)}
.secondary:hover{border-color:var(--accent);color:var(--accent-strong)}
.danger{border-color:color-mix(in srgb,var(--danger) 35%,transparent);color:var(--danger);background:color-mix(in srgb,var(--danger) 7%,var(--surface))}

.reminder-form{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);align-items:end;gap:11px}
.reminder-field{display:grid;gap:6px;min-width:0}
.reminder-field label{font-size:10px;color:var(--muted);font-weight:750}
.reminder-field input{width:100%;min-width:0;min-height:43px;border:1px solid var(--line);border-radius:11px;padding:10px 12px;background:var(--surface);color:var(--text);font:inherit;font-size:11px}
.reminder-field input:focus{border-color:var(--accent);outline:2px solid color-mix(in srgb,var(--accent) 25%,transparent);outline-offset:1px}
.reminder-form-actions{grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap}
.reminder-toolbar{display:grid;gap:8px;margin-bottom:12px}
.reminder-toolbar input{width:100%;min-height:43px;border:1px solid var(--line);border-radius:11px;padding:10px 12px;background:var(--surface-soft);color:var(--text);font:inherit;font-size:11px}
.reminder-summary{color:var(--muted);font-size:10px;padding:0 2px}
.reminder-card-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
.reminder-card-actions .secondary{min-height:34px;padding:7px 10px}
.reminder-snooze-label{font-size:9px;color:var(--muted);margin:8px 0 0}
\n.reminder-form{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);align-items:end;gap:11px}
.reminder-form button{align-self:flex-start}

.task-form{display:grid;grid-template-columns:1fr;gap:12px;align-items:stretch}
.task-field{display:grid;gap:6px;min-width:0}
.task-field label{font-size:10px;color:var(--muted);font-weight:750}
.task-field input,.task-field select,.task-toolbar input,.task-toolbar select{width:100%;min-width:0;min-height:43px;border:1px solid var(--line);border-radius:11px;padding:10px 12px;background:var(--surface);color:var(--text);font:inherit;font-size:11px}
.task-field input:focus,.task-field select:focus,.task-toolbar input:focus,.task-toolbar select:focus{border-color:var(--accent);outline:2px solid color-mix(in srgb,var(--accent) 25%,transparent);outline-offset:1px}
.task-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.task-form-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.task-toolbar{display:grid;grid-template-columns:minmax(0,1fr) 170px;gap:8px;margin:0 0 12px}
.task-summary{grid-column:1/-1;color:var(--muted);font-size:10px;padding:0 2px}
.task-card-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.task-badges{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.task-pill{display:inline-flex;align-items:center;min-height:23px;border:1px solid var(--line);border-radius:999px;padding:3px 8px;color:var(--muted);background:var(--surface);font-size:9px;font-weight:750}
.task-pill.high{border-color:color-mix(in srgb,var(--danger) 38%,var(--line));color:var(--danger);background:color-mix(in srgb,var(--danger) 7%,var(--surface))}
.task-pill.low{color:var(--muted)}
.task-pill.done{border-color:color-mix(in srgb,var(--ok) 35%,var(--line));color:var(--ok)}
.task-due{font-size:10px;color:var(--muted);margin-top:7px}
.task-due.overdue{color:var(--danger);font-weight:800}
.task-card-title{margin-top:8px}
.task-card-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
.task-card-actions .secondary{min-height:34px;padding:7px 10px}
\n.command-toolbar{display:grid;gap:10px;margin-bottom:13px}
.command-toolbar input{width:100%;border:1px solid var(--line);background:var(--surface-soft);color:var(--text);border-radius:12px;padding:12px;min-height:44px}
.command-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.command-card{min-width:0;border:1px solid var(--line);background:var(--surface-soft);border-radius:15px;padding:13px;transition:border-color .15s,transform .15s}
.command-card:hover{border-color:color-mix(in srgb,var(--accent) 44%,var(--line));transform:translateY(-1px)}
.command-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.command-name{direction:ltr;unicode-bidi:isolate;color:var(--accent-strong);font-size:12px;font-weight:900}
.command-scope{font-size:9px;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:4px 7px;white-space:nowrap}
.command-description{font-size:10px;line-height:1.85;color:var(--muted);margin-top:8px;min-height:36px}
.command-actions{display:flex;justify-content:flex-start;margin-top:8px}
.command-toolbar .item-meta{margin:0}
.filter-note{color:var(--muted);font-size:10px;line-height:1.8}

.settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;align-items:start}
.settings-card{display:grid;gap:10px;min-width:0}
.settings-card h3,.tool-card h3{margin:0;font-size:13px;font-weight:850}
.settings-card>label,.tool-card label,.session-create label{display:block;color:var(--muted);font-size:10px;font-weight:750}
.settings-control,.session-create input,.tool-card input,.tool-card textarea,.tool-card select{width:100%;min-width:0;min-height:43px;border:1px solid var(--line);border-radius:11px;padding:10px 12px;background:var(--surface);color:var(--text);font:inherit;font-size:11px}
.settings-control:focus,.session-create input:focus,.tool-card input:focus,.tool-card textarea:focus,.tool-card select:focus{outline:2px solid color-mix(in srgb,var(--accent) 45%,transparent);outline-offset:1px}
.session-card{grid-column:1/-1}
.session-create{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end}
.session-create label{grid-column:1/-1}
.session-list{display:grid;gap:8px;margin-top:3px}.session-rename{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px;align-items:center;width:100%}.session-rename input{min-width:0}
.session-item{display:flex;align-items:center;justify-content:space-between;gap:10px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--surface)}
.session-item.active{border-color:color-mix(in srgb,var(--accent) 45%,var(--line));background:var(--accent-soft)}
.session-copy{min-width:0;display:grid;gap:3px}
.session-copy b{font-size:11px;overflow-wrap:anywhere}
.session-copy small{color:var(--muted);font-size:9px}

.memory-form{display:grid;grid-template-columns:1fr;gap:11px}
.memory-field{display:grid;gap:6px;min-width:0}
.memory-field label{font-size:10px;color:var(--muted);font-weight:750}
.memory-field textarea,.memory-field select,.memory-toolbar input,.memory-toolbar select{width:100%;min-width:0;border:1px solid var(--line);border-radius:11px;padding:11px 12px;background:var(--surface);color:var(--text);font:inherit;font-size:11px}
.memory-field textarea{min-height:110px;resize:vertical;line-height:1.9}
.memory-field textarea:focus,.memory-field select:focus,.memory-toolbar input:focus,.memory-toolbar select:focus{border-color:var(--accent);outline:2px solid color-mix(in srgb,var(--accent) 25%,transparent);outline-offset:1px}
.memory-fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;align-items:end}
.memory-pin-control{display:flex;align-items:center;gap:8px;min-height:42px;padding:9px 11px;border:1px solid var(--line);border-radius:11px;background:var(--surface);color:var(--muted);font-size:10px;line-height:1.7}
.memory-pin-control input{accent-color:var(--accent);width:16px;height:16px}
.memory-form-actions{display:flex;gap:8px;flex-wrap:wrap}
.memory-toolbar{display:grid;grid-template-columns:minmax(0,1fr) 170px;gap:8px;margin-bottom:12px}
.memory-summary{grid-column:1/-1;color:var(--muted);font-size:10px;padding:0 2px}
.memory-badges{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px}
.memory-pill{display:inline-flex;align-items:center;min-height:23px;border:1px solid var(--line);border-radius:999px;padding:3px 8px;color:var(--muted);background:var(--surface);font-size:9px;font-weight:750}
.memory-pill.pinned{border-color:color-mix(in srgb,var(--accent) 35%,var(--line));color:var(--accent-strong);background:var(--accent-soft)}
.memory-card-content{white-space:pre-wrap;overflow-wrap:anywhere}
.memory-card-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
.memory-card-actions .secondary{min-height:34px;padding:7px 10px}
\n.session-item .secondary{flex:none}
.tool-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;align-items:start}
.tool-card{display:grid;gap:9px;min-width:0;border:1px solid var(--line);border-radius:16px;padding:14px;background:var(--surface-soft)}
.tool-card p{color:var(--muted);font-size:10px;line-height:1.8;margin:0}
.tool-card textarea{min-height:92px;resize:vertical;line-height:1.8}
.tool-output{min-height:48px;max-height:230px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;border:1px solid var(--line);border-radius:11px;padding:10px;margin:0;background:var(--surface);color:var(--text);font:10px/1.9 ui-monospace,SFMono-Regular,Consolas,monospace}

#fraso-form{display:grid;gap:10px}
#fraso-form label{font-size:10px;color:var(--muted);font-weight:750}
#fraso-text{width:100%;min-height:180px;border:1px solid var(--line);background:var(--surface-soft);color:var(--text);border-radius:13px;padding:13px;resize:vertical;line-height:1.9;outline:none}
#fraso-text:focus{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 15%,transparent)}
#fraso-status{margin-top:13px}
.toast{position:fixed;inset-inline:16px;bottom:calc(18px + env(safe-area-inset-bottom));max-width:640px;margin:auto;background:var(--surface-raised);border:1px solid var(--accent);color:var(--text);border-radius:13px;padding:12px 14px;box-shadow:0 12px 38px rgba(0,0,0,.2);font-size:11px;display:none;z-index:20}
footer{text-align:center;color:var(--muted);font-size:9px;line-height:1.9;padding:18px 8px 5px}
[hidden]{display:none!important}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
@media(max-width:820px){body{padding-left:14px;padding-right:14px}.app-shell{padding-top:13px}.workspace-grid{grid-template-columns:1fr}.sidebar{position:static;padding:11px}.sidebar-heading{padding:1px 5px 8px}nav{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}nav button{justify-content:flex-start;min-height:40px;padding:7px 8px;font-size:10px}.nav-icon{width:25px;height:25px}.sidebar-footer{display:none}.overview-grid{grid-template-columns:minmax(0,1fr) minmax(190px,.75fr)}}
@media(max-width:620px){.settings-grid,.tool-grid{grid-template-columns:1fr}.session-card{grid-column:auto}.task-fields{grid-template-columns:1fr}.task-toolbar{grid-template-columns:minmax(0,1fr)}.memory-fields,.memory-toolbar{grid-template-columns:1fr}.reminder-form{grid-template-columns:1fr}.reminder-form-actions{grid-column:auto}.hero{grid-template-columns:minmax(0,1fr);padding:22px 20px}.hero-art{display:none}.metrics{gap:7px}.stat{gap:8px;padding:12px 9px}.stat-icon{width:30px;height:30px;border-radius:10px;font-size:14px}.stat b{font-size:20px}.stat span{font-size:9px}.overview-grid{grid-template-columns:1fr}.overview-side{display:grid;grid-template-columns:1fr 1fr;gap:9px}.connection-card{margin:0}.panel{padding:15px}.panel-badge{display:none}.command-list{grid-template-columns:1fr}}
@media(max-width:430px){body{padding-left:11px;padding-right:11px}.topbar{align-items:flex-start}.topbar-meta{gap:6px}.topbar-action{padding:7px 8px;font-size:9px}.brand-mark{width:42px;height:42px}.brand-copy strong{font-size:15px}.brand-copy small{font-size:9px}.status{font-size:9px;padding:6px 8px}.hero{padding:20px 16px}.hero p{font-size:11px}.hero-button{flex:1;padding:9px 10px}nav{grid-template-columns:repeat(3,minmax(0,1fr))}nav button{flex-direction:column;justify-content:center;gap:3px;min-height:56px;padding:5px 3px;font-size:9px}.nav-icon{border:0;background:transparent;width:auto;height:auto;font-size:15px}.stat{flex-direction:column;align-items:flex-start;gap:7px}.stat b{font-size:19px}.item{padding:11px}.entry-form{padding:11px}}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
</style>
</head>
<body>
<main class="app-shell">
<header class="topbar">
  <div class="brand"><div class="brand-mark" aria-hidden="true"><span>D</span></div><div class="brand-copy"><strong>DANIK</strong><small>فضای شخصی و مدیریت روزمره</small></div></div>
  <div class="topbar-meta"><span class="status" id="connection" role="status">در حال اتصال</span><button class="topbar-action" id="refresh-workspace" type="button"><span aria-hidden="true">↻</span><span>تازه‌سازی</span></button><button class="topbar-action" id="close-mini-app" type="button"><span aria-hidden="true">↙</span><span>بازگشت به گفت‌وگو</span></button></div>
</header>
<section class="hero">
  <div class="hero-content">
    <div class="eyebrow"><span class="eyebrow-dot"></span>DANIK · PERSONAL WORKSPACE</div>
    <h1>فضای شخصی تو، <span>مرتب و متمرکز.</span></h1>
    <p>کارها را پیگیری کن، یادداشت‌های مهم را نگه دار و برای زمان مناسب یادآور بساز. هر بخش برای یک کار مشخص طراحی شده تا سریع‌تر به نتیجه برسی.</p>
    <div class="hero-actions"><button class="hero-button primary" type="button" data-open-tab="tasks"><span aria-hidden="true">＋</span>ثبت یک کار جدید</button><button class="hero-button secondary" type="button" data-open-tab="reminders"><span aria-hidden="true">◷</span>ساخت یادآور</button></div>
  </div>
  <div class="hero-art" aria-hidden="true"><div class="art-orbit"></div><div class="art-core">D</div><div class="art-chip one"><i></i>فضای خصوصی</div><div class="art-chip two"><i></i>رمزگذاری داده‌ها</div></div>
</section>
<section class="metrics" aria-label="خلاصه فضای شخصی">
  <div class="stat"><div class="stat-icon" aria-hidden="true">✓</div><div><b id="task-count">—</b><span>کار باز</span></div></div>
  <div class="stat"><div class="stat-icon" aria-hidden="true">▤</div><div><b id="memory-count">—</b><span>یادداشت ذخیره‌شده</span></div></div>
  <div class="stat"><div class="stat-icon" aria-hidden="true">◷</div><div><b id="reminder-count">—</b><span>یادآور فعال</span></div></div>
</section>
<div class="workspace-grid">
  <aside class="sidebar">
    <div class="sidebar-heading">فضای کاری</div>
    <nav role="tablist" aria-label="بخش‌های برنامه">
      <button id="tab-overview" type="button" role="tab" data-tab="overview" aria-controls="panel-overview" aria-selected="true" tabindex="0"><span class="nav-icon" aria-hidden="true">⌂</span><span>نمای کلی</span></button>
      <button id="tab-tasks" type="button" role="tab" data-tab="tasks" aria-controls="panel-tasks" aria-selected="false" tabindex="-1"><span class="nav-icon" aria-hidden="true">✓</span><span>کارها</span></button>
      <button id="tab-memories" type="button" role="tab" data-tab="memories" aria-controls="panel-memories" aria-selected="false" tabindex="-1"><span class="nav-icon" aria-hidden="true">▤</span><span>یادداشت‌ها</span></button>
      <button id="tab-reminders" type="button" role="tab" data-tab="reminders" aria-controls="panel-reminders" aria-selected="false" tabindex="-1"><span class="nav-icon" aria-hidden="true">◷</span><span>یادآورها</span></button>
      <button id="tab-assistant" type="button" role="tab" data-tab="assistant" aria-controls="panel-assistant" aria-selected="false" tabindex="-1"><span class="nav-icon" aria-hidden="true">✧</span><span>دستیار هوشمند</span></button>
      <button id="tab-tools" type="button" role="tab" data-tab="tools" aria-controls="panel-tools" aria-selected="false" tabindex="-1"><span class="nav-icon" aria-hidden="true">⌘</span><span>ابزارها</span></button>
      <button id="tab-commands" type="button" role="tab" data-tab="commands" aria-controls="panel-commands" aria-selected="false" tabindex="-1"><span class="nav-icon" aria-hidden="true">⌘</span><span>فرمان‌ها</span></button>
      <button id="tab-fraso" type="button" role="tab" data-tab="fraso" aria-controls="panel-fraso" aria-selected="false" tabindex="-1"><span class="nav-icon" aria-hidden="true">✦</span><span>استودیوی فراسو</span></button>
    </nav>
    <div class="sidebar-footer"><span class="shield" aria-hidden="true">◈</span><span>این فضا فقط برای حساب مالک در دسترس است. داده‌های شخصی پیش از ذخیره‌سازی رمزگذاری می‌شوند.</span></div>
  </aside>
  <div class="content-area">
    <section class="panel active" id="panel-overview" role="tabpanel" aria-labelledby="tab-overview">
      <div class="panel-head"><div><span class="panel-kicker">OVERVIEW</span><h2>نگاهی به فضای شخصی</h2><p>وضعیت کارها و تازه‌ترین موارد ثبت‌شده را اینجا می‌بینی.</p></div><span class="panel-badge">PRIVATE WORKSPACE</span></div>
      <div class="overview-grid">
        <div class="overview-main"><div class="section-caption">آخرین فعالیت‌ها</div><div class="items" id="recent-items"><div class="empty">برای دریافت اطلاعات، برنامه را از دکمهٔ Open App در تلگرام باز کن.</div></div></div>
        <aside class="overview-side">
          <div class="surface-card connection-card"><h3>وضعیت اتصال‌ها</h3><div class="item" id="bridge-health"><div class="item-main">وضعیت اتصال ابزارهای محلی در حال بررسی است…</div><div class="item-meta"><span>آخرین وضعیت ارتباط در همین‌جا نمایش داده می‌شود.</span></div></div></div>
          <div class="surface-card trust-card"><h3>حریم خصوصی</h3><p>این بخش به نشست معتبر تلگرام و دسترسی مالک وابسته است. متن کارها، یادداشت‌ها و یادآورها پیش از ذخیره‌سازی رمزگذاری می‌شود.</p></div>
        </aside>
      </div>
    </section>
    <section class="panel" id="panel-tasks" role="tabpanel" aria-label="مدیریت کارهای شخصی">
      <div class="panel-head"><div><span class="panel-kicker">TASK PLANNER</span><h2>مدیریت کارها</h2><p>کارها را دسته‌بندی و اولویت‌بندی کن، برایشان موعد بگذار و پیشرفت را پیگیری کن.</p></div><span class="panel-badge" id="task-open-badge">— کار باز</span></div>
      <form class="entry-form task-form" id="task-form">
        <div class="task-field task-field-wide"><label for="task-title">عنوان کار</label><input id="task-title" name="title" maxlength="500" required placeholder="مثلاً تکمیل تمرین‌های پایتون"></div>
        <div class="task-fields">
          <div class="task-field"><label for="task-priority">اولویت</label><select id="task-priority" name="priority"><option value="normal">معمولی</option><option value="high">مهم</option><option value="low">کم‌اهمیت</option></select></div>
          <div class="task-field"><label for="task-category">دسته‌بندی</label><select id="task-category" name="category"><option value="study">درس و یادگیری</option><option value="project">پروژه</option><option value="work">کار</option><option value="personal">شخصی</option><option value="other">متفرقه</option></select></div>
          <div class="task-field"><label for="task-due">موعد انجام · اختیاری</label><input id="task-due" name="due_at" type="datetime-local"></div>
        </div>
        <div class="task-form-actions"><button class="primary" id="task-form-submit" type="submit">＋ ثبت کار</button><button class="secondary" id="task-cancel-edit" type="button" hidden>لغو ویرایش</button></div>
      </form>
      <div class="task-toolbar">
        <input id="task-search" type="search" maxlength="100" placeholder="جست‌وجو در عنوان کارها…" aria-label="جست‌وجوی کارها">
        <select id="task-filter" aria-label="فیلتر وضعیت کارها"><option value="open">کارهای باز</option><option value="all">همهٔ کارها</option><option value="overdue">عقب‌افتاده</option><option value="done">تکمیل‌شده</option></select>
        <span class="task-summary" id="task-summary">در حال دریافت کارها…</span>
      </div>
      <div class="items" id="task-list"><div class="empty">هنوز کاری ثبت نشده است.</div></div>
    </section>
    <section class="panel" id="panel-memories" role="tabpanel" aria-label="مدیریت یادداشت‌های شخصی">
      <div class="panel-head"><div><span class="panel-kicker">PRIVATE KNOWLEDGE</span><h2>مدیریت یادداشت‌ها</h2><p>یادداشت‌ها را دسته‌بندی، جست‌وجو و سنجاق کن تا موارد مهم در حافظهٔ دستیار هم اولویت بگیرند.</p></div><span class="panel-badge" id="memory-count-badge">— یادداشت</span></div>
      <form class="entry-form memory-form" id="memory-form">
        <div class="memory-field"><label for="memory-content">متن یادداشت</label><textarea id="memory-content" name="content" maxlength="1200" required placeholder="یک نکته یا اطلاعات مهم…"></textarea></div>
        <div class="memory-fields">
          <div class="memory-field"><label for="memory-category">دسته‌بندی</label><select id="memory-category" name="category"><option value="other">متفرقه</option><option value="personal">شخصی</option><option value="study">درس و یادگیری</option><option value="project">پروژه</option><option value="preference">ترجیحات</option><option value="idea">ایده</option></select></div>
          <label class="memory-pin-control"><input id="memory-pinned" type="checkbox"> سنجاق برای اولویت در حافظهٔ دستیار</label>
        </div>
        <div class="memory-form-actions"><button class="primary" id="memory-form-submit" type="submit">ذخیره یادداشت</button><button class="secondary" id="memory-cancel-edit" type="button" hidden>لغو ویرایش</button></div>
      </form>
      <div class="memory-toolbar">
        <input id="memory-search" type="search" maxlength="100" placeholder="جست‌وجو در یادداشت‌ها…" aria-label="جست‌وجوی یادداشت‌ها">
        <select id="memory-filter" aria-label="فیلتر دسته‌بندی"><option value="all">همهٔ دسته‌ها</option><option value="personal">شخصی</option><option value="study">درس و یادگیری</option><option value="project">پروژه</option><option value="preference">ترجیحات</option><option value="idea">ایده</option><option value="other">متفرقه</option></select>
        <span class="memory-summary" id="memory-summary">در حال دریافت یادداشت‌ها…</span>
      </div>
      <div class="items" id="memory-list"><div class="empty">هنوز یادداشتی ذخیره نشده است.</div></div>
    </section>
    <section class="panel" id="panel-reminders" role="tabpanel" aria-label="مدیریت یادآورها">
      <div class="panel-head"><div><span class="panel-kicker">REMINDER MANAGER</span><h2>مدیریت یادآورها</h2><p>یادآورها را جست‌وجو، ویرایش یا با یک لمس به زمان دیگری منتقل کن.</p></div><span class="panel-badge" id="reminder-active-badge">— فعال</span></div>
      <form class="entry-form reminder-form" id="reminder-form">
        <div class="reminder-field"><label for="reminder-content">متن یادآور</label><input id="reminder-content" name="content" maxlength="500" required placeholder="مثلاً مرور درس شبکه"></div>
        <div class="reminder-field"><label for="reminder-date">زمان یادآوری · منطقه زمانی دستگاه</label><input id="reminder-date" name="due_at" type="datetime-local" required></div>
        <div class="reminder-form-actions"><button class="primary" id="reminder-form-submit" type="submit">◷ ساخت یادآور</button><button class="secondary" id="reminder-cancel-edit" type="button" hidden>لغو ویرایش</button></div>
      </form>
      <div class="reminder-toolbar"><input id="reminder-search" type="search" maxlength="100" placeholder="جست‌وجوی متن یادآورها…" aria-label="جست‌وجوی یادآورها"><span class="reminder-summary" id="reminder-summary">در حال دریافت یادآورها…</span></div>
      <div class="items" id="reminder-list"><div class="empty">یادآور فعالی وجود ندارد.</div></div>
    </section>
    <section class="panel" id="panel-fraso" role="tabpanel" aria-label="استودیوی انتشار فراسو">
      <div class="panel-head"><div><span class="panel-kicker">FARASOO STUDIO</span><h2>استودیوی انتشار فراسو</h2><p>متن پست را آماده کن؛ تأیید نهایی انتشار در گفت‌وگوی خصوصی تلگرام انجام می‌شود.</p></div></div>
      <form class="entry-form" id="fraso-form"><label for="fraso-text">متن پست کانال</label><textarea id="fraso-text" name="text" maxlength="3800" required placeholder="متن پست فراسو را اینجا بنویس…"></textarea><div class="item-meta"><span id="fraso-character-count">۰ / ۳۸۰۰</span><span>حداکثر ۳۸۰۰ نویسه</span></div><button class="primary" id="fraso-submit" type="submit">ساخت پیش‌نویس و درخواست تأیید</button></form>
      <article class="item" id="fraso-status" aria-live="polite"><div class="item-main">هنوز پیش‌نویسی ساخته نشده است.</div><div class="item-meta"><span>انتشار مستقیم از این صفحه انجام نمی‌شود.</span></div></article>
      <div class="item-actions"><button class="secondary" id="refresh-fraso-status" type="button" disabled>به‌روزرسانی وضعیت</button></div>
      <p class="notice">پس از ساخت پیش‌نویس، ربات یک پیام خصوصی شامل پیش‌نمایش و دکمه‌های «تأیید و انتشار» و «لغو» می‌فرستد. تا وقتی تأیید نکنی، چیزی در کانال منتشر نمی‌شود.</p>
    </section>
    <section class="panel" id="panel-assistant" role="tabpanel" aria-label="مرکز تنظیمات دستیار">
      <div class="panel-head"><div><span class="panel-kicker">AI CONTROL CENTER</span><h2>مرکز تنظیمات دستیار</h2><p>مدل مجاز، سبک پاسخ‌گویی و نشست‌های گفت‌وگو را همین‌جا مدیریت کن.</p></div><span class="panel-badge">OWNER ONLY</span></div>
      <div class="settings-grid">
        <article class="surface-card settings-card">
          <h3>مدل هوش مصنوعی</h3>
          <label for="assistant-model">مدل فعال</label>
          <select class="settings-control" id="assistant-model"><option value="">در حال دریافت مدل‌ها…</option></select>
          <button class="primary" id="assistant-save-model" type="button">ذخیره مدل</button>
          <p class="notice">فقط مدل‌هایی که برای این محیط مجاز شده‌اند نمایش داده می‌شوند.</p>
        </article>
        <article class="surface-card settings-card">
          <h3>سبک پاسخ‌گویی</h3>
          <label for="assistant-style">سبک موردنظر</label>
          <select class="settings-control" id="assistant-style">
            <option value="balanced">متعادل</option>
            <option value="concise">کوتاه و مستقیم</option>
            <option value="technical">فنی و تخصصی</option>
          </select>
          <button class="primary" id="assistant-save-style" type="button">ذخیره سبک</button>
          <p class="notice">این تنظیم روی پاسخ‌های بعدی دستیار اعمال می‌شود.</p>
        </article>
        <article class="surface-card settings-card session-card">
          <h3>نشست‌های گفت‌وگو</h3>
          <p class="notice">برای موضوع‌های جداگانه، نشست مستقل بساز و بین آن‌ها جابه‌جا شو.</p>
          <form id="assistant-session-form" class="session-create">
            <label for="assistant-session-name">نام نشست جدید</label>
            <input id="assistant-session-name" maxlength="48" required placeholder="مثلاً پژوهش هوش مصنوعی">
            <button class="primary" type="submit">＋ ساخت و فعال‌سازی</button>
          </form>
          <div class="session-list" id="assistant-session-list"><div class="empty">نشست‌ها هنوز دریافت نشده‌اند.</div></div>
        </article>
      </div>
      <p class="notice">حذف نشست و تاریخچه از این پنل ارائه نمی‌شود تا پاک‌شدن اطلاعات به‌صورت ناخواسته اتفاق نیفتد.</p>
    </section>
    <section class="panel" id="panel-tools" role="tabpanel" aria-label="مرکز ابزارهای کاربردی">
      <div class="panel-head"><div><span class="panel-kicker">TOOL WORKSPACE</span><h2>مرکز ابزارهای کاربردی</h2><p>ابزارهای امن و محدود را اجرا کن و نتیجه را همین‌جا ببین؛ نیازی به حفظ فرمان‌ها نیست.</p></div><span class="panel-badge">AUDITED TOOLS</span></div>
      <div class="tool-grid">
        <form class="tool-card" data-tool-form="calculator.evaluate" data-output="calculator-output">
          <h3>ماشین‌حساب امن</h3><p>عبارت ریاضی ساده با پرانتز و چهار عمل اصلی.</p>
          <label for="calculator-expression">عبارت</label>
          <input id="calculator-expression" maxlength="160" required placeholder="12 * (3 + 4)">
          <button class="primary" type="submit">محاسبه</button>
          <pre class="tool-output" id="calculator-output" aria-live="polite">نتیجه اینجا نمایش داده می‌شود.</pre>
        </form>
        <form class="tool-card" data-tool-form="text.count" data-output="textstats-output">
          <h3>تحلیل ساختاری متن</h3><p>شمارش نویسه، واژه و خط؛ متن به سرویس بیرونی ارسال نمی‌شود.</p>
          <label for="textstats-input">متن</label>
          <textarea id="textstats-input" maxlength="1800" required placeholder="متن موردنظر را وارد کن…"></textarea>
          <button class="primary" type="submit">تحلیل متن</button>
          <pre class="tool-output" id="textstats-output" aria-live="polite">گزارش متن اینجا نمایش داده می‌شود.</pre>
        </form>
        <form class="tool-card" data-tool-form="json.validate" data-output="json-output">
          <h3>اعتبارسنج JSON</h3><p>ساختار JSON بررسی می‌شود؛ محتوا اجرا نمی‌شود.</p>
          <label for="json-input">محتوای JSON</label>
          <textarea id="json-input" maxlength="3000" required placeholder='{"name":"DANIK","active":true}'></textarea>
          <button class="primary" type="submit">بررسی JSON</button>
          <pre class="tool-output" id="json-output" aria-live="polite">نتیجه اعتبارسنجی اینجا نمایش داده می‌شود.</pre>
        </form>
        <form class="tool-card" data-tool-form="wikipedia.curated_lookup" data-output="research-output">
          <h3>پژوهش مقدماتی</h3><p>بازیابی فقط‌خواندنی از فهرست موضوع‌های آموزشی منتخب.</p>
          <label for="research-language">زبان منبع</label>
          <select id="research-language">
            <option value="fa">فارسی</option><option value="en">English</option><option value="de">Deutsch</option><option value="fr">Français</option><option value="es">Español</option>
          </select>
          <label for="research-topic">موضوع</label>
          <select id="research-topic">
            <option value="python">پایتون</option><option value="software_engineering">مهندسی نرم‌افزار</option><option value="artificial_intelligence">هوش مصنوعی</option><option value="machine_learning">یادگیری ماشین</option><option value="computer_networking">شبکه‌های کامپیوتری</option><option value="linux">لینوکس</option><option value="mathematics">ریاضیات</option><option value="astronomy">نجوم</option><option value="geography">جغرافیا</option><option value="technical_english">زبان انگلیسی</option>
          </select>
          <button class="primary" type="submit">جست‌وجوی موضوع</button>
          <pre class="tool-output" id="research-output" aria-live="polite">نتیجه همراه با پیوند منبع اینجا نمایش داده می‌شود.</pre>
        </form>
      </div>
      <p class="notice" id="tools-registry-count">در حال بررسی رجیستری ابزارها…</p><p class="notice">ماشین‌حساب، تحلیل متن و اعتبارسنج JSON محلی و قطعی‌اند. پژوهش از یک فهرست محدود ویکی‌پدیا بازیابی می‌شود و به‌تنهایی راستی‌آزمایی علمی محسوب نمی‌شود.</p>
    </section>
    <section class="panel" id="panel-commands" role="tabpanel" aria-label="فرمان‌های ربات">
      <div class="panel-head"><div><span class="panel-kicker">COMMAND DIRECTORY</span><h2>راهنمای فرمان‌ها</h2><p>فهرست کامل فرمان‌های مجاز را جست‌وجو کن؛ برای اجرا، فرمان را در گفت‌وگوی تلگرام بفرست.</p></div></div>
      <div class="command-toolbar"><input id="command-search" type="search" maxlength="80" placeholder="جست‌وجوی نام یا توضیح فرمان…" aria-label="جست‌وجوی فرمان‌ها"><div class="item-meta"><span id="commands-count">در حال دریافت فهرست…</span><span class="filter-note">فهرست بر اساس سطح دسترسی حساب نمایش داده می‌شود.</span></div></div>
      <div class="command-list" id="command-list"><div class="empty">برای دریافت فهرست فرمان‌ها، برنامه را از داخل تلگرام باز کن.</div></div>
      <p class="notice">فرمان‌های مالک فقط پس از اعتبارسنجی نشست رسمی تلگرام به این صفحه تحویل داده می‌شوند. پنهان‌بودن یک فرمان در منوی تلگرام به معنی حذف قابلیت آن نیست؛ فهرست کامل از همین بخش قابل جست‌وجو است.</p>
    </section>
  </div>
</div>
<footer>داده‌های خصوصی با نشست تأییدشده تلگرام و دسترسی مالک کنترل می‌شوند. از اشتراک‌گذاری این صفحه یا حساب تلگرام خودداری کن.</footer>
</main>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script>
(function(){
"use strict";
var tg=window.Telegram&&window.Telegram.WebApp;
var initData=tg&&typeof tg.initData==="string"?tg.initData:"";
var state={tasks:[],memories:[],reminders:[],commands:[],commandsLoaded:false,bridgeHealth:null,frasoDraftId:null,assistant:null,tools:[],toolsLoaded:false,editingTaskId:null,editingReminderId:null,editingMemoryId:null};
var panels=["overview","tasks","memories","reminders","assistant","tools","commands","fraso"];
var toastTimer=null;
var connection=document.getElementById("connection");
function syncTheme(){var scheme=tg&&tg.colorScheme==="dark"?"dark":"light";document.documentElement.dataset.theme=scheme;var meta=document.querySelector("meta[name=theme-color]");if(meta)meta.setAttribute("content",scheme==="dark"?"#13121f":"#f6f5fb")}
if(tg&&typeof tg.onEvent==="function")tg.onEvent("themeChanged",syncTheme);syncTheme();
function showToast(message){var node=document.getElementById("toast");node.textContent=message;node.style.display="block";if(toastTimer)clearTimeout(toastTimer);toastTimer=setTimeout(function(){node.style.display="none"},3200)}
function confirmAction(message){if(tg&&typeof tg.showConfirm==="function")return new Promise(function(resolve){tg.showConfirm(message,resolve)});return Promise.resolve(window.confirm(message))}
function showPanel(name){panels.forEach(function(key){document.getElementById("panel-"+key).classList.toggle("active",key===name)});document.querySelectorAll("nav button[data-tab]").forEach(function(button){var selected=button.dataset.tab===name;button.setAttribute("aria-selected",selected?"true":"false");button.tabIndex=selected?0:-1});if(tg&&tg.BackButton&&typeof tg.BackButton.hide==="function")tg.BackButton.hide()}
function element(tag,className,text){var node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node}
function makeEmpty(text){return element("div","empty",text)}
function localDate(seconds){if(!Number.isFinite(Number(seconds)))return "زمان نامشخص";return new Date(Number(seconds)*1000).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short"})}
function api(path,method,payload){var headers={"X-Telegram-Init-Data":initData};if(payload!==undefined)headers["content-type"]="application/json";return fetch(path,{method:method||"GET",headers:headers,body:payload===undefined?undefined:JSON.stringify(payload),cache:"no-store"}).then(async function(response){var data=await response.json().catch(function(){return {}});if(!response.ok)throw new Error(data.error||"request_failed");return data})}
function renderTasks(){
  var root=document.getElementById("task-list");root.replaceChildren();
  var query=document.getElementById("task-search").value.trim().toLocaleLowerCase();
  var filter=document.getElementById("task-filter").value;
  var now=Math.floor(Date.now()/1000);
  var openCount=state.tasks.filter(function(item){return item.status!=="done"}).length;
  var overdueCount=state.tasks.filter(function(item){return item.status!=="done"&&item.due_at&&item.due_at<now}).length;
  document.getElementById("task-open-badge").textContent=openCount+" کار باز";
  var filtered=state.tasks.filter(function(item){
    var overdue=item.status!=="done"&&item.due_at&&item.due_at<now;
    var statusMatch=filter==="all"||(filter==="open"&&item.status!=="done")||(filter==="done"&&item.status==="done")||(filter==="overdue"&&overdue);
    return statusMatch&&(!query||item.title.toLocaleLowerCase().includes(query));
  });
  document.getElementById("task-summary").textContent=filtered.length+" مورد از "+state.tasks.length+" کار · "+openCount+" باز · "+overdueCount+" عقب‌افتاده";
  if(!filtered.length){root.appendChild(makeEmpty(query?"کاری با این جست‌وجو پیدا نشد.":filter==="overdue"?"کار عقب‌افتاده‌ای نداری.":filter==="done"?"هنوز کاری تکمیل نشده است.": "هنوز کاری ثبت نشده است."));return}
  filtered.forEach(function(item){
    var card=element("article","item");var top=element("div","task-card-top");
    var badges=element("div","task-badges");
    var priorityLabels={high:"مهم",normal:"معمولی",low:"کم‌اهمیت"};
    var categoryLabels={study:"درس و یادگیری",project:"پروژه",work:"کار",personal:"شخصی",other:"متفرقه"};
    var priority=element("span","task-pill "+(item.priority==="high"?"high":item.priority==="low"?"low":""),priorityLabels[item.priority]||"معمولی");
    var category=element("span","task-pill",categoryLabels[item.category]||"متفرقه");
    badges.appendChild(priority);badges.appendChild(category);
    if(item.status==="done")badges.appendChild(element("span","task-pill done","تکمیل‌شده"));
    top.appendChild(badges);card.appendChild(top);
    card.appendChild(element("div","item-main task-card-title",item.title));
    if(item.due_at){
      var isOverdue=item.status!=="done"&&item.due_at<now;
      card.appendChild(element("div","task-due"+(isOverdue?" overdue":""),(isOverdue?"موعد گذشته: ":"موعد انجام: ")+localDate(item.due_at)));
    }
    var meta=element("div","item-meta");
    meta.appendChild(element("span","","ثبت‌شده: "+localDate(item.created_at)));
    meta.appendChild(element("span","",item.status==="done"?"وضعیت: تکمیل‌شده":"وضعیت: باز"));
    card.appendChild(meta);
    var actions=element("div","task-card-actions");
    var edit=element("button","secondary","ویرایش");edit.type="button";edit.dataset.action="edit-task";edit.dataset.id=item.id;actions.appendChild(edit);
    var toggle=element("button","secondary",item.status==="done"?"بازگردانی":"انجام شد");toggle.type="button";toggle.dataset.action=item.status==="done"?"reopen-task":"complete-task";toggle.dataset.id=item.id;actions.appendChild(toggle);
    card.appendChild(actions);root.appendChild(card);
  });
}
function renderMemories(){
  var root=document.getElementById("memory-list");root.replaceChildren();
  var query=document.getElementById("memory-search").value.trim().toLocaleLowerCase();
  var category=document.getElementById("memory-filter").value;
  var categoryLabels={personal:"شخصی",study:"درس و یادگیری",project:"پروژه",preference:"ترجیحات",idea:"ایده",other:"متفرقه"};
  var filtered=state.memories.filter(function(item){
    return (category==="all"||item.category===category)&&(!query||item.content.toLocaleLowerCase().includes(query));
  });
  document.getElementById("memory-count-badge").textContent=state.memories.length+" یادداشت";
  document.getElementById("memory-summary").textContent=filtered.length+" یادداشت از "+state.memories.length+" مورد";
  if(!filtered.length){root.appendChild(makeEmpty(query?"یادداشتی با این جست‌وجو پیدا نشد.":"در این دسته یادداشتی وجود ندارد."));return}
  filtered.forEach(function(item){
    var card=element("article","item");
    var badges=element("div","memory-badges");
    badges.appendChild(element("span","memory-pill",categoryLabels[item.category]||"متفرقه"));
    if(item.pinned)badges.appendChild(element("span","memory-pill pinned","📌 سنجاق‌شده"));
    card.appendChild(badges);
    card.appendChild(element("div","item-main memory-card-content",item.content));
    var meta=element("div","item-meta");
    meta.appendChild(element("span","","ثبت‌شده: "+localDate(item.created_at)));
    meta.appendChild(element("span","","رمزگذاری‌شده"));
    card.appendChild(meta);
    var actions=element("div","memory-card-actions");
    var edit=element("button","secondary","ویرایش");edit.type="button";edit.dataset.action="edit-memory";edit.dataset.id=item.id;actions.appendChild(edit);
    var pin=element("button","secondary",item.pinned?"برداشتن سنجاق":"سنجاق یادداشت");pin.type="button";pin.dataset.action="toggle-memory-pin";pin.dataset.id=item.id;actions.appendChild(pin);
    var remove=element("button","secondary danger","حذف");remove.type="button";remove.dataset.action="delete-memory";remove.dataset.id=item.id;actions.appendChild(remove);
    card.appendChild(actions);root.appendChild(card);
  });
}
function renderReminders(){
  var root=document.getElementById("reminder-list");root.replaceChildren();
  var query=document.getElementById("reminder-search").value.trim().toLocaleLowerCase();
  var filtered=state.reminders.filter(function(item){return !query||item.content.toLocaleLowerCase().includes(query)});
  document.getElementById("reminder-active-badge").textContent=state.reminders.length+" فعال";
  document.getElementById("reminder-summary").textContent=filtered.length+" یادآور از "+state.reminders.length+" مورد فعال";
  if(!filtered.length){root.appendChild(makeEmpty(query?"یادآوری با این جست‌وجو پیدا نشد.":"یادآور فعالی وجود ندارد."));return}
  filtered.forEach(function(item){
    var card=element("article","item");card.appendChild(element("div","item-main",item.content));
    var meta=element("div","item-meta");
    meta.appendChild(element("span","","زمان: "+localDate(item.due_at)));
    meta.appendChild(element("span","","فعال · رمزگذاری‌شده"));
    card.appendChild(meta);
    var actions=element("div","reminder-card-actions");
    var edit=element("button","secondary","ویرایش");edit.type="button";edit.dataset.action="edit-reminder";edit.dataset.id=item.id;actions.appendChild(edit);
    var snooze15=element("button","secondary","۱۵ دقیقه");snooze15.type="button";snooze15.dataset.action="snooze-reminder";snooze15.dataset.id=item.id;snooze15.dataset.minutes="15";actions.appendChild(snooze15);
    var snooze60=element("button","secondary","۱ ساعت");snooze60.type="button";snooze60.dataset.action="snooze-reminder";snooze60.dataset.id=item.id;snooze60.dataset.minutes="60";actions.appendChild(snooze60);
    var snoozeDay=element("button","secondary","فردا");snoozeDay.type="button";snoozeDay.dataset.action="snooze-reminder";snoozeDay.dataset.id=item.id;snoozeDay.dataset.minutes="1440";actions.appendChild(snoozeDay);
    var cancel=element("button","secondary danger","لغو");cancel.type="button";cancel.dataset.action="cancel-reminder";cancel.dataset.id=item.id;actions.appendChild(cancel);
    card.appendChild(actions);root.appendChild(card);
  });
}
function renderOverview(){var root=document.getElementById("recent-items");root.replaceChildren();var latest=[];state.tasks.slice(0,3).forEach(function(item){latest.push({kind:"کار",text:item.title,at:item.created_at})});state.memories.slice(0,2).forEach(function(item){latest.push({kind:"یادداشت",text:item.content,at:item.created_at})});state.reminders.slice(0,2).forEach(function(item){latest.push({kind:"یادآور",text:item.content,at:item.due_at})});latest.sort(function(a,b){return b.at-a.at});if(!latest.length){root.appendChild(makeEmpty("هنوز داده‌ای ثبت نشده است. از بخش‌های کارها، یادداشت‌ها یا یادآورها شروع کن."));return}latest.slice(0,6).forEach(function(item){var card=element("article","item");card.appendChild(element("div","item-main",item.text));var meta=element("div","item-meta");meta.appendChild(element("span","",item.kind));meta.appendChild(element("span","",localDate(item.at)));card.appendChild(meta);root.appendChild(card)})}
function renderBridgeHealth(){var root=document.getElementById("bridge-health");if(!root)return;root.replaceChildren();var health=state.bridgeHealth;if(!health){root.appendChild(element("div","item-main","وضعیت اتصال ابزارهای محلی دریافت نشد."));return}var local=health.local||null;var hub=health.hub||null;var localOnline=local&&local.online===true;root.appendChild(element("div","item-main",localOnline?"ارتباط سرویس محلی فعال است":"ارتباط سرویس محلی در حال حاضر فعال نیست"));root.appendChild(element("div","item-meta",local&&local.last_seen_at?"آخرین ارتباط موفق: "+localDate(local.last_seen_at):"هنوز ارتباط موفقی ثبت نشده است."));var labels={authenticated:"اتصال به سرویس محلی SIA: تأییدشده",not_paired:"اتصال به سرویس محلی SIA: جفت نشده",disabled:"اتصال سرویس محلی SIA غیرفعال است",unavailable:"وضعیت سرویس محلی SIA در دسترس نیست",scope_missing:"مجوز لازم برای اتصال به سرویس محلی SIA موجود نیست",stale:"آخرین وضعیت اتصال به SIA قدیمی است",unknown:"وضعیت اتصال به سرویس محلی SIA هنوز مشخص نیست"};root.appendChild(element("div","item-meta",labels[hub&&hub.status]||labels.unknown))}
async function refreshBridgeHealth(){var data=await api("/mini-app/api/connection","GET");state.bridgeHealth={local:data.local_bridge||null,hub:data.hub_pairing||null};renderBridgeHealth()}
function renderCommands(){var root=document.getElementById("command-list");var query=document.getElementById("command-search").value.trim().toLocaleLowerCase();root.replaceChildren();var filtered=state.commands.filter(function(item){return ("/"+item.command+" "+item.description).toLocaleLowerCase().includes(query)});document.getElementById("commands-count").textContent=filtered.length+" از "+state.commands.length+" فرمان";if(!filtered.length){root.appendChild(makeEmpty(query?"فرمانی با این جست‌وجو پیدا نشد.":"فهرست فرمانی در دسترس نیست."));return}filtered.forEach(function(item){var card=element("article","command-card");var top=element("div","command-top");top.appendChild(element("code","command-name","/"+item.command));top.appendChild(element("span","command-scope",item.scope==="public"?"عمومی":"مالک"));card.appendChild(top);card.appendChild(element("div","command-description",item.description));var actions=element("div","command-actions");var copy=element("button","secondary","کپی فرمان");copy.type="button";copy.dataset.action="copy-command";copy.dataset.command=item.command;actions.appendChild(copy);card.appendChild(actions);root.appendChild(card)})}
async function refreshCommands(){var data=await api("/mini-app/api/commands","GET");state.commands=(data.publicCommands||[]).map(function(item){return Object.assign({scope:"public"},item)}).concat((data.ownerCommands||[]).map(function(item){return Object.assign({scope:"owner"},item)}));state.commandsLoaded=true;renderCommands()}

function renderAssistant(){
  var model=document.getElementById("assistant-model");
  var style=document.getElementById("assistant-style");
  var sessions=document.getElementById("assistant-session-list");
  if(!state.assistant){sessions.replaceChildren(makeEmpty("تنظیمات دستیار دریافت نشده است."));return}
  model.replaceChildren();
  var models=state.assistant.availableModels||[];
  if(!models.length){model.appendChild(new Option("مدل مجاز پیکربندی نشده",""));model.disabled=true}
  else{model.disabled=false;models.forEach(function(value){model.appendChild(new Option(value,value))})}
  model.value=state.assistant.selectedModel||"";
  style.value=state.assistant.responseStyle||"balanced";
  sessions.replaceChildren();
  var rows=state.assistant.sessions||[];
  if(!rows.length){sessions.appendChild(makeEmpty("نشستی در دسترس نیست."));return}
  rows.forEach(function(item){
    var row=element("article","session-item"+(item.active?" active":""));
    var copy=element("div","session-copy");
    copy.appendChild(element("b", "", item.name));
    copy.appendChild(element("small","",item.active?"نشست فعال":"شناسه: "+item.id));
    row.appendChild(copy);
    if(!item.active){
      var use=element("button","secondary","فعال‌سازی");
      use.type="button";use.dataset.action="use-session";use.dataset.sessionId=item.id;
      row.appendChild(use);
    }else row.appendChild(element("span","panel-badge","فعال"));
    if(item.id!=="default"){
      var rename=element("button","secondary","تغییر نام");
      rename.type="button";rename.dataset.action="rename-session";rename.dataset.sessionId=item.id;
      row.appendChild(rename);
    }
    sessions.appendChild(row);
  });
}
async function refreshAssistant(){state.assistant=await api("/mini-app/api/assistant","GET");renderAssistant()}
async function refreshTools(){var data=await api("/mini-app/api/tools","GET");state.tools=data.tools||[];state.toolsLoaded=true;document.getElementById("tools-registry-count").textContent=String(state.tools.length)+" ابزار ثبت‌شده و مجاز در دسترس است."}
async function runToolForm(form){
  var tool=form.dataset.toolForm;
  var input={};
  if(tool==="calculator.evaluate")input.expression=document.getElementById("calculator-expression").value;
  else if(tool==="text.count")input.text=document.getElementById("textstats-input").value;
  else if(tool==="json.validate")input.json=document.getElementById("json-input").value;
  else if(tool==="wikipedia.curated_lookup"){input.language=document.getElementById("research-language").value;input.topic=document.getElementById("research-topic").value}
  var output=document.getElementById(form.dataset.output);
  var button=form.querySelector('button[type="submit"]');
  button.disabled=true;output.textContent="در حال پردازش…";
  try{
    var result=await api("/mini-app/api/tools","POST",{tool:tool,input:input});
    output.textContent=result.message||"ابزار اجرا شد، اما خروجی متنی دریافت نشد.";
    showToast("ابزار با موفقیت اجرا شد.");
    if(tg&&tg.HapticFeedback)tg.HapticFeedback.notificationOccurred("success");
  }catch(error){
    var messages={tool_input_invalid:"ساختار ورودی ابزار معتبر نیست.",tool_audit_unavailable:"سامانه ثبت و ممیزی ابزارها در دسترس نیست؛ ابزاری اجرا نشد.",tool_operation_failed:"اجرای ابزار ناموفق بود؛ جزئیات فنی در رابط نمایش داده نمی‌شود."};
    output.textContent=messages[error&&error.message]||"اجرای ابزار ناموفق بود؛ ورودی یا اتصال را بررسی کن.";
    showToast("ابزار اجرا نشد؛ ورودی یا اتصال را بررسی کن.");
  }finally{button.disabled=false}
}

function render(){document.getElementById("task-count").textContent=String(state.tasks.filter(function(item){return item.status!=="done"}).length);document.getElementById("memory-count").textContent=String(state.memories.length);document.getElementById("reminder-count").textContent=String(state.reminders.length);renderTasks();renderMemories();renderReminders();renderOverview()}
async function refresh(){var data=await api("/mini-app/api/dashboard","GET");state.tasks=data.tasks||[];state.memories=data.memories||[];state.reminders=data.reminders||[];render();connection.textContent="متصل به DANIK";connection.style.color="var(--ok)";refreshBridgeHealth().catch(function(){state.bridgeHealth=null;renderBridgeHealth()})}
function loadPanelData(tab){if(tab==="commands"&&!state.commandsLoaded)refreshCommands().catch(function(){document.getElementById("commands-count").textContent="دریافت فهرست ناموفق بود";showToast("فهرست فرمان‌ها دریافت نشد.")});if(tab==="assistant"&&!state.assistant)refreshAssistant().catch(function(){showToast("تنظیمات دستیار دریافت نشد.")});if(tab==="tools"&&!state.toolsLoaded)refreshTools().catch(function(){showToast("فهرست ابزارها دریافت نشد.")})}
function setDateMinimum(){var value=new Date(Date.now()+60000);value.setMinutes(value.getMinutes()-value.getTimezoneOffset());document.getElementById("reminder-date").min=value.toISOString().slice(0,16)}
document.querySelector("nav").addEventListener("click",function(event){var button=event.target.closest("button[data-tab]");if(!button)return;var tab=button.dataset.tab;showPanel(tab);loadPanelData(tab)});
document.querySelector("nav[role=tablist]").addEventListener("keydown",function(event){var current=event.target.closest("button[data-tab]");if(!current)return;var index=panels.indexOf(current.dataset.tab);var next=index;if(event.key==="ArrowRight")next=(index+1)%panels.length;else if(event.key==="ArrowLeft")next=(index+panels.length-1)%panels.length;else if(event.key==="Home")next=0;else if(event.key==="End")next=panels.length-1;else return;event.preventDefault();var target=document.getElementById("tab-"+panels[next]);target.focus();showPanel(panels[next]);loadPanelData(panels[next])});
document.getElementById("refresh-workspace").addEventListener("click",async function(){var button=this;button.disabled=true;try{await refresh();if(state.commandsLoaded)await refreshCommands();if(state.assistant)await refreshAssistant();if(state.toolsLoaded)await refreshTools();showToast("اطلاعات به‌روز شد.");if(tg&&tg.HapticFeedback)tg.HapticFeedback.notificationOccurred("success")}catch(_){showToast("به‌روزرسانی انجام نشد؛ اتصال را بررسی کن.")}finally{button.disabled=false}});
document.querySelectorAll("[data-open-tab]").forEach(function(button){button.addEventListener("click",function(){var name=button.getAttribute("data-open-tab");showPanel(name);loadPanelData(name);if(tg&&tg.HapticFeedback)tg.HapticFeedback.impactOccurred("light")})});

document.getElementById("assistant-save-model").addEventListener("click",async function(){
  var button=this;var value=document.getElementById("assistant-model").value;
  if(!value){showToast("مدل مجازی برای انتخاب وجود ندارد.");return}
  button.disabled=true;
  try{state.assistant=await api("/mini-app/api/assistant","POST",{action:"model",value:value});renderAssistant();showToast("مدل دستیار تغییر کرد.")}
  catch(_){showToast("ذخیره مدل انجام نشد.")}
  finally{button.disabled=false}
});
document.getElementById("assistant-save-style").addEventListener("click",async function(){
  var button=this;var value=document.getElementById("assistant-style").value;button.disabled=true;
  try{state.assistant=await api("/mini-app/api/assistant","POST",{action:"style",value:value});renderAssistant();showToast("سبک پاسخ‌گویی ذخیره شد.")}
  catch(_){showToast("ذخیره سبک پاسخ‌گویی انجام نشد.")}
  finally{button.disabled=false}
});
document.getElementById("assistant-session-form").addEventListener("submit",async function(event){
  event.preventDefault();var input=document.getElementById("assistant-session-name");var value=input.value.trim();if(!value)return;
  var button=this.querySelector('button[type="submit"]');button.disabled=true;
  try{state.assistant=await api("/mini-app/api/assistant","POST",{action:"session.create",value:value});input.value="";renderAssistant();showToast("نشست ساخته و فعال شد.")}
  catch(error){showToast(error&&error.message==="owner_assistant_session_limit"?"به سقف تعداد نشست‌ها رسیده‌ای.":"ساخت نشست انجام نشد.")}
  finally{button.disabled=false}
});
document.addEventListener("click",async function(event){
  var rename=event.target.closest('button[data-action="rename-session"]');
  if(rename){
    var sessionId=rename.dataset.sessionId;
    var current=(state.assistant.sessions||[]).find(function(item){return item.id===sessionId;});
    if(!current)return;
    var row=rename.closest(".session-item");row.replaceChildren();
    var form=element("form","session-rename");form.dataset.sessionRename="true";form.dataset.sessionId=sessionId;
    var field=element("input","settings-control");field.type="text";field.maxLength=48;field.required=true;field.value=current.name;field.setAttribute("aria-label","نام جدید نشست");
    var save=element("button","primary","ذخیره");save.type="submit";
    var cancel=element("button","secondary","انصراف");cancel.type="button";cancel.dataset.action="cancel-session-rename";
    form.appendChild(field);form.appendChild(save);form.appendChild(cancel);row.appendChild(form);field.focus();return;
  }
  var cancel=event.target.closest('button[data-action="cancel-session-rename"]');
  if(cancel){renderAssistant();return}
  var button=event.target.closest('button[data-action="use-session"]');if(!button)return;
  button.disabled=true;
  try{state.assistant=await api("/mini-app/api/assistant","POST",{action:"session.use",value:button.dataset.sessionId});renderAssistant();showToast("نشست گفت‌وگو تغییر کرد.")}
  catch(_){showToast("تغییر نشست انجام نشد.")}
  finally{button.disabled=false}
});
document.addEventListener("submit",async function(event){
  var form=event.target.closest('form[data-session-rename]');if(!form)return;
  event.preventDefault();
  var field=form.querySelector("input");var name=field.value.trim();if(!name)return;
  var save=form.querySelector('button[type="submit"]');save.disabled=true;
  try{
    state.assistant=await api("/mini-app/api/assistant","POST",{action:"session.rename",session_id:form.dataset.sessionId,name:name});
    renderAssistant();showToast("نام نشست تغییر کرد.");
  }catch(_){showToast("تغییر نام نشست انجام نشد.");save.disabled=false}
});
document.querySelectorAll("form[data-tool-form]").forEach(function(form){form.addEventListener("submit",function(event){event.preventDefault();runToolForm(form)})});

document.getElementById("command-search").addEventListener("input",renderCommands);
document.getElementById("fraso-text").addEventListener("input",function(){document.getElementById("fraso-character-count").textContent=String(this.value.length)+" / ۳۸۰۰"});
async function refreshFrasoStatus(){if(!state.frasoDraftId)return;var data=await api("/mini-app/api/fraso/drafts/"+encodeURIComponent(state.frasoDraftId),"GET");var root=document.getElementById("fraso-status");root.replaceChildren();var labels={pending:"پیش‌نویس در انتظار تأیید تلگرامی است.",sending:"در حال ارسال…",sent:"پست با موفقیت در کانال منتشر شده است.",cancelled:"پیش‌نویس لغو شده است.",delivery_unknown:"نتیجه ارسال قطعی نیست؛ کانال را بررسی کن و دوباره ارسال نکن.",unknown:"وضعیت پیش‌نویس مشخص نیست."};root.appendChild(element("div","item-main",labels[data.status]||labels.unknown));var details=[];if(data.telegramMessageId)details.push("شناسه پیام: "+data.telegramMessageId);if(data.expiresAt&&data.status==="pending")details.push("اعتبار تا: "+localDate(data.expiresAt));if(data.publishedAt)details.push("زمان انتشار: "+localDate(data.publishedAt));root.appendChild(element("div","item-meta",details.join(" · ")||"شناسه پیش‌نویس: "+state.frasoDraftId));}
document.getElementById("refresh-fraso-status").addEventListener("click",function(){refreshFrasoStatus().then(function(){showToast("وضعیت به‌روزرسانی شد.")}).catch(function(){showToast("دریافت وضعیت پیش‌نویس ناموفق بود.")})});
document.getElementById("fraso-form").addEventListener("submit",async function(event){event.preventDefault();var input=document.getElementById("fraso-text");var postText=input.value.trim();var button=document.getElementById("fraso-submit");if(!postText)return;button.disabled=true;try{var data=await api("/mini-app/api/fraso/drafts","POST",{text:postText});state.frasoDraftId=data.post_id;document.getElementById("refresh-fraso-status").disabled=false;await refreshFrasoStatus();showToast("پیش‌نویس ساخته شد؛ پیام تأیید را در تلگرام بررسی کن.");if(tg&&tg.HapticFeedback)tg.HapticFeedback.notificationOccurred("success")}catch(error){showToast(error&&error.message==="channel_permission_missing"?"ربات مجوز انتشار در کانال ندارد.":"ساخت پیش‌نویس انجام نشد؛ اتصال و دسترسی کانال را بررسی کن.")}finally{button.disabled=false}});
document.getElementById("close-mini-app").addEventListener("click",function(){if(tg&&typeof tg.close==="function")tg.close()});
document.addEventListener("click",async function(event){var button=event.target.closest(\'button[data-action="copy-command"]\');if(!button)return;var value="/"+button.dataset.command;if(!/^\\/[a-z0-9_]{1,32}$/.test(value))return;try{if(navigator.clipboard&&typeof navigator.clipboard.writeText==="function"){await navigator.clipboard.writeText(value)}else{var field=document.createElement("textarea");field.value=value;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";document.body.appendChild(field);field.select();var copied=document.execCommand("copy");field.remove();if(!copied)throw new Error("clipboard_unavailable")}showToast("فرمان "+value+" کپی شد؛ آن را در گفت‌وگوی ربات ارسال کن.");if(tg&&tg.HapticFeedback)tg.HapticFeedback.notificationOccurred("success")}catch(_){showToast("کپی خودکار در این مرورگر پشتیبانی نشد.")}});
function taskDateInput(seconds){
  if(!seconds)return "";
  var value=new Date(Number(seconds)*1000);
  value.setMinutes(value.getMinutes()-value.getTimezoneOffset());
  return value.toISOString().slice(0,16);
}
function resetTaskForm(){
  state.editingTaskId=null;
  document.getElementById("task-form").reset();
  document.getElementById("task-priority").value="normal";
  document.getElementById("task-category").value="study";
  document.getElementById("task-form-submit").textContent="＋ ثبت کار";
  document.getElementById("task-cancel-edit").hidden=true;
}
function beginTaskEdit(taskId){
  var item=state.tasks.find(function(task){return task.id===taskId});if(!item)return;
  state.editingTaskId=taskId;
  document.getElementById("task-title").value=item.title;
  document.getElementById("task-priority").value=item.priority||"normal";
  document.getElementById("task-category").value=item.category||"other";
  document.getElementById("task-due").value=taskDateInput(item.due_at);
  document.getElementById("task-form-submit").textContent="ذخیره تغییرات";
  document.getElementById("task-cancel-edit").hidden=false;
  showPanel("tasks");
  document.getElementById("task-title").focus();
}
document.getElementById("task-form").addEventListener("submit",async function(event){
  event.preventDefault();
  var title=document.getElementById("task-title").value.trim();
  var dueValue=document.getElementById("task-due").value;
  if(!title)return;
  var payload={
    title:title,
    priority:document.getElementById("task-priority").value,
    category:document.getElementById("task-category").value,
    due_at:dueValue?new Date(dueValue).toISOString():null
  };
  var button=document.getElementById("task-form-submit");button.disabled=true;
  var editing=Boolean(state.editingTaskId);
  var editingId=state.editingTaskId;
  try{
    if(editing)await api("/mini-app/api/tasks/"+editingId,"PATCH",payload);
    else await api("/mini-app/api/tasks","POST",payload);
    resetTaskForm();await refresh();showToast(editing?"تغییرات ذخیره شد.":"کار جدید ثبت شد.");
  }catch(error){showToast("ذخیرهٔ کار انجام نشد؛ اطلاعات را بررسی کن.")}
  finally{button.disabled=false}
});
document.getElementById("task-cancel-edit").addEventListener("click",resetTaskForm);
document.getElementById("task-search").addEventListener("input",renderTasks);
document.getElementById("task-filter").addEventListener("change",renderTasks);
function resetMemoryForm(){
  state.editingMemoryId=null;
  document.getElementById("memory-form").reset();
  document.getElementById("memory-category").value="other";
  document.getElementById("memory-pinned").checked=false;
  document.getElementById("memory-form-submit").textContent="ذخیره یادداشت";
  document.getElementById("memory-cancel-edit").hidden=true;
}
function beginMemoryEdit(memoryId){
  var item=state.memories.find(function(memory){return memory.id===memoryId});if(!item)return;
  state.editingMemoryId=memoryId;
  document.getElementById("memory-content").value=item.content;
  document.getElementById("memory-category").value=item.category||"other";
  document.getElementById("memory-pinned").checked=item.pinned===true;
  document.getElementById("memory-form-submit").textContent="ذخیره تغییرات";
  document.getElementById("memory-cancel-edit").hidden=false;
  showPanel("memories");
  document.getElementById("memory-content").focus();
}
document.getElementById("memory-form").addEventListener("submit",async function(event){
  event.preventDefault();
  var content=document.getElementById("memory-content").value.trim();
  if(!content)return;
  var editing=Boolean(state.editingMemoryId);var editingId=state.editingMemoryId;
  var payload={
    content:content,
    category:document.getElementById("memory-category").value,
    pinned:document.getElementById("memory-pinned").checked
  };
  var button=document.getElementById("memory-form-submit");button.disabled=true;
  try{
    if(editing)await api("/mini-app/api/memories/"+editingId,"PATCH",payload);
    else await api("/mini-app/api/memories","POST",payload);
    resetMemoryForm();await refresh();showToast(editing?"یادداشت ویرایش شد.":"یادداشت امن ذخیره شد.");
  }catch(_){showToast("ذخیرهٔ یادداشت انجام نشد؛ متن یا دسته‌بندی را بررسی کن.")}
  finally{button.disabled=false}
});
document.getElementById("memory-cancel-edit").addEventListener("click",resetMemoryForm);
document.getElementById("memory-search").addEventListener("input",renderMemories);
document.getElementById("memory-filter").addEventListener("change",renderMemories);
function reminderDateInput(seconds){
  if(!seconds)return "";
  var value=new Date(Number(seconds)*1000);
  value.setMinutes(value.getMinutes()-value.getTimezoneOffset());
  return value.toISOString().slice(0,16);
}
function resetReminderForm(){
  state.editingReminderId=null;
  document.getElementById("reminder-form").reset();
  document.getElementById("reminder-form-submit").textContent="◷ ساخت یادآور";
  document.getElementById("reminder-cancel-edit").hidden=true;
  setDateMinimum();
}
function beginReminderEdit(reminderId){
  var item=state.reminders.find(function(reminder){return reminder.id===reminderId});if(!item)return;
  state.editingReminderId=reminderId;
  document.getElementById("reminder-content").value=item.content;
  document.getElementById("reminder-date").value=reminderDateInput(item.due_at);
  document.getElementById("reminder-form-submit").textContent="ذخیره تغییرات";
  document.getElementById("reminder-cancel-edit").hidden=false;
  showPanel("reminders");
  document.getElementById("reminder-content").focus();
}
document.getElementById("reminder-form").addEventListener("submit",async function(event){
  event.preventDefault();
  var content=document.getElementById("reminder-content").value.trim();
  var value=document.getElementById("reminder-date").value;
  if(!content||!value)return;
  var editing=Boolean(state.editingReminderId);var editingId=state.editingReminderId;
  var button=document.getElementById("reminder-form-submit");button.disabled=true;
  var payload={content:content,due_at:new Date(value).toISOString()};
  try{
    if(editing)await api("/mini-app/api/reminders/"+editingId,"PATCH",payload);
    else await api("/mini-app/api/reminders","POST",payload);
    resetReminderForm();await refresh();showToast(editing?"یادآور ویرایش شد.":"یادآور ساخته شد.");
  }catch(_){showToast("زمان یادآور باید بین یک دقیقه تا یک سال آینده باشد.")}
  finally{button.disabled=false}
});
document.getElementById("reminder-cancel-edit").addEventListener("click",resetReminderForm);
document.getElementById("reminder-search").addEventListener("input",renderReminders);
document.addEventListener("click",async function(event){
  var button=event.target.closest("button[data-action]");if(!button)return;
  var action=button.dataset.action;var id=button.dataset.id;if(!id)return;
  if(action==="edit-task"){beginTaskEdit(id);return}
  if(action==="edit-reminder"){beginReminderEdit(id);return}
  if(action==="edit-memory"){beginMemoryEdit(id);return}
  if(action==="toggle-memory-pin"){
    var memory=state.memories.find(function(item){return item.id===id});if(!memory)return;
    button.disabled=true;
    try{
      await api("/mini-app/api/memories/"+id,"PATCH",{
        content:memory.content,category:memory.category||"other",pinned:!memory.pinned
      });
      await refresh();showToast(memory.pinned?"سنجاق یادداشت برداشته شد.":"یادداشت سنجاق شد؛ در حافظهٔ دستیار اولویت می‌گیرد.");
    }catch(_){button.disabled=false;showToast("تغییر وضعیت سنجاق انجام نشد.")}
    return;
  }
  if(action==="edit-memory"){beginMemoryEdit(id);return}
  if(action==="toggle-memory-pin"){
    var memory=state.memories.find(function(item){return item.id===id});if(!memory)return;
    button.disabled=true;
    try{
      await api("/mini-app/api/memories/"+id,"PATCH",{
        content:memory.content,category:memory.category||"other",pinned:!memory.pinned
      });
      await refresh();showToast(memory.pinned?"سنجاق یادداشت برداشته شد.":"یادداشت سنجاق شد؛ در حافظهٔ دستیار اولویت می‌گیرد.");
    }catch(_){button.disabled=false;showToast("تغییر وضعیت سنجاق انجام نشد.")}
    return;
  }
  if(action==="snooze-reminder"){
    var reminder=state.reminders.find(function(item){return item.id===id});if(!reminder)return;
    var minutes=Math.max(1,Math.min(525600,Number(button.dataset.minutes)||60));
    button.disabled=true;
    try{await api("/mini-app/api/reminders/"+id,"PATCH",{content:reminder.content,due_at:new Date(Date.now()+minutes*60_000).toISOString()});await refresh();showToast("زمان یادآور به تعویق افتاد.")}
    catch(_){button.disabled=false;showToast("تعویق یادآور انجام نشد.")}
    return;
  }
  if(action==="delete-memory"&&!(await confirmAction("این یادداشت برای همیشه حذف شود؟")))return;
  if(action==="cancel-reminder"&&!(await confirmAction("این یادآور لغو شود؟")))return;
  button.disabled=true;
  try{
    if(action==="complete-task")await api("/mini-app/api/tasks/"+id,"PATCH",{status:"done"});
    else if(action==="reopen-task")await api("/mini-app/api/tasks/"+id,"PATCH",{status:"open"});
    else if(action==="delete-memory")await api("/mini-app/api/memories/"+id,"DELETE");
    else if(action==="cancel-reminder")await api("/mini-app/api/reminders/"+id,"PATCH",{status:"cancelled"});
    else return;
    await refresh();
    showToast(action==="complete-task"?"کار تکمیل شد.":action==="reopen-task"?"کار دوباره باز شد.":action==="delete-memory"?"یادداشت حذف شد.":"یادآور لغو شد.");
  }catch(_){button.disabled=false;showToast("عملیات انجام نشد. دوباره تلاش کن.")}
});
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
      "SELECT task_id, title_ciphertext, status, created_at, updated_at FROM native_tasks WHERE owner_scope = ? ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END, created_at DESC LIMIT 100",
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
    ...await decryptNativeTaskPayload(row.title_ciphertext, env.QUEUE_ENCRYPTION_KEY),
    status: row.status === "done" ? "done" : "open",
    created_at: Number(row.created_at),
    updated_at: Number(row.updated_at || row.created_at),
  })));
  const memories = await Promise.all((memoryRows?.results || []).map(async row => ({
    id: row.memory_id,
    ...await decryptNativeMemoryPayload(row.content_ciphertext, env.QUEUE_ENCRYPTION_KEY),
    created_at: Number(row.created_at),
  })));
  memories.sort((left, right) => Number(right.pinned) - Number(left.pinned) || right.created_at - left.created_at);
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

    if (path === "/mini-app/api/assistant") {
      if (request.method === "GET") {
        return json({ ok: true, ...await getMiniAppOwnerAssistantSettings(env) });
      }
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return json({ error: "invalid_payload" }, parsed.status);
      try {
        return json({ ok: true, ...await updateMiniAppOwnerAssistantSettings(env, parsed.value) });
      } catch (error) {
        const requestedCode = typeof error?.message === "string" ? error.message : "";
        const allowedCodes = new Set([
          "owner_assistant_storage_unavailable",
          "owner_assistant_session_not_found",
          "owner_assistant_session_limit",
          "owner_assistant_model_not_allowed",
          "owner_assistant_style_not_allowed",
          "owner_assistant_session_name_invalid",
          "owner_assistant_session_id_invalid",
          "owner_assistant_session_rename_invalid",
          "owner_assistant_action_not_allowed",
          "owner_assistant_input_invalid",
        ]);
        const code = allowedCodes.has(requestedCode) ? requestedCode : "owner_assistant_operation_failed";
        const status = code === "owner_assistant_storage_unavailable" ? 503
          : code === "owner_assistant_session_not_found" ? 404
          : code === "owner_assistant_session_limit" ? 409
          : 400;
        return json({ error: code }, status);
      }
    }

    if (path === "/mini-app/api/tools") {
      if (request.method === "GET") return json({ ok: true, tools: listRegisteredTools() });
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return json({ error: "invalid_payload" }, parsed.status);
      if (Object.keys(parsed.value).sort().join(",") !== "input,tool"
        || typeof parsed.value.tool !== "string") return json({ error: "invalid_payload" }, 400);
      try {
        const result = await runNativeMiniAppTool(
          env,
          session.userId,
          parsed.value.tool,
          parsed.value.input,
          Date.now(),
        );
        const status = result.status === "tool_completed" ? 200
          : result.status === "tool_rate_limited" || result.status === "global_rate_limited" ? 429
          : result.status === "tool_audit_unavailable" ? 503
          : 400;
        return json({ ok: result.status === "tool_completed", ...result }, status);
      } catch (error) {
        const requestedCode = typeof error?.message === "string" ? error.message : "";
        const code = ["owner_only", "tool_input_invalid", "tool_audit_unavailable"].includes(requestedCode)
          ? requestedCode : "tool_operation_failed";
        const status = code === "tool_audit_unavailable" ? 503 : 400;
        return json({ error: code }, status);
      }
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
      const input = parsed.value || {};
      const keys = Object.keys(input).sort().join(",");
      if (keys !== "title" && keys !== "category,due_at,priority,title") {
        return json({ error: "invalid_payload" }, 400);
      }
      const title = typeof input.title === "string" ? input.title.trim() : "";
      if (!title || title.length > 500) return json({ error: "invalid_title" }, 400);
      const priority = input.priority === undefined ? "normal" : input.priority;
      const category = input.category === undefined ? "other" : input.category;
      if (!["low", "normal", "high"].includes(priority)) return json({ error: "invalid_priority" }, 400);
      if (!["study", "project", "work", "personal", "other"].includes(category)) return json({ error: "invalid_category" }, 400);
      let dueAt = null;
      if (input.due_at !== undefined && input.due_at !== null && input.due_at !== "") {
        if (typeof input.due_at !== "string" || !REMINDER_TIMESTAMP_PATTERN.test(input.due_at)) {
          return json({ error: "invalid_due_at" }, 400);
        }
        const parsedDueAt = Date.parse(input.due_at);
        if (!Number.isFinite(parsedDueAt)) return json({ error: "invalid_due_at" }, 400);
        dueAt = Math.floor(parsedDueAt / 1000);
      }
      const id = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
      const now = Math.floor(Date.now() / 1000);
      const ciphertext = await encryptNativeTaskPayload(
        { title, priority, category, due_at: dueAt },
        env.QUEUE_ENCRYPTION_KEY,
      );
      await env.NATIVE_DB.prepare(
        "INSERT INTO native_tasks (task_id, owner_scope, title_ciphertext, status, created_at, updated_at) VALUES (?, ?, ?, 'open', ?, ?)",
      ).bind(id, OWNER_SCOPE, ciphertext, now, now).run();
      return json({ ok: true, id }, 201);
    }

    const taskMatch = path.match(/^\/mini-app\/api\/tasks\/([a-f0-9]{8})$/i);
    if (taskMatch) {
      if (request.method !== "PATCH") return json({ error: "method_not_allowed" }, 405);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return json({ error: "invalid_payload" }, parsed.status);
      const input = parsed.value || {};
      const keys = Object.keys(input).sort().join(",");
      if (keys === "status") {
        if (!["open", "done"].includes(input.status)) return json({ error: "invalid_status" }, 400);
        const result = await env.NATIVE_DB.prepare(
          "UPDATE native_tasks SET status = ?, updated_at = ? WHERE task_id = ? AND owner_scope = ?",
        ).bind(input.status, Math.floor(Date.now() / 1000), taskMatch[1], OWNER_SCOPE).run();
        if (!Number(result?.meta?.changes || 0)) return json({ error: "not_found" }, 404);
        return json({ ok: true });
      }
      if (keys !== "category,due_at,priority,title") return json({ error: "invalid_payload" }, 400);
      const title = typeof input.title === "string" ? input.title.trim() : "";
      if (!title || title.length > 500) return json({ error: "invalid_title" }, 400);
      if (!["low", "normal", "high"].includes(input.priority)) return json({ error: "invalid_priority" }, 400);
      if (!["study", "project", "work", "personal", "other"].includes(input.category)) return json({ error: "invalid_category" }, 400);
      let dueAt = null;
      if (input.due_at !== null && input.due_at !== "") {
        if (typeof input.due_at !== "string" || !REMINDER_TIMESTAMP_PATTERN.test(input.due_at)) {
          return json({ error: "invalid_due_at" }, 400);
        }
        const parsedDueAt = Date.parse(input.due_at);
        if (!Number.isFinite(parsedDueAt)) return json({ error: "invalid_due_at" }, 400);
        dueAt = Math.floor(parsedDueAt / 1000);
      }
      const exists = await env.NATIVE_DB.prepare(
        "SELECT task_id FROM native_tasks WHERE task_id = ? AND owner_scope = ?",
      ).bind(taskMatch[1], OWNER_SCOPE).first();
      if (!exists) return json({ error: "not_found" }, 404);
      const ciphertext = await encryptNativeTaskPayload(
        { title, priority: input.priority, category: input.category, due_at: dueAt },
        env.QUEUE_ENCRYPTION_KEY,
      );
      await env.NATIVE_DB.prepare(
        "UPDATE native_tasks SET title_ciphertext = ?, updated_at = ? WHERE task_id = ? AND owner_scope = ?",
      ).bind(ciphertext, Math.floor(Date.now() / 1000), taskMatch[1], OWNER_SCOPE).run();
      return json({ ok: true });
    }

        if (path === "/mini-app/api/memories") {
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return json({ error: "invalid_payload" }, parsed.status);
      const input = parsed.value || {};
      const keys = Object.keys(input).sort().join(",");
      if (keys !== "content" && keys !== "category,content,pinned") return json({ error: "invalid_payload" }, 400);
      const content = typeof input.content === "string" ? input.content.trim() : "";
      const category = input.category === undefined ? "other" : input.category;
      const pinned = input.pinned === undefined ? false : input.pinned;
      if (!content || content.length > 1200) return json({ error: "invalid_content" }, 400);
      if (!["personal", "study", "project", "preference", "idea", "other"].includes(category)) return json({ error: "invalid_category" }, 400);
      if (typeof pinned !== "boolean") return json({ error: "invalid_pinned_state" }, 400);
      const id = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
      const now = Math.floor(Date.now() / 1000);
      const ciphertext = await encryptNativeMemoryPayload({ content, category, pinned }, env.QUEUE_ENCRYPTION_KEY);
      await env.NATIVE_DB.prepare(
        "INSERT INTO native_memory_items (memory_id, owner_scope, content_ciphertext, created_at) VALUES (?, ?, ?, ?)",
      ).bind(id, OWNER_SCOPE, ciphertext, now).run();
      return json({ ok: true, id }, 201);
    }

    const memoryMatch = path.match(/^\/mini-app\/api\/memories\/([a-f0-9]{8})$/i);
    if (memoryMatch) {
      if (request.method === "DELETE") {
        const result = await env.NATIVE_DB.prepare(
          "DELETE FROM native_memory_items WHERE memory_id = ? AND owner_scope = ?",
        ).bind(memoryMatch[1], OWNER_SCOPE).run();
        if (!Number(result?.meta?.changes || 0)) return json({ error: "not_found" }, 404);
        return json({ ok: true });
      }
      if (request.method !== "PATCH") return json({ error: "method_not_allowed" }, 405);
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return json({ error: "invalid_payload" }, parsed.status);
      const input = parsed.value || {};
      if (Object.keys(input).sort().join(",") !== "category,content,pinned") return json({ error: "invalid_payload" }, 400);
      const content = typeof input.content === "string" ? input.content.trim() : "";
      if (!content || content.length > 1200) return json({ error: "invalid_content" }, 400);
      if (!["personal", "study", "project", "preference", "idea", "other"].includes(input.category)) return json({ error: "invalid_category" }, 400);
      if (typeof input.pinned !== "boolean") return json({ error: "invalid_pinned_state" }, 400);
      const ciphertext = await encryptNativeMemoryPayload(
        { content, category: input.category, pinned: input.pinned },
        env.QUEUE_ENCRYPTION_KEY,
      );
      const result = await env.NATIVE_DB.prepare(
        "UPDATE native_memory_items SET content_ciphertext = ? WHERE memory_id = ? AND owner_scope = ?",
      ).bind(ciphertext, memoryMatch[1], OWNER_SCOPE).run();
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
      if (!parsed.ok) return json({ error: "invalid_payload" }, parsed.status);
      const input = parsed.value || {};
      const keys = Object.keys(input).sort().join(",");

      if (keys === "status") {
        if (input.status !== "cancelled") return json({ error: "invalid_status" }, 400);
        const result = await env.NATIVE_DB.prepare(
          "UPDATE native_reminders SET status = 'cancelled', updated_at = ? WHERE reminder_id = ? AND owner_scope = ? AND status = 'pending'",
        ).bind(Math.floor(Date.now() / 1000), reminderMatch[1], OWNER_SCOPE).run();
        if (!Number(result?.meta?.changes || 0)) return json({ error: "not_found" }, 404);
        return json({ ok: true, status: "cancelled" });
      }

      if (keys !== "content,due_at") return json({ error: "invalid_payload" }, 400);
      const content = typeof input.content === "string" ? input.content.trim() : "";
      const timestamp = input.due_at;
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

      const ciphertext = await encryptConversationPayload(content, env.QUEUE_ENCRYPTION_KEY);
      const result = await env.NATIVE_DB.prepare(
        "UPDATE native_reminders SET payload_ciphertext = ?, due_at = ?, updated_at = ? WHERE reminder_id = ? AND owner_scope = ? AND status = 'pending'",
      ).bind(ciphertext, Math.floor(dueMs / 1000), Math.floor(nowMs / 1000), reminderMatch[1], OWNER_SCOPE).run();
      if (!Number(result?.meta?.changes || 0)) return json({ error: "not_found" }, 404);
      return json({ ok: true, status: "rescheduled" });
    }

    return json({ error: "not_found" }, 404);
  } catch {
    return json({ error: "mini_app_operation_failed" }, 500);
  }
}

export const __test = Object.freeze({ readJsonBody, dashboardData, validRecordId });
