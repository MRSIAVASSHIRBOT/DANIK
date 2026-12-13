# Hybrid Telegram Interaction Command Suite

Status: implementation plan; no new user-account client is enabled by this document.
Target branch: `feat/hybrid-interaction-command-suite`
Base: `main`


## Implementation status — 2026-12-13

The first native Worker implementation is now present on the feature branch. It does not activate an MTProto user-account session.

### Implemented in the Bot API runtime
- Stateless text effects: `.joke`, `.roll`, `.time`, `.type`, `.load`, `.hack`, `.love`, `.happy`, `.sad`, `.angry`, `.fuck`.
- `.fal` and `.lucky` return original, unattributed prompts; they do not claim to reproduce Hafez poetry.
- Persistent owner-only controls: `.on`, `.off`, `.save`, `.promises`, `.viewpromises`, `.delpromises`, `.contract` (draft record only), `.steps`, and `.stepsdone`.
- `.ask` and `/interact ask` route to the existing native Telegram poll flow; this is a regular Telegram poll, not a multi-round veto protocol.
- `.stop` and `.cancel` request cancellation of the current native AI generation. `.sync` and `.stopsync` use the existing encrypted reminder scheduler and reminder cancellation path.
- `.readack` records a manual acknowledgement. It does not infer a read receipt.
- `.quiz` is routed to the existing native Telegram poll flow. `.fun` and `.interact` are the compact menu entry points; legacy direct aliases remain accepted.
- The owner command catalogue is refreshed and `/interact` lists the actual status and platform limits. The public `/fun` command groups the stateless effects.
- Migration `0012_interaction_suite.sql` creates owner-scoped interaction tables; payloads are encrypted before D1 storage. The production deployment script applies and verifies this additive migration before Worker promotion.

### Not yet implemented / requires another transport or reviewed workflow
- Multi-party Veto voting and interactive Ask responses.
- Two-party contract acceptance; current `.contract` stores a draft and is not a legal signature.
- Timed burn/delete, file swap, whisper delivery, encrypted file lock/unlock, on-reply automation, group filters, ban/unban/pin, and local media metadata/PDF operations.
- Fake recording/upload commands are intentionally not simulated. Real Telegram chat actions must accompany a genuine operation.
- MTProto remains an optional, separate local-only adapter. No user-account session, login code, API hash, or credential has been introduced.

The Worker-only limits above are intentional: the current native runtime authorizes private chats and does not subscribe to arbitrary group traffic. These items must not be presented as active until their required consent, permissions, persistence, expiry, cancellation, and tests are implemented.

## Objective

Extend the existing MR_SIAVASH_EL_AI product without replacing its current Telegram Bot API, Cloudflare Native Worker, signed bridge, or HUB ownership boundaries. The design is hybrid:

- **Bot API plane:** public bot identity, group-safe commands, callbacks, polls, files, Mini App, and supported Business features.
- **User-account plane (optional, local-only):** MTProto client for capabilities that genuinely require a user account. It must run on an owner-controlled device/runtime, never inside the Cloudflare Worker, and must not export session files or authorization keys.
- **Shared command domain:** one command catalogue, authorization policy, idempotency keys, audit events, and capability status vocabulary. Each transport adapter declares which operations it can actually perform.

## Non-negotiable constraints

1. Preserve the existing production webhook owner. Never start a second Bot API poller against the production token while the Worker owns the webhook.
2. Do not place Telegram user-account session material, login codes, API hashes, bot tokens, or HUB credentials in Git, D1, logs, Telegram messages, or browser storage.
3. The user-account adapter is disabled by default and local-only until separately configured by the owner. No credentials are requested in chat.
4. Every command is owner-authorized by default; group moderation commands additionally require Telegram-side administrator rights and explicit per-chat configuration.
5. Every operation must have truthful capability reporting. Do not claim deletion, secrecy, read status, delivery, or legal enforceability beyond what Telegram and the implementation guarantee.
6. No unsolicited repeated messaging, spam loops, hidden surveillance, or impersonation. Long-running jobs need bounded rate, expiry, cancellation, and audit records.
7. Do not mutate production Worker settings, webhooks, secrets, or D1 schemas as part of feature development without a reviewed migration/deployment step.

## Command inventory and implementation semantics

