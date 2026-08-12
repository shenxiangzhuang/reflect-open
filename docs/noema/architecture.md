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

## Dependency direction

```text
Reflect desktop UI -> Noema UI adapter -> @noema/agent
@noema/agent -> injected note/session/provider capabilities
Noema Tauri commands -> app-data session files and OS services
```

The Agent package must not import React, Tauri, or Reflect UI components. Native commands expose narrow typed capabilities; they do not reproduce Electron's main process or provide general shell access.

## Migration order

1. Keep the upstream app building unchanged.
2. Add the isolated Agent package and persistent session adapter.
3. Integrate Mentor into the existing Reflect right-side surface.
4. Add settings and reviewable edit proposals.
5. Apply Noema branding through configuration overlays without renaming upstream internals.

Each step must keep upstream editor interactions working and remain mergeable with `upstream/master`.
