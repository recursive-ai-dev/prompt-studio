# PromptForge

An AI prompt engineering workspace: organize, refine, and test prompts in a single local-first app.

## Features

- **Prompt library** — create, edit, duplicate, favorite, and tag prompts; search with debounce, filter by tag, and sort by title or recency.
- **Folders** — nest folders in a tree with drag-and-drop moves, colors, per-folder prompt counts, and expand-on-hover. Folder depth is always derived from the hierarchy, so stale stored depths can never corrupt rendering.
- **AI assistant** — a built-in chat panel that helps you develop prompts with full conversation context.
- **Find & replace** — literal or regex, case-sensitive or not, across every prompt, with undo.
- **Prompt testing** — send any prompt to a configured API endpoint and inspect the raw response. Requests abort after 30 seconds or when the dialog closes.
- **Extensions** — load JavaScript modules that add prompt transforms, then apply the enabled ones to any prompt from its detail view. Disabled extensions never run.
- **Import / export** — back up the whole library as JSON; imports (capped at 10 MB) are validated, de-duplicated, and copied with fresh IDs so nothing collides with your existing data. Corrupt hierarchies can't hide data: folders whose parent is missing, or that sit in a parent cycle, are promoted to the top level in both editions.

## Getting started

```bash
npm install
npm run dev        # start the dev server
```

## Desktop edition (Debian)

A standalone PyQt6 GUI lives in [`desktop/`](desktop/README.md) — no browser
or Node runtime needed. On Debian/Ubuntu:

```bash
cd desktop
./packaging/build-deb.sh                          # dist/promptforge_1.0.1_all.deb
sudo apt install ./dist/promptforge_1.0.1_all.deb # or: sudo apt install python3-pyqt6 && python3 -m promptforge
```

It shares the web app's JSON backup format, so libraries move freely between
the two. See [`desktop/README.md`](desktop/README.md) for details.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check and production build |
| `npm run preview` | Preview the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript project check |
| `npm test` | Web unit tests (`node --test tests/*.test.mjs`); desktop tests: `QT_QPA_PLATFORM=offscreen python3 -m pytest desktop/tests/ -q` |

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
- CI runs on every push to `main` and every pull request (`.github/workflows/ci.yml`): lint, typecheck, tests, and build for the web app, plus the desktop test suite and a `.deb` build. Dependabot keeps npm dependencies updated daily and also watches GitHub Actions and the desktop's Python dependencies weekly.
- Current release: **1.0.1** — see [CHANGELOG.md](CHANGELOG.md).
