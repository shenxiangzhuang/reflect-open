# Reflect fork management

Noema is a standard GitHub fork of [`team-reflect/reflect-open`](https://github.com/team-reflect/reflect-open). The objective is a thin fork that can merge upstream continuously while keeping Noema-specific Agent behavior isolated.

## Remotes and branches

| Name or branch                 | Purpose                         |
| ------------------------------ | ------------------------------- |
| `upstream`                     | Official Reflect repository     |
| `origin`                       | `shenxiangzhuang/reflect-open`  |
| `legacy`                       | Previous Electron Noema history |
| `master`                       | Noema release line              |
| `codex/<feature>`              | Noema feature work              |
| `sync/reflect-<yyyy-mm-dd>`    | One complete upstream merge     |
| `upstream/<fix-or-feature>`    | Clean upstream contribution     |

Do not merge the unrelated Electron history into the fork. Its final state is retained on `legacy/electron-0.2.0`; migrate selected behavior and tests as ordinary Noema commits.

## Sync workflow

```bash
git fetch upstream --prune --tags
git switch master
git pull --ff-only origin master
git switch -c sync/reflect-YYYY-MM-DD
git merge --no-ff upstream/master
```

Every sync uses a normal pull request and updates [Reflect sync log](reflect-sync-log.md). Public `master` is never rebased. Feature branches may rebase on the newly synced `master`.

When conflicts occur, prefer upstream behavior and reconnect Noema through its adapter. If the same shared file conflicts twice, move Noema logic behind a smaller integration point. Regenerate lockfiles instead of hand-merging them.

## Contribution and licensing

Generic editor, Markdown, accessibility, cross-platform, and typed bridge fixes should be contributed upstream from a clean `upstream/master` branch. Noema product semantics stay in the fork.

Keep Reflect's MIT `LICENSE` and copyright notice intact. [NOTICE.md](../../NOTICE.md) records the fork and Noema additions. Copied third-party code retains its original attribution.

## Required verification

For each sync, run:

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm test --run <affected-tests>
pnpm build
pnpm --filter @reflect/desktop sidecar
cargo test --workspace
```

Also verify Mentor/Domain session isolation, read-only note tools, proposal-only edits, `private: true`, and the editor's core keyboard and Markdown interactions.
