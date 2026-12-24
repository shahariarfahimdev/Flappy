# Release inventory and recovery

The active working copy is C:\Users\Owner\Projects\Flappy. Historical folders and ZIPs stay untouched in Projects. A sibling Flappy-Releases directory separates recovered source from private material.

| Location inside Flappy-Releases | Contents |
| --- | --- |
| History/v1.0.0 | Three source and package files extracted from V1 |
| History/v2.0.0 | Original V2 source, UI, avatar, example configuration, package files and documentation |
| History/Flappy-v3.0.0.zip | Git source export of the annotated 3.0.0 tag |
| History/Flappy-history.bundle | Local Git refs and both source lineages |
| Private-Recovery | Restricted original ZIPs, SDK tarball, pre-upgrade original.tar, checksums and a signed V3 database recovery set |

The original V1 ZIP includes private records. Never use that archive to replace the active connector. V2 folder and archive matched entry by entry. All three SDK tarballs matched. Private-Recovery was created with access for the owner and SYSTEM. The history directory contains personal branding. Keep it private too. The source tags intentionally exclude the third-party SDK package. Neither historical program is intended to be run against current data.

## Recover a 3.0 snapshot

1. Keep the working SDK directory. Preserve a copy of the current installation in restricted storage before repair. A running service can create a signed database snapshot. Stop it before copying raw database, WAL or SDK files.
2. For normal recovery, use Settings and select a snapshot. Type RESTORE when prompted. For command-line recovery use the exact filename with `pwsh.exe -NoProfile -File .\scripts\Flappy.ps1 Restore snapshot-N.sqlite`. The running service verifies the file, preserves a pre-restore snapshot and restores only application tables. It does not change SDK files or restore cloud authorization.
3. For a replacement installation, stage it in a separate private directory. Restore the source, matching SDK tarball, .env and original agent-data from the trusted backup. Use the saved V3 runtime/backup.key and its matching backups/snapshot-N.sqlite and .mac pair. Keep each under the same relative directory. Build with npm ci and npm run build. Start only after the old process is offline, then restore from Settings. The dashboard login key can be generated afresh. Verify the SDK check, model and history before pairing hardware.
4. A restored snapshot intentionally preserves the current audit log and emergency state. If moving to a fresh database, keep the original snapshot as a read-only audit archive. Recheck safety settings and sign-in registration.

## Recover the complete pre-upgrade installation

The verified original is also under Flappy/backups/pre-v3-20261224-035440. The source archive and extracted verification tree were compared across all 5,776 files, including node_modules, the original .env, agent-data and JSON memory. Use the sibling private copy if the working folder is unavailable.

- Stop the active service. Check the archive against SHA256SUMS.txt in the restricted directory. Extract original.tar into a new empty private folder using Windows tar.exe. Never unpack it on top of a live installation.
- Inspect only filenames and checksums when handling secrets. Ensure agent-data/token.private, the descriptor, tasks, .env and memory/conversations.json are present. Use one active copy of that identity.
- Run the recovered application with Node 24 and verify the read-only SDK check before reconnecting. The active pre-upgrade build predates the Control Center. To return to V3, stop the older instance and start the original upgraded folder.

## Git

The existing working baseline was committed on main before V3 changes. Historical V1 and V2 form a separate recovered lineage with annotated tags. The local integration baseline is v2.0.0-local. A bundle allows local repository recovery with `git clone Flappy-history.bundle Flappy-Recovered`. Do not push or publish without owner approval. Target private account is shahariarfahimdev. Verify the index with npm.cmd run review and inspect the diff before adding any remote.
