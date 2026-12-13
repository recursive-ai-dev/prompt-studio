# PromptForge

An AI prompt engineering workspace: organize, refine, and test prompts in a single local-first app.

## Features

- **Prompt library** — create, edit, duplicate, favorite, and tag prompts; search with debounce, filter by tag, and sort by title or recency.
- **Folders** — nest folders in a tree with drag-and-drop moves, colors, per-folder prompt counts, and expand-on-hover. Folder depth is always derived from the hierarchy, so stale stored depths can never corrupt rendering.
- **AI assistant** — a built-in chat panel that helps you develop prompts with full conversation context.
- **Find & replace** — literal or regex, case-sensitive or not, across every prompt, with undo.
- **Prompt testing** — send any prompt to a configured API endpoint and inspect the raw response. Requests abort after 30 seconds or when the dialog closes.
- **Extensions** — load JavaScript modules that add prompt transforms, then apply the enabled ones to any prompt from its detail view. Disabled extensions never run.
- **Import / export** — back up the whole library as JSON; imports are validated, de-duplicated, and copied with fresh IDs so nothing collides with your existing data.

## Getting started

```bash
npm install
npm run dev        # start the dev server
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check and production build |
| `npm run preview` | Preview the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript project check |
| `npm test` | Unit tests (`node --test tests/*.test.mjs`) |

## Project layout

```
src/
├── App.tsx                  # Top-level state, prompt/folder handlers, layout
├── components/              # UI components (editor, tree, chat, dialogs…)
├── lib/
│   ├── folder-utils.ts      # Tree building, depth recalculation, move guards
│   ├── library-backup.ts    # Zod-validated import/export
│   ├── extensions.ts        # Extension loading, hydration, transform pipeline
│   ├── hooks.ts             # Shared hooks (useDebouncedValue)
│   └── types.ts             # Core domain types
└── tests/ → tests/          # Unit tests live in /tests
```

## Notes on data & security

- Prompts, folders, endpoints, extensions, and chat history persist to browser storage via the Spark KV layer.
- API header values are stored unencrypted in local storage and are masked in the UI — avoid real secrets on shared machines.
- Extensions run as unrestricted JavaScript in the page. Only load code you trust; the Extension Manager warns about this before you add one.
- CI runs on every push to `main` and every pull request (`.github/workflows/ci.yml`): lint, typecheck, tests, and build. Dependabot keeps npm dependencies updated daily.
