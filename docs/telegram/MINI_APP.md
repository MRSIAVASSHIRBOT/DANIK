# Telegram Mini App

## Purpose

The DANIK Mini App is the owner's private workspace, opened from the Telegram chat menu or the bot profile's **Open App** button. It provides task, note and reminder management, a searchable command directory and the Fraso publishing draft flow; ordinary assistant conversation remains in Telegram chat.

## Production URL

`https://mr-siavash-el-ir-bot.mrsiavashirbot.workers.dev/app`

This route is served by the existing `mr-siavash-el-ir-bot` Worker. It does not create a second Telegram update consumer, change the webhook, add a Worker binding, or require a D1 migration.

## Production release status

Cloudflare's deployment API read-back on 2026-12-24 confirms Worker version `8bb020b6-0100-45bd-a96a-0c20a6c220bc` is serving 100% of traffic in deployment `ec7803ad-386a-4d5f-af82-bfa0ed82003f`, sourced from main commit `d33f2c15c0686443f52de028c1aa856d5cf58e0a`. The post-merge deployment workflow verified Worker bindings, compatibility date, Cron, `/health` and `/ready`. The redesigned `/app` HTML and inline JavaScript are covered by the Worker test suite. This does not prove an owner-device Telegram browser session or visual/CRUD acceptance; those still require a real Telegram client session.

## Initial capabilities

- Read the owner's open DANIK tasks; create and complete a task.
- Read, create, and delete encrypted DANIK notes.
- Read, create, and cancel pending DANIK reminders.
- Show a redesigned Persian RTL workspace with responsive navigation, quick actions, live summary counts, light/dark Telegram theme support and accessible keyboard-operated tabs.
- Keep the everyday Telegram command menu compact while preserving the complete owner command catalogue in the authenticated Mini App directory.

The app reads and writes the existing `NATIVE_DB` tables. The current interface is a presentation-layer update; it does not change the underlying storage model or migration requirements. Task titles, note contents, and reminder text are encrypted with the existing `QUEUE_ENCRYPTION_KEY` before insertion and decrypted only after server-side Telegram validation.

## Authentication and privacy

- The browser sends Telegram's raw `initData` in the `X-Telegram-Init-Data` request header.
- The Worker checks Telegram's HMAC signature, rejects duplicate keys, and enforces the existing 15-minute authentication window.
- The configured bot owner ID is checked server-side. The client cannot choose an owner ID or scope.
- API responses use `no-store`; no credential is placed in a URL or browser storage.
- The HTML has a restrictive Content Security Policy, Telegram-only frame ancestors, and no third-party API calls.
- User input is rendered as text, not HTML.

DANIK task, note and reminder records are local to this Telegram runtime. They are separate from records managed by the optional local SIA integration.

## Local Bridge liveness

The owner-only `GET /mini-app/api/connection` endpoint reports two separate signals:

- Local Bridge liveness: the timestamp of the most recent authenticated Bridge pull. The Worker records it only after HMAC, timestamp, and one-time nonce validation. The UI considers the Bridge online for 45 seconds.
- Hub pairing projection: the local EL_AI consumer periodically calls the Hub's authenticated `/integrations/telegram/status` endpoint, then includes only the validated status, allowlisted scopes, and check timestamp in its signed Bridge pull. The Worker stores this non-secret projection and marks it stale after 90 seconds without a fresh Hub check.

Possible Hub states are `authenticated`, `not_paired`, `disabled`, `unavailable`, and `scope_missing`. A successful status response must include `status:read`; scopes are shown only for authenticated status. This display is informational only: every actual Hub operation is still independently authorized by the Hub. No access token, refresh token, or owner credential is sent to Cloudflare, stored in D1, or exposed to the browser. The Worker never connects directly to the local Hub.

## API

- `GET /mini-app/api/dashboard`
- `POST /mini-app/api/tasks`, `PATCH /mini-app/api/tasks/:id`
- `POST /mini-app/api/memories`, `DELETE /mini-app/api/memories/:id`
- `POST /mini-app/api/reminders`, `PATCH /mini-app/api/reminders/:id`

All API routes require a fresh, valid owner `initData` header. JSON bodies are size-limited and use strict allowlisted properties.

## BotFather setup

The Worker also configures a **per-owner private-chat menu button** when the owner sends `/start` or `/menu`. It uses Telegram's `setChatMenuButton` API with the existing Worker token and points only the owner's chat to the URL below. Public chats do not receive this owner-only entry. This avoids requiring a global BotFather menu-button setting for the owner workflow.

For an optional profile-level Main Mini App deep link, BotFather can additionally be configured with this URL:

`https://mr-siavash-el-ir-bot.mrsiavashirbot.workers.dev/app`

The app route is independent from `/telegram/webhook`. The latter remains the Telegram update ingress and must not be used as the Mini App URL.