| Source command | Intended capability | Transport / constraints |
|---|---|---|
| `.veto` | Multi-round option elimination | Bot API callbacks; explicit participants and expiry |
| `.contract`, `.contract list` | Two-party acknowledgement record | Bot API; immutable event history; not represented as a legally binding signature |
| `.sync`, `.stopsync` | Scheduled reminder and acknowledgement | Worker scheduler or local scheduler; bounded reminders; stop must cancel |
| `.burn` | Expiring content workflow | Bot API deletion is best-effort, not guaranteed erasure; disclose limitations |
| `.swap` | Two-party file exchange | Bot API private chat; size limits, consent, expiry, malware-safe handling |
| `.steps` | Guided checklist with step confirmations | Bot API callbacks; persistent state and cancellation |
| `.onreply` | One-shot reply-triggered action | Explicit opt-in, one-shot, expiring; no unsolicited bulk sends |
| `.stop` | Cancel active jobs in current chat | Shared cancellation registry; idempotent |
| `.read` | Read acknowledgement workflow | Explicit acknowledgement only; no fabricated exact read timestamp |
| `.whisper` | Deliver a private message to a selected recipient | Direct delivery only; cannot guarantee recipient-only access after delivery |
| `.lock`, `.unlock` | Client-side encrypted attachment workflow | Encryption before upload; password never sent to server; do not imply Telegram message encryption |
| `.save`, `.promises`, `.viewpromises`, `.delpromises` | Explicitly saved commitments | Owner/participant authorization, pagination, two-step deletion |
| `.ask` | Yes/no acknowledgement | Bot API inline keyboard; bind response to message and participant |
| `.filter on/off/reset/add/del/list` | Per-chat moderation filter | Bot API; group admin rights; transparent rules and reversible settings |
| `.quiz` | Pair quiz and aggregate score | Bot API callbacks; consent and clear scoring |
| `.fal`, `.lucky` | Hafez selection / random prompt | Content source and attribution review; no fabricated religious attribution |
| `.roll` | Random choice | No betting, wagering, or monetary stakes |
| `.joke` | Joke response | Local content catalogue |
| `.type`, `.load`, `.hack` | Text/progress/obviously fictional effects | Clearly labelled simulation; no claim of real hacking or access |
| `.love`, `.happy`, `.sad`, `.angry`, `.fuck` | Emoji/text effects | Rate-limited; no abusive or targeted harassment |
| `.typing`, `.voice`, `.video`, `.photo`, `.document`, `.round`, `.location`, `.cancel` | Telegram chat-action indicators | Use only real, short-lived API chat actions; never fake a completed upload/recording |
| `.on`, `.off` | Per-chat feature enablement | Owner-only; safe default and visible state |
| `.ban`, `.unban` | Group moderation | Bot API only where bot is admin and Telegram permits it; target and reason logged |
| `.pin` | Pin a replied-to message | Bot API admin rights and confirmation where appropriate |
| `.time` | Iran-local date/time | Explicit Asia/Tehran timezone; source system clock |
| `.pdf` | Convert supported content to PDF | Existing media pipeline where possible; bounded size and safe parsing |
| `.clean` | Remove image metadata | Local processing; preserve original unless user explicitly requests replacement |

## Delivery phases

### Phase A — safe Bot API features
Implement command registry/aliases, per-chat state, callbacks, veto, ask, steps, reminders, promises, jokes, time, text effects, cancellation, and PDF/metadata processing using existing stores and adapters. Add tests for authorization, replay protection, idempotency, rate limits, expiry, and callback ownership.

### Phase B — moderation and media workflows
Implement filters, pin/ban only with verified admin rights, consent-based file swap, and encrypted attachment workflow. Add explicit warnings for Telegram-side limits and file retention.

### Phase C — optional local MTProto adapter
Evaluate a maintained MTProto client and its licensing/support status. Keep it a separate optional process with local OS-keyring session storage, explicit interactive login by the owner, no session export, and a narrow allowlist of features unavailable through Bot API. It must not be required for ordinary bot operation.

### Phase D — integration and release
Run the full Python and Worker suites, inspect migration requirements, create a reviewed PR, then deploy only after CI and production preflight. Verify actual Telegram interactions separately; source merge alone is not proof of live behavior.

## Acceptance criteria

- `/help` and `/capabilities` accurately distinguish active, partial, configured, and planned commands.
- Every command is tested for owner/non-owner and private/group contexts.
- Every scheduled or repeated action has an expiry and reliable stop path.
- No second production poller is introduced.
- No credentials or session material appear in logs, commits, D1, or chat.
- Worker and HUB boundaries remain unchanged unless an explicit reviewed integration change is required.
