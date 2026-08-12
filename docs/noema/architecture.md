# Noema architecture

Noema is a thin product fork of Reflect. The fork preserves Reflect's editor, daily notes, navigation, search, backlinks, settings, sync, Mac, and iOS behavior. Noema adds a per-note Mentor without replacing those foundations.

## Product boundary

- Markdown files remain the source of truth for notes, links, tags, and graph relationships.
- Each persisted note owns one Mentor session and one independent session for every enabled Domain Agent.
- Mentor handles interaction, routing, and Domain Agent coordination; it does not produce domain answers.
- Domain Agents answer through read-only note search and read tools.
- Agent sessions live outside the graph and cannot contribute note facts or derived graph state.
- An Agent may propose an edit, but only an explicit user action applies it through the existing Reflect editor.
- `private: true` blocks note content from every external Agent or model call.

## Code boundary

```text
packages/noema-agent/              Mentor, Domain Agents, prompts, sessions, tools
apps/desktop/src/noema/            Reflect UI integration and client state
apps/desktop/src-tauri/src/noema/  Narrow native persistence primitives
```

Noema changes shared Reflect files only at stable composition points: provider mounting, current-note context, settings registration, reviewed editor proposals, and typed native commands. Editor behavior and design-system components remain upstream code.

## Current implementation

- The existing Reflect desktop and mobile note surfaces mount a collapsible Mentor section without changing Meowdown or editor commands.
- Mentor and the enabled General Domain Agent run through pi Agent. The transport reuses Reflect's selected provider, API key handling, and provider fetch policy.
- Mentor can only delegate or stay silent. The Domain Agent has Reflect's existing privacy-filtered search and read tools; neither Agent has note-write, filesystem, or shell access.
- Each note and Agent role has an independent append-only JSONL session under the operating system's Noema application-data directory.
- Direct AI edits are not implemented. When edit proposals are added, acceptance must still pass through the ordinary editor.

## Dependency direction

```text
Reflect desktop UI -> Noema UI adapter -> @noema/agent
@noema/agent -> injected note/session/provider capabilities
Noema Tauri commands -> app-data session files and OS services
```

The Agent package must not import React, Tauri, or Reflect UI components. Native commands expose narrow typed capabilities; they do not reproduce Electron's main process or provide general shell access.

## Migration status

1. Complete: keep the upstream app and editor behavior intact.
2. Complete: add the isolated Agent package and persistent session adapter.
3. Complete: integrate Mentor into existing desktop and mobile note context surfaces.
4. Next: add Domain Agent settings and reviewable edit proposals when product behavior is specified.
5. Release work: apply Noema branding, bundle identifiers, and signing through configuration overlays without renaming upstream internals.

Each step must keep upstream editor interactions working and remain mergeable with `upstream/master`.
