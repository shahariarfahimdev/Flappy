<p align="center"><img src="dashboard/public/avatar.png" width="148" alt="Flappy"></p>

# Flappy · Personal AI Control Center

**A local Windows assistant for Shahariar Fahim, with Ollama, LOOI, and a private knowledge library.**

[Public website](https://shahariarfahimdev.github.io/Flappy/) · [Try the live demo](https://shahariarfahimdev.github.io/Flappy/#demo) · [Download source](https://github.com/shahariarfahimdev/Flappy/archive/refs/heads/main.zip) · [Security](SECURITY.md) · [Recovery](docs/RECOVERY.md) · [Changelog](CHANGELOG.md)

The public demo runs entirely in your browser with rule-based chat, editable sample memories and tasks, searchable notes, quizzes and simulated shortcuts. No login is required. Refresh to clear changes. The installed Windows dashboard runs on loopback and requires its own key. Visitors cannot reach your PC through the demo.

![Flappy Control Center in an isolated test environment](docs/control-center.png)

*Preview from a test instance. Its activity, ports and metrics are sample values.*

## What you can do

| Area | Features |
| --- | --- |
| AI Chat and AI Engines | Stream replies, retry, copy, export and select a local or explicitly authorized cloud model |
| Memory Center and Personality Studio | Review message-based suggestions, approve preferences, customize tone and choose presets |
| Knowledge Center | Upload multiple documents, preview passages, search with SQLite FTS5, study with quizzes or flashcards and ask across files |
| Task Manager | Plan the day using priorities, categories, due dates and completion filters |
| LOOI and Computer Control | Check the connector and grant individual Windows shortcuts to the dashboard or paired connector |
| Overview, Security, Diagnostics, Settings and About | Inspect latency, audit events, permissions and backups. Pause AI and shortcuts with emergency stop |

## Start from GitHub

For a new installation, clone the public repository into an empty directory. Keep the existing working copy if you already use Flappy.

```powershell
gh repo clone shahariarfahimdev/Flappy
Set-Location .\Flappy
```

**Required local dependency** — obtain the original LOOI Agent SDK preview.6 archive from your authorized distribution or private recovery set before installing. The SDK binary, device identity, real .env, login keys, memories, documents, logs and backups stay outside the repository. The instructions below cover installation and recovery.


## Daily use

Open PowerShell in the active installation.

```powershell
Set-Location "$HOME\Projects\Flappy"
npm.cmd run status
npm.cmd run key
```

Open [Control Center](http://127.0.0.1:8880), paste the key and clear the clipboard. The key command copies the local credential without printing it. Avoid clipboard history and device sync for secrets. Lock the dashboard from the sidebar when finished. Closing a tab alone leaves the session valid for up to 12 hours. Restarting invalidates sessions.

If the service is offline, start it with `npm.cmd start` in a dedicated terminal or `pwsh.exe -NoProfile -File .\scripts\Flappy.ps1 Start` in the background. Stop with `npm.cmd stop` or Ctrl+C in the foreground terminal. The background command writes dated logs. Ollama must be running separately. No installation or paid key is needed for the upgraded working copy.

## Clean installation or rebuild

1. Use Windows with Node.js 24.19 or newer, npm, Git and Ollama. Install the local llama3.2 model separately if absent. Check `ollama list` and the loopback endpoint on 11434.
2. For a source checkout, place the trusted original `looi-agent-sdk-0.1.0-preview.6.tgz` alongside package.json. It is deliberately outside Git. A preserved copy is in the sibling restricted recovery directory. Check its checksum against the local recovery manifest. Keep an existing .env and agent-data intact.
3. With Flappy stopped, run `pwsh.exe -NoProfile -File .\scripts\Flappy.ps1 Install`. Equivalent npm steps are `npm.cmd ci --ignore-scripts`, `npm.cmd run build`, `npm.cmd test`. Copy .env.example to .env only on a new installation. Use the original data directory for an existing connector identity.
4. Start Flappy. The initial run creates a local dashboard key and SQLite schema. Never start an old version against the active data. The task scheduler is optional and disabled unless separately enabled.

## Components

```mermaid
flowchart LR
  Browser[Control Center] -->|Session and CSRF| HTTP[Express 8880]
  Robot[LOOI Connector] -->|Bearer| SDK[LOOI SDK 8879]
  HTTP --> Policy[Authorization and emergency stop]
  SDK --> Policy
  Policy --> Engine[Conversation engine]
  Policy --> Local[Owner actions]
  Engine --> DB[(SQLite)]
  Local --> DB
  Engine --> Ollama[Ollama 11434]
  Engine -. explicit approval .-> Cloud[OpenAI or Gemini]
  SDK --> Store[Private SDK data]
```

```mermaid
sequenceDiagram
  participant U as Owner or connector
  participant E as Shared engine
  participant S as SQLite
  participant M as Selected model
  U->>E: Validated question
  E->>E: Check stop, rate, authorization and thread
  E->>S: Retrieve bounded history, preferences and selected passages
  S-->>E: Untrusted reference text
  E->>M: Instructions and context
  M-->>E: Streamed text
  E->>E: Filter, verify cancellation and permissions
  E->>S: Save completed turn if enabled and log timing
  E-->>U: Reply and document references
```

### Source map

| Location | Responsibility |
| --- | --- |
| agent.mjs | Single-instance lock, process lifecycle, SDK and dashboard |
| src/brain.mjs, providers.mjs | Queue, deadlines, cancellation, conversation context, adapters and local fallback |
| src/memory.mjs | Versioned SQLite, migration, search ranking and signed snapshots |
| src/security.mjs, server.mjs | Validation, authentication, audit events and local APIs |
| src/knowledge.mjs, pdf.mjs | Plain-text indexing and bounded PDF extraction in a worker |
| src/integrations.mjs | Explicitly registered local owner actions |
| dashboard/src | React, TypeScript, Markdown, syntax highlighting, icons, locally bundled fonts |
| scripts, tests | Windows lifecycle, secret checks, browser and service verification |

## Configuration and features

- **Environment**. Loopback ports come from LOOI_PORT and DASHBOARD_PORT. OLLAMA_HOST accepts only local HTTP on 11434. Defaults for model identifiers, name and memory use .env on initial migration. Later choices are saved in SQLite. The package supplies the running version. Legacy FLAPPY_VERSION, AI_PROVIDER and permission flags cannot change the release, turn on cloud access or enable tools. Keep credentials only in the local environment.
- **AI Engines**. Test discovery and choose an installed model. OpenAI and Gemini require OPENAI_API_KEY or GEMINI_API_KEY in .env, a service restart, separate authorization and explicit engine selection. Tests for cloud engines contact the vendor model list. Selection applies to both clients. Saved authorization persists across restarts. Revoke in Security Center to cancel pending calls and switch an active cloud engine to Ollama. Optional fallback only retries a failed cloud call locally before receiving any text. Provider model capabilities vary. OpenAI temperature is passed for GPT-4 models. Set timeouts, temperature and token budget here.
- **Chat**. The default conversation shares the LOOI history. New chats have separate histories. Select a thread, send with Enter, add a line with Shift+Enter, stop, retry, copy or export JSON. Retry adds another turn. Closing a running chat cancels generation. Long answers stream with a small screening delay. The local topics summary extracts recent user topics. Assistant responses never invoke tools.
- **Memory**. Old JSON messages migrate once into the default thread, using the file modification time because original timestamps were absent. They never become facts automatically. Save a note, preference or fact explicitly in Memory Center. Export JSON contains category and text pairs. Import accepts an array of up to 500 such objects within 512 KB. Duplicates cancel the batch. History is separate. Recall uses lexical matches and recent facts. Turning memory off stops recall and recording of new turns. Existing data remains viewable and manageable. Positive retention days expire older messages. Zero retains history. Clear removes active history and facts, leaving SDK records, original files and backups intact.
- **Personality Studio**. Choose one of six presets, customize name, style, tone, humor, formality, length and instructions, then save. Instructions cannot change permissions.
- **Knowledge**. Upload readable TXT, Markdown, JSON, CSV, text PDFs or common source files. Limits are 4 MiB, one million extracted characters per file and 200 PDF pages. The library holds up to 20 million characters. Search for terms, then select Ask. Include matching document terms. Up to six passages are sampled per question. Cloud document requests require per-question confirmation. Source numbers refer to passages. Review the cited text for accuracy. Scans need OCR elsewhere. Removing a document deletes indexed text, while earlier replies remain in chat.
- **Tasks**. Create, edit, filter, prioritize and complete local tasks. Plan my day prepares an editable chat draft with open tasks. Review it before sending. There are no external calendar changes or notifications.
- **Monitoring**. Overview and Diagnostics show measured connection checks, process uptime, host CPU and RAM, recent request events and successful reply latency. Local connectivity checks run every 30 seconds. Cloud checks are manual. Request counts cover completed, failed and cancelled generations logged since creation of the database. Early denials can appear separately in security events.

## LOOI reconnection

Keep the existing connector paired. Use `npm.cmd run diagnostics` for the SDK read-only check. If pairing is lost, select `agent-data/connect.looi-agent.json` in LOOI Connector. Never paste that file into chat. Connector display name and avatar are configured there. The SDK exposes one default conversation and runs only on loopback. For a physical check, ask the robot which programming language you prefer and confirm the expected answer. Transport success cannot establish robot status. Movement, facial expressions, camera, microphone, battery and sensors are outside this SDK interface.

## Windows operations

Run `pwsh.exe -NoProfile -File .\scripts\Flappy.ps1 ACTION` from this folder. The script uses PowerShell 5.1-compatible syntax. Use an installed host whose policy permits local scripts. Leave execution policy intact. The release machine allowed PowerShell 7 and restricted Windows PowerShell 5.1.

| Action | Behavior |
| --- | --- |
| Install | Install locked dependencies, build and test while stopped |
| Start, Stop, Restart | Background start, targeted authenticated shutdown, restart |
| Status, Diagnostics | Listener status, sign-in task check or SDK and Ollama diagnostics |
| Key | Copy the key locally |
| Backup | Make a signed SQLite snapshot while running |
| Restore snapshot-N.sqlite | Require explicit RESTORE and verify signature before replacing active data |
| Update | Update allowed dependency versions while stopped, rebuild, test and audit. Review the lockfile diff |
| EnableStartup | Requires ENABLE, registers a limited interactive sign-in task, ignores duplicate starts and retries failures three times |
| DisableStartup | Confirm removal of this installation's scheduled task |

The task uses the registering PowerShell host. No scheduler task was installed during development. Log files are retained under logs. Use npm.cmd run status, npm.cmd run backup, npm.cmd run key, npm.cmd start and npm.cmd stop where script execution is restricted.

## Recovery

In Settings create a snapshot or run `npm.cmd run backup`. The snapshot and matching .mac file stay under backups. Keep runtime/backup.key private and available. Restore through Settings after verifying the selected timestamp. Recovery creates a pre-restore snapshot, verifies integrity, restores messages, memories, tasks, documents and preferences within a transaction, clears cloud approvals and selects Ollama. Audit history and the emergency state are preserved. The snapshot cannot reconstruct SDK authentication. For full recovery see [the release runbook](docs/RECOVERY.md).

## Verification and troubleshooting

- `npm.cmd run build` checks TypeScript and builds static assets. `npm.cmd test` uses disposable storage, loopback listeners and controlled provider doubles. `npm.cmd run browser` needs installed Chrome and verifies desktop/mobile behavior. `npm.cmd run live` needs real local Ollama and exercises the official SDK test with a disposable connector identity and synthetic preference. `npm.cmd run review` checks Git's index for private paths and known secrets.
- If a port is occupied, check Status and the port owner. Stop only the managed instance or use distinct free ports. Changing LOOI_PORT requires updating the connector. Avoid starting multiple copies.
- On a missing model, start Ollama and test in AI Engines. Slow local models can require a longer timeout. On failed login, verify the exact numeric loopback URL and copy the current key again. Wait a minute after repeated login failures. To rotate the dashboard key, stop the app, securely archive the existing dashboard.key outside runtime, then restart.
- If the application fails to start, check Node version, .env, local SDK archive, build output and timestamped logs. Preserve the database, WAL, private keys and SDK directory before repairs. Never reset credentials as a first troubleshooting step.

See [SECURITY.md](SECURITY.md), [CHANGELOG.md](CHANGELOG.md), [verification](docs/VERIFICATION.md) and [LICENSE](LICENSE). Future integrations must have an official API, separately stored credentials, per-operation consent, an explicit handler, cancellation and tests. Calendar, web search, email, weather, notifications and account access are currently unavailable.

## Computer Control

Use the Computer Control page to enable individual Windows shortcuts. Each starts off. Dashboard only allows the Run button. Dashboard + LOOI also accepts the exact shortcut title from the authenticated connector, optionally prefixed with Flappy. Anyone able to speak through the connector can trigger enabled shortcuts. Model output, chat and documents cannot run them. Lock computer requires dashboard confirmation. Check Diagnostics for requests. A dispatch event confirms submission only. Emergency stop blocks new requests. Already launched applications stay open. Permissions persist independently of data snapshot restore.

## Knowledge and memory tools

In Knowledge Center choose Add starter guides or upload multiple files. The local SQLite full-text index ranks passages and filenames. Ask all files drafts a question for the entire library. Summarize, Quiz me and Flashcards draft prompts for one file. Press Send after reviewing. Use New chat to leave a document conversation. Passage references show retrieved evidence, which may cover only part of a document. Reopen the library and use Preview to check the numbered passages. The document selection is scoped to the current chat view and does not persist after reloading.

Memory Center offers Review my messages. It locally checks up to 250 recent short owner messages for explicit preferences and personal statements. Review, edit or skip each suggestion. Skip hides the suggestion for the current review. Only a save action creates a permanent fact. No documents or messages are automatically promoted to permanent memories.

## GitHub Pages

The public site is served from index.html, site/ and the original dashboard avatar on main. Run `node tests/pages.mjs` to check a local preview or `node tests/pages.mjs --online` to test the deployed page in fresh Chrome contexts. Keep personal data, credentials and SDK binaries out of this public repository.
