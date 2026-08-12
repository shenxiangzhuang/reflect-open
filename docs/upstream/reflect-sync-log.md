# Reflect sync log

Entries are newest first. Each entry records the exact upstream state, Noema landing point, relevant changes, conflicts, exclusions, and verification.

## 2026-08-12 · initial fork · unreleased after v0.9.0

- Reflect commit: `d28041ea3839a1d38051dbeb54e3eea8158159ba`
- Upstream range: `initial..d28041ea3839a1d38051dbeb54e3eea8158159ba`
- Noema landing: GitHub fork `shenxiangzhuang/reflect-open` at the same commit; Mentor foundation branch `codex/noema-mentor-foundation`
- Content: complete current Reflect desktop and iOS app, Meowdown editor UX, daily notes, search, backlinks, tasks, chat, capture, and sync behavior
- Noema adaptations and conflicts: none in the fork baseline
- Excluded upstream behavior: none
- Verification: fork ancestry and zero-diff baseline verified; `pnpm check`, `pnpm build`, and the Noema package/native tests passed

<!--
## YYYY-MM-DD · Reflect <version-or-unreleased>

- Reflect commit: `<full-sha>`
- Upstream range: `<previous-full-sha>..<current-full-sha>`
- Noema landing: PR #<number>, merge commit `<sha>`
- Content:
  - <relevant upstream change>
- Noema adaptations and conflicts:
  - <resolution or none>
- Excluded upstream behavior:
  - <behavior and reason or none>
- Verification:
  - `<command>`
  - <manual result>
-->
