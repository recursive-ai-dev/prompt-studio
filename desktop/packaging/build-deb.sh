#!/bin/bash
# Build a standalone .deb for Debian/Ubuntu.
#
# The package installs the pure-Python app under
# /usr/lib/python3/dist-packages/promptforge and depends on the system
# python3-pyqt6 — no venv, browser, or Node runtime needed at install or
# run time. Output: desktop/dist/promptforge_<version>_all.deb
set -euo pipefail

cd "$(dirname "$0")/.."

VERSION="$(sed -n 's/^__version__ = "\(.*\)"/\1/p' promptforge/__init__.py)"
if [ -z "$VERSION" ]; then
    echo "error: could not read __version__ from promptforge/__init__.py" >&2
    exit 1
fi

ARCH="all"
PKG="promptforge_${VERSION}_${ARCH}.deb"
OUT_DIR="dist"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

mkdir -p "$STAGE/usr/lib/python3/dist-packages/promptforge"
mkdir -p "$STAGE/usr/bin"
mkdir -p "$STAGE/usr/share/applications"
mkdir -p "$STAGE/usr/share/icons/hicolor/scalable/apps"
mkdir -p "$STAGE/usr/share/doc/promptforge"
mkdir -p "$STAGE/DEBIAN"
chmod 0755 "$STAGE" "$STAGE/DEBIAN"

cp promptforge/*.py "$STAGE/usr/lib/python3/dist-packages/promptforge/"
install -m 0755 packaging/promptforge "$STAGE/usr/bin/promptforge"
install -m 0644 packaging/promptforge.desktop "$STAGE/usr/share/applications/"
install -m 0644 packaging/promptforge.svg \
    "$STAGE/usr/share/icons/hicolor/scalable/apps/promptforge.svg"
cp ../LICENSE "$STAGE/usr/share/doc/promptforge/copyright"
printf 'PromptForge desktop edition (see /usr/share/doc/promptforge/copyright).\n' \
    > "$STAGE/usr/share/doc/promptforge/README.Debian"

cat > "$STAGE/DEBIAN/control" <<EOF
Package: promptforge
Version: $VERSION
Section: utils
Priority: optional
Architecture: $ARCH
Maintainer: PromptForge contributors
Depends: python3 (>= 3.11), python3-pyqt6 (>= 6.5)
Description: AI prompt engineering workspace (desktop edition)
 PromptForge is a standalone desktop application to organize, refine,
 and test AI prompts locally: nested folders, favorites, templates,
 tags, debounced search, find & replace across the library, API
 endpoint testing, an AI chat panel, Python extensions, and JSON
 import/export compatible with the web app.
EOF

chmod -R a+rX "$STAGE"  # mktemp dirs are 0700; package files must be world-readable

mkdir -p "$OUT_DIR"
dpkg-deb --build --root-owner-group "$STAGE" "$OUT_DIR/$PKG"
echo "Built $OUT_DIR/$PKG"
echo "Install with: sudo apt install ./$OUT_DIR/$PKG"
