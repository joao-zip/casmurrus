#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN_SRC="$ROOT_DIR/src-tauri/target/release/casmurrus"
BIN_DIR="$HOME/.local/bin"
ICON_DIR_128="$HOME/.local/share/icons/hicolor/128x128/apps"
ICON_DIR_256="$HOME/.local/share/icons/hicolor/256x256/apps"
DESKTOP_DIR="$HOME/.local/share/applications"

if [ ! -f "$BIN_SRC" ]; then
  echo "Compilando Casmurrus (release)..."
  (cd "$ROOT_DIR" && npm run tauri build -- --no-bundle)
fi

mkdir -p "$BIN_DIR" "$ICON_DIR_128" "$ICON_DIR_256" "$DESKTOP_DIR"

install -m 755 "$BIN_SRC" "$BIN_DIR/casmurrus"
install -m 644 "$ROOT_DIR/src-tauri/icons/128x128.png" "$ICON_DIR_128/casmurrus.png"
install -m 644 "$ROOT_DIR/src-tauri/icons/icon.png" "$ICON_DIR_256/casmurrus.png"

cat > "$DESKTOP_DIR/casmurrus.desktop" <<EOF
[Desktop Entry]
Name=Casmurrus
Comment=Caderno Markdown minimalista e offline-first
Exec=$BIN_DIR/casmurrus
Icon=casmurrus
Terminal=false
Type=Application
Categories=Office;Utility;TextEditor;
StartupWMClass=casmurrus
EOF

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$DESKTOP_DIR" || true
fi

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "$HOME/.local/share/icons/hicolor" 2>/dev/null || true
fi

echo "Casmurrus instalado com sucesso!"
echo "  Binário: $BIN_DIR/casmurrus"
echo "  Atalho:  $DESKTOP_DIR/casmurrus.desktop"
