# Flappy 3.0 implementation record

- [x] Inventory v2, environment keys, local ports, SDK interfaces and data layout.
- [x] Verify extracted pre-upgrade backup byte for byte before editing.
- [ ] Preserve SDK directory and migrate eight history entries into SQLite.
- [ ] Share policy, cancellation, provider routing and health across clients.
- [ ] Build authenticated control center and local data tools.
- [ ] Exercise failure paths, restore, SDK transport, model and browser.
- [ ] Document operations, limitations and release checks.
- [ ] Owner verifies a new interaction on the physical robot.

## Upgrade findings

The original service used a single busy flag, unvalidated environment settings, a rolling JSON file and no dashboard. SDK preview.6 owns its private task store, authentication, descriptor and loopback HTTP server. Preserve the default conversation ID and connection metadata. Keep bulk data, credentials, the third-party archive and operational output outside Git. Local Ollama was available before upgrade. The dashboard and agent ports were free.
