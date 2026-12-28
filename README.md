# DANIK

**Telegram-first assistant and interaction layer for the MR_SIAVASH ecosystem**

DANIK is the ecosystem's Telegram-facing product. Its Python runtime owns Telegram update intake, identity/access checks, command routing, conversations, message delivery and local integrations. An optional Cloudflare Worker provides webhook ingress, Telegram Mini App delivery and a bounded bridge to an owner-controlled local runtime.

The Python distribution keeps the internal package name mr-siavash-el-ai and the CLI name el-ai. These are implementation identifiers; the product repository is DANIK.

> Source-code support, deployed Worker configuration, a connected Telegram account and a successful end-to-end Telegram acceptance test are separate states. This README does not claim that every optional integration is live merely because its code exists.

## Product responsibilities

DANIK owns:
- Telegram Bot API integration and update processing.
- Public/owner access policy, command routing and user-facing responses.
- Conversation sessions and delivery state in its configured runtime.
- Telegram Mini App entry points and interaction flows.
- Bounded media/document processing.
- Optional Business Companion workflows.
- Optional KHERADVAR and SIA adapters through explicit contracts.

KHERADVAR remains the authority for shared private memory, central task orchestration and policy-controlled cross-project execution. DANIK does not directly access the KHERADVAR database.

## Runtime architecture

### Python Telegram runtime
The Python package supports a local long-polling runtime. It validates updates, applies the configured access policy, routes commands and messages, manages delivery state, and invokes registered handlers.

### Cloudflare Telegram Edge Worker
The Worker under cloudflare/telegram-edge/ provides the optional edge transport and Mini App boundary:
- Telegram webhook ingress and request validation.
- Native Cloudflare runtime endpoints and D1-backed state where configured.
- Telegram WebApp initData verification for Mini App requests.
- Owner-controlled bridge queue and bounded task/file handoff.
- Delivery and retry safety mechanisms.
- Optional Business Companion endpoints and state transitions.

The Worker is a transport/runtime component of DANIK, not a fifth ecosystem product.

### Local bridge
The optional Windows-side bridge connects approved Worker jobs to the local Python runtime. It uses a signed/encrypted protocol and a pull-driven design; the Worker does not open an inbound connection to the user's PC. Credentials for KHERADVAR or SIA adapters remain in the local OS credential store when those adapters are enabled.

Do not run a second Telegram polling connection while operating the same bot in the configured webhook/bridge mode.

## User-facing capabilities in source

The current source and tests cover the following capability groups. Availability to a specific Telegram user still depends on runtime mode, configured credentials, access policy and external service status.

### Commands and interaction
- Start/help and capability catalogue.
- Inline query preparation.
- Poll creation and quiz-style questions.
- Daily Wordle-style word game and trivia.
- Habit and reminder workflows.
- Pomodoro focus timer.
- Bookmarks and saved links.
- Personal profile/preferences and achievement/leaderboard features.
- Conversation sessions and contextual interaction.
- Owner-only diagnostics and integration commands.

The full Persian user guide and command syntax are maintained in docs/telegram/USER_GUIDE_FA.md.

### Media and document tools
The source includes bounded handlers and tests for:
- Image generation through the configured image-provider adapter.
- Image transformations such as grayscale, blur, sharpen and rotation.
- OCR and QR-code reading.
- PDF processing and compression.
- ZIP archive inspection.
- Document/file shelf operations.
- Audio spatial processing and the optional HRTF path.
- OpenMontage project import/export workflows where the optional bridge is configured.

File size, format, duration and processing limits apply. These tools do not imply unrestricted access to the user's device or arbitrary file-system paths.

### Telegram Mini App and spatial audio
The Worker serves authenticated Telegram WebApp flows. The Mini App includes browser-side audio decoding/spatial processing for supported 3D/8D choices and communicates with the Worker using validated Telegram WebApp identity.
- Processing depends on browser codec support, available device memory and supported input limits.
- The documented Mini App flow does not require the Windows PC for the supported phone-side audio path.
- A Mini App page being present does not prove that BotFather's menu button is configured or visible; verify it in Telegram.

### Owner productivity and native runtime
The Cloudflare-native runtime includes owner-focused productivity state such as tasks, notes and reminders, with a Persian RTL owner Mini App at /app. These native records are separate from KHERADVAR canonical memory and task state.

### Telegram Business Companion
The repository contains owner-controlled Business connection state, event processing, reply authorization and Worker-side Business workflows.
- Connection rights are checked before reply delivery.
- Stale or disabled connection state must not authorize a reply.
- AI-assisted reply drafting is intended to remain reviewable and owner-controlled.
- Emergency pause and policy controls are part of the Business workflow surface.

A connected Business account and actual incoming-message/reply acceptance must be tested with the owner's Telegram account. Code presence or Worker deployment alone is not proof of a successful live Business conversation.

## KHERADVAR and SIA integrations

Optional integrations are explicit and independently gated:
- KHERADVAR pairing uses the documented versioned contract and owner-controlled pairing flow.
- KHERADVAR private context, tasks and tools are not exposed to public users by default.
- SIA/Windows Agent operations require the local bridge to be running and the relevant scope to be granted.
- Sensitive actions retain the appropriate owner approval step.
- The Cloudflare Worker does not store KHERADVAR owner access/refresh tokens.
- Native DANIK tasks/notes/reminders are not automatically the same data as KHERADVAR memory/tasks.

