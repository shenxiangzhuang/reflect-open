# Changelog

This file records user-visible Noema changes. Reflect's upstream release notes remain in `apps/desktop/CHANGELOG.md`; this file records only Noema's product delta.

## [Unreleased]

### Added

- Added a per-note Mentor to the existing desktop and mobile note context. Mentor routes substantive answers through an independent General Domain Agent.
- Persisted complete Mentor and Domain Agent sessions as append-only JSONL records outside the Markdown graph.
- Reused Reflect's configured AI provider and read-only note tools while enforcing `private: true` before Agent or model access.

### Changed

- Started the Noema rebuild from the complete Reflect Open `d28041e` experience while retaining the previous Electron implementation on the legacy branch.

<!-- Use Added, Changed, Deprecated, Removed, Fixed, or Security. Skip refactors, tests, and internal documentation. -->
