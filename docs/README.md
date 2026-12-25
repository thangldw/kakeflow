# KakeFlow documentation

This directory contains the current project documentation for the canonical repository, `thangldw/kakeflow`.

| Document | Purpose |
| --- | --- |
| [Architecture](ARCHITECTURE.md) | Runtime boundaries, data flow, trust model and compatibility policy. |
| [Operations](OPERATIONS.md) | Build, release, updater and repository maintenance procedures. |
| [Security](SECURITY.md) | Supported versions, private reporting and prohibited data. |
| [v1.5.1 release notes](releases/v1.5.1.md) | Current macOS arm64 desktop release. |
| [v1.5.0 release notes](releases/v1.5.0.md) | Previous macOS arm64 desktop release. |
| [v1.4.0 release notes](releases/v1.4.0.md) | macOS arm64 desktop installation, manual-upgrade steps and verification evidence. |
| [v1.3.0 release notes](releases/v1.3.0.md) | Published 2026-11-21: macOS arm64 desktop installation, manual-upgrade steps and verification evidence. Installed-upgrade proof on a real profile remains to be recorded. |

Project-wide policies remain at the repository root: [README](../README.md), [Contributing](../CONTRIBUTING.md), [Code of Conduct](../CODE_OF_CONDUCT.md), [Changelog](../CHANGELOG.md) and [Apache License 2.0](../LICENSE).

Documentation rules:

- Treat the source code and executable tests as authoritative when prose differs.
- Update Japanese, English and Vietnamese user-facing claims together.
- Use Mermaid source for maintained diagrams; do not commit generated diagram screenshots.
- Use only synthetic financial examples. Never commit personal receipts, statements, account numbers or local databases.
- Keep historical release notes and compatibility code when they are required to install, restore or migrate supported data.
