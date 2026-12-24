# Flappy 3.0.0 verification record

## Data preservation

The project contained eight legacy messages. Each role and content field matched after migration and a managed restart. The original JSON, .env, SDK bearer file, connection descriptor and private task file matched the extracted pre-upgrade backup byte for byte. The avatar served from the final build matched the original V2 PNG. No V1 credentials were imported.

The pre-upgrade archive was extracted to a separate directory and 5,776 files compared. All nine entries in Flappy-2.0.zip matched the separate V2 directory. V1 included seven entries, including three private SDK files. V1, archived V2 and the working application carried the same SDK binary. Historical verification concerns archive contents. Old applications were not run against active data.

## Executed checks

| Check | Result |
| --- | --- |
| Node 24.19.0 and npm 11.17.0 | Installed environment used |
| TypeScript and production Vite build | Passed. Vite reported client directive warnings in lucide-react. Both layout checks rendered the icons |
| npm audit | No reported vulnerabilities at verification time |
| npm test | 11 passed, 0 failed |
| Chrome via Playwright | All twelve pages checked for overflow at 1440 × 940 and 390 × 844. Task creation and completion, fact creation, chat Markdown, HTML blocking, stop, resume and theme exercised |
| Official SDK check, active installation | Authentication and protocol 1 passed on 127.0.0.1 with conversation default |
| Official SDK test and dashboard streaming | Completed with real local llama3.2 and a disposable SDK identity. The model recalled Java from controlled test history. The final streaming test received 65 frames |
| Startup and restart | Direct Node launch, PowerShell 7 restart, diagnostics, backup and repeated status passed. Loopback listeners verified on 8879 and 8880 |
| Snapshots | Signed snapshots created on the active installation. Restore, pre-restore protection, cloud reset and tamper rejection exercised on disposable data |
| Privacy | Indexed paths and Git blobs checked against secret patterns and local key values. No remote publication |

The 11 automated cases cover configuration and port validation, authentication and origin checks, CSRF, request limits, controlled provider switching and fallback, history migration and persistence, memory CRUD, streaming, concurrency, stop across SDK and browser, cancellation of queued work, restart, timeout recovery, file restrictions, path validation, actual text PDF extraction, indexing and retrieval, signed recovery and port conflicts. Provider doubles exercise failure scenarios. Tests use isolated directories, temporarily generated credentials and loopback ports. Two early restart checks reused closed HTTP sockets. They were corrected to open fresh transport connections and then passed.

## Verification boundaries

- Recheck with the physical LOOI Robot. The SDK cannot observe its connection state. The original hardware interaction predates this upgrade.
- No live paid provider requests, automatic sign-in registration, update installation or destructive replacement of production data were performed.
- Windows PowerShell 5.1 local script execution was restricted. PowerShell 7 ran the management commands without a policy change. The npm entry points are available.
- A local automated check cannot establish protection against all secret patterns or untrusted software on the same account. See SECURITY.md.
