# Changelog

All notable changes to PromptForge are documented here.

## 1.0.1 — 2026-12-13

Polishing, robustness, and packaging pass over both editions. The desktop
edition (`desktop/`, PyQt6) is committed to the repository for the first time
in this release; it was audited alongside the web app and shares its JSON
backup format.

### Folder hierarchy (web + desktop)

- Folders that the tree walk from the root can never reach — orphans whose
  parent is missing, and members of parent cycles in corrupt data — are now
  promoted to the top level instead of silently disappearing (their prompts
  were unreachable in the folder view). Cycle back-edges are not followed.
- `recalculateDepths` / `recalculate_depths` now resolve depths with a
  memoized linear algorithm instead of re-walking the parent chain (and, on
  desktop, rebuilding the id map) for every folder. Semantics are unchanged:
  results match `getFolderDepth` on roots, missing parents, self-loops,
  cycles, and tails leading into cycles (verified against 300 randomized
  graphs). A 20,000-folder chain now resolves in ~35 ms (web).
- Backup import validates folder hierarchies with the same memoized approach,
  so deep hierarchies stay linear; duplicate prompt tags are de-duplicated
  on import in both apps.

### Extensions (web + desktop)

- A transform that throws is now skipped (logged on web) and the remaining
  extensions still run on the last good text, instead of aborting the whole
  pipeline. Disabled extensions still never run or even evaluate.

### Web app

- Detail view no longer holds a stale prompt snapshot: find & replace and
  folder deletion now reflect immediately in the open prompt.
- Find & Replace results are invalidated when the search text/options change
  (previously "Replace All" could act on matches computed for a different
  pattern), patterns that can match the empty string are refused, and the
  pattern builder is shared between Find and Replace All.
- Prompt testing: non-JSON responses are shown raw instead of failing with a
  parse error; HTTP errors include a body excerpt; stale endpoint selections
  fall back to the active endpoint; closing the dialog reliably cancels and
  unsticks the loading state.
- "Save last chat response" never saves the welcome greeting or an error
  reply as a prompt.
- API settings: URL validation (http/https) on add/edit, a warning toast
  where edits previously failed silently, deleting the active endpoint
  promotes the next one, and header values are typed into a password field.
- Copy-content button reports success/failure instead of failing silently;
  folder badges render their selected background for oklch colors (the
  appended alpha suffix was invalid CSS there); prompt editor computes
  folder depths once instead of per dropdown row, trims titles, and clears
  the tag input between prompts; delete-undo restores the prompt at its
  original position; library imports are capped at 10 MB before parsing.
- CSS bundle: dropped 56 unused Radix palettes (only slate/blue/violet are
  referenced) and de-duplicated the theme/index layers —
  built stylesheet 291 KB → 187 KB, theme unchanged.

### Desktop app

- Removed the dead, broken `PromptList` class (referenced undefined names).
- Test/chat requests now actually receive the cancellation event.
- API header rows keep the exact header name in item data instead of parsing
  it back out of display text; endpoint URLs are validated; deleting the
  active endpoint promotes the next one; Find & Replace gained the web app's
  Clear button; the prompt editor requires a title and content; export
  failures are surfaced instead of crashing; view/tag filtering no longer
  rebuilds the whole folder tree; library imports are capped at 10 MB.
- `MainWindow.save()` no longer recomputes depths twice (the store already
  does).

### Packaging & CI

- Version bumped to 1.0.1 in lockstep (npm package, desktop `__init__` and
  `pyproject.toml`, `.deb` filename). The `.deb` builds cleanly and was
  verified with `dpkg-deb --info`/`-c`.
- CI gained a desktop job: headless PyQt6 tests plus a `.deb` build on every
  push/PR. Dependabot now also watches GitHub Actions and desktop pip
  dependencies.
- `npm audit` is clean (0 vulnerabilities) and no in-range dependency updates
  are pending. Remaining `npm outdated` entries are major-version bumps
  (eslint 10, framer-motion 15, vite 8, react-resizable-panels 4, …) which
  are deliberately left for separate, tested upgrades rather than included
  in a polishing pass.

### Tests

- Web: 21 → 25 tests (folder promotion/cycle depths, throwing-extension
  isolation, deep-chain import with tag de-duplication).
- Desktop: 17 → 21 tests (same coverage on the Python port).
