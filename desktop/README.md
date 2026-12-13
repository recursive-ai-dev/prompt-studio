# PromptForge Desktop (Debian)

A standalone native GUI for Debian/Ubuntu — a PyQt6 port of the PromptForge
web app in the repository root. No browser, Node, or web server required.

**Why PyQt6 over GTK?** Both were options on the target machine. PyQt6 was
chosen because it works identically across GNOME/KDE/XFCE, has mature
tree/list drag-and-drop and dialog support for the folder sidebar, and the
system package (`python3-pyqt6`) is available on Debian stable. GTK4/libadwaita
would look more GNOME-native but is more verbose and less portable across
desktop environments.

## Install

### .deb (recommended)

```bash
cd desktop
./packaging/build-deb.sh          # builds dist/promptforge_1.0.1_all.deb
sudo apt install ./dist/promptforge_1.0.1_all.deb
promptforge                        # or launch “PromptForge” from your menu
```

The package installs the Python sources to
`/usr/lib/python3/dist-packages/promptforge/` and depends on system
`python3` + `python3-pyqt6`.

### From source

```bash
sudo apt install python3-pyqt6     # Debian/Ubuntu system packages
# or: pip install PyQt6            # in a virtualenv
cd desktop
python3 -m promptforge
# or install as a command:
pip install .
promptforge
```

## Data

- Library file: `$XDG_DATA_HOME/promptforge/library.json`
  (default `~/.local/share/promptforge/library.json`; override with
  `PROMPTFORGE_DATA_DIR`). Writes are atomic (temp file + rename).
- API endpoint headers are stored unencrypted in that file and masked in the
  UI — avoid real secrets on shared machines (same caveat as the web app).
- A damaged library file is kept as `library.broken.json` and the app starts
  empty instead of crashing.

## Import / export

Backups use the web app's format exactly
(`{"version": 1, "prompts": [...], "folders": [...]}`), so a library exported
from the web app imports here and vice versa. Imports are validated whole
(duplicate IDs, folder-hierarchy cycles, dangling folder references are
rejected) and copied in with fresh IDs.

## Extensions

Web extensions are JavaScript; the desktop analogue is a Python module with
the same shape (`name`, `description`, `version`, plus `transform(text)` or
`register(context)` with `context.add_transform(...)`). Source is stored in
the library and re-evaluated on load, disabled extensions never run. Like the
web app, extension code runs unrestricted — only load code you trust
(Tools → Extensions shows an example).

## Notes vs. the web app

- The AI chat panel sends the same conversation prompt to your *active API
  endpoint* (the web app used a hosted LLM). Configure one under
  Tools → API Settings.
- Prompt testing posts `{"prompt": ..., "model": "gpt-4"}` with your
  endpoint's headers, 30 s timeout, cancellable by closing the dialog.
- Find & replace supports literal (verbatim) and regex modes; regex group
  references use Python `\1` syntax instead of `$1`.
- A folder whose parent is missing, or that sits in a parent cycle (corrupt
  data), is promoted to the top level rather than disappearing from the
  tree — same behaviour as the web app. Imports are capped at 10 MB.

## Tests

```bash
cd desktop
QT_QPA_PLATFORM=offscreen python3 -m pytest tests/ -q
# or, without pytest:
QT_QPA_PLATFORM=offscreen python3 -m unittest discover -s tests
```

## Layout

```
promptforge/
├── __main__.py      # entry point (python3 -m promptforge)
├── main_window.py   # library/detail views, folder tree, menus
├── tools.py         # API config, test prompt, find/replace, extensions, chat dialogs
├── dialogs.py       # prompt editor, folder, color picker
├── store.py         # JSON persistence (XDG, atomic) + backup import/export
├── folder_utils.py  # tree building, depth derivation, move guards
├── findreplace.py   # library-wide find & replace logic
├── extensions.py    # Python extension loading/hydration/transforms
├── network.py       # endpoint requests (RequestWorker thread) + chat extraction
├── models.py        # Prompt/Folder/APIEndpoint/ChatMessage/Extension
└── theme.py         # dark stylesheet
packaging/           # .desktop entry, icon, launcher, build-deb.sh
tests/               # unit + headless GUI smoke tests
```