See docs/architecture/overview.md, docs/architecture/hub-toolregistry-telegram-auth-boundary.md and docs/operations/cloudflare-local-agent-bridge-runbook.md.

## Local explainer-video renderer

An optional local renderer based on Manim Community Edition is included as an independent tool. It is not imported into normal Telegram bot startup and is not required for ordinary bot operation.

Install the optional dependency:

    python -m pip install -e ".[video-manim]"

See tools/manim_video/README.md for system prerequisites, CLI usage, rendering bounds and scene-authoring rules. A Persian-capable font must be installed on the render host for reliable Arabic-script typography.

## Requirements

- Python 3.11 or newer.
- A Telegram bot token for the selected runtime.
- A configured local state directory and supported credential store.
- Node.js/npm and Cloudflare tooling only when developing or deploying the edge Worker.
- Optional audio, HRTF and Manim dependencies only for those specific features.
- Optional owner-configured KHERADVAR/SIA endpoints and credentials for those integrations.

## Install and run the Python runtime

    python -m venv .venv
    # Activate the virtual environment first.
    python -m pip install --upgrade pip
    python -m pip install -e ".[dev]"
    cp .env.example .env

Start the local polling runtime:

    python -m el_ai

The installed command is:

    el-ai

Optional extras:

    python -m pip install -e ".[audio]"
    python -m pip install -e ".[hrtf]"
    python -m pip install -e ".[video-manim]"

Configure only the variables required by the selected mode. Never commit .env, bot tokens, provider keys, pairing codes or credential exports.

## Read-only preflight

Before starting a configured runtime:

    el-ai doctor
    el-ai doctor --json

The preflight checks local configuration and filesystem prerequisites without proving that a Telegram token is valid or that remote services are reachable. It does not replace a live acceptance test.

## Cloudflare Worker development

The edge Worker is maintained in cloudflare/telegram-edge/. Its README, NATIVE_RUNTIME.md, package scripts, Wrangler examples, migrations and runbooks are the source of truth for Worker-specific setup.

Typical development sequence:
1. Install Worker package dependencies from its directory.
2. Configure a local-only Wrangler environment using the supplied example files.
3. Apply only the documented local D1 schema/migrations.
4. Run Worker tests and bridge contract tests.
5. Configure Telegram webhook and production bindings only through the reviewed deployment procedure.

Do not copy production secrets into local files or run production D1 migrations as part of a local test.

## Development and tests

    python -m pip install -e ".[dev]"
    pytest
    ruff check src tests

Run Worker tests from the edge directory using its package scripts:

    cd cloudflare/telegram-edge
    npm install
    npm test

The repository CI also contains Python, Worker, security, Scorecard and optional video-render smoke workflows. A passing CI run does not validate Telegram webhook configuration, a real Business account, BotFather settings or an owner device.

## Production and deployment evidence

The previous README recorded a Cloudflare production read-back dated **2026-12-12**: Worker version 82 was receiving 100% of traffic and the source annotation matched the then-current main commit. Several owner-side acceptance checks remained separate.

The repository has changed since that checkpoint. Therefore:
- The 2026-12-12 Worker version is historical release evidence, not proof that the current main commit is deployed.
- Do not assume the current webhook, Mini App menu button, Business account, KHERADVAR pairing or bridge consumer is live without a fresh read-back.
- Do not rerun additive D1 schema changes blindly; inspect the actual schema and migration ledger first.
- A green __PRESERVE_GITKHERADVAR__ Actions run does not prove an end-to-end Telegram round trip.

Use docs/operations/production-release-checkpoint-2026-12-09.md, docs/operations/runbook.md and cloudflare/telegram-edge/README.md as dated operational references. Refresh them after a verified deployment.

## Security and privacy boundaries

- Apply the configured access policy before processing messages or media.
- Owner-only commands and private data must not leak into public chats.
- Validate Telegram WebApp initData before trusting Mini App identity.
- Validate file type, size and payload structure before processing attachments.
- Use bounded retries, idempotent update handling and delivery-state tracking.
- Keep bot/provider credentials in environment secret stores or OS credential stores, not source code.
- Keep KHERADVAR and SIA credentials out of the Cloudflare Worker.
- Require explicit owner review for publishing, device operations and other consequential actions.
- Do not treat model output as executable instructions.

See docs/security/threat-model.md, docs/trust-provenance.md and docs/operations/preflight.md.

## Repository map

    src/el_ai/                       Python runtime and Telegram capabilities
    src/el_ai/telegram/              access, routing, conversations, delivery and handlers
    src/el_ai/integrations/          KHERADVAR, SIA, FARASOO Gateway and credential adapters
    cloudflare/telegram-edge/src/    Telegram Edge Worker and native runtime
    cloudflare/telegram-edge/test/   Worker, Mini App, bridge and D1 tests
    cloudflare/telegram-edge/migrations/
                                     Worker and Native D1 schema history
    contracts/                       versioned integration contracts
    tools/manim_video/               optional local explainer renderer
    tests/                           Python unit/integration tests
    docs/                            architecture, security, operations and Telegram guides
    .github/workflows/               CI, deployment and security workflows

## License and third-party components

Review repository license metadata and each optional dependency's license before redistribution. Manim, model files, fonts, codecs and other third-party assets may have independent license and attribution requirements.
