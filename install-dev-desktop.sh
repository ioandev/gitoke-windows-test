#!/bin/bash

# Gitoke Development Desktop Integration Installer
# This script installs desktop files and icons for local development

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ICON_DIR="$SCRIPT_DIR/src-tauri/icons"
LOCAL_APPS="$HOME/.local/share/applications"
LOCAL_ICONS="$HOME/.local/share/icons/hicolor"

# Detect the binary location
if [ -f "$SCRIPT_DIR/src-tauri/target/release/gitoke" ]; then
    BINARY_PATH="$SCRIPT_DIR/src-tauri/target/release/gitoke"
    echo "Found release binary: $BINARY_PATH"
elif [ -f "$SCRIPT_DIR/src-tauri/target/debug/gitoke" ]; then
    BINARY_PATH="$SCRIPT_DIR/src-tauri/target/debug/gitoke"
    echo "Found debug binary: $BINARY_PATH"
else
    echo "Warning: Binary not found. You may need to build first with 'yarn tauri build' or 'yarn tauri dev'"
    echo "Creating desktop file anyway for future use..."
    BINARY_PATH="$SCRIPT_DIR/src-tauri/target/release/gitoke"
fi

# Create directories if they don't exist
mkdir -p "$LOCAL_APPS"
mkdir -p "$LOCAL_ICONS"/{16x16,32x32,48x48,128x128,256x256,512x512,scalable}/apps

echo "Installing icons..."

# Install PNG icons
if [ -f "$ICON_DIR/16x16.png" ]; then
    cp "$ICON_DIR/16x16.png" "$LOCAL_ICONS/16x16/apps/gitoke.png"
fi

if [ -f "$ICON_DIR/32x32.png" ]; then
    cp "$ICON_DIR/32x32.png" "$LOCAL_ICONS/32x32/apps/gitoke.png"
fi

if [ -f "$ICON_DIR/48x48.png" ]; then
    cp "$ICON_DIR/48x48.png" "$LOCAL_ICONS/48x48/apps/gitoke.png"
fi

if [ -f "$ICON_DIR/128x128.png" ]; then
    cp "$ICON_DIR/128x128.png" "$LOCAL_ICONS/128x128/apps/gitoke.png"
fi

if [ -f "$ICON_DIR/icon.png" ]; then
    cp "$ICON_DIR/icon.png" "$LOCAL_ICONS/256x256/apps/gitoke.png"
fi

if [ -f "$ICON_DIR/512x512.png" ]; then
    cp "$ICON_DIR/512x512.png" "$LOCAL_ICONS/512x512/apps/gitoke.png"
fi

# Install SVG icon (scalable)
if [ -f "$ICON_DIR/icon.svg" ]; then
    cp "$ICON_DIR/icon.svg" "$LOCAL_ICONS/scalable/apps/gitoke.svg"
    echo "Installed SVG icon for scalable support"
fi

# Create desktop file
echo "Creating desktop file..."
cat > "$LOCAL_APPS/gitoke.desktop" << EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Gitoke
Comment=Git repository viewer and manager
Categories=RevisionControl;Development;
Exec=$BINARY_PATH
Icon=gitoke
Terminal=false
StartupWMClass=gitoke
EOF

# Make desktop file executable (some environments require this)
chmod +x "$LOCAL_APPS/gitoke.desktop"

echo "Desktop file created at: $LOCAL_APPS/gitoke.desktop"

# Update icon cache
echo "Updating icon cache..."
if command -v gtk-update-icon-cache &> /dev/null; then
    gtk-update-icon-cache -f -t "$LOCAL_ICONS" 2>/dev/null || true
    echo "Icon cache updated"
else
    echo "Warning: gtk-update-icon-cache not found. Icon cache not updated."
    echo "You may need to install gtk3 or gtk4 tools."
fi

# Update desktop database
if command -v update-desktop-database &> /dev/null; then
    update-desktop-database "$LOCAL_APPS" 2>/dev/null || true
    echo "Desktop database updated"
fi

echo ""
echo "✓ Installation complete!"
echo ""
echo "The gitoke desktop integration has been installed for the current user."
echo "Binary path: $BINARY_PATH"
echo ""
echo "To see the app in your launcher, you may need to:"
echo "  1. Restart your compositor/desktop environment"
echo "  2. Run: killall -HUP niri (for Niri compositor)"
echo "  3. Wait a few seconds for the cache to refresh"
echo ""
echo "To run the app:"
echo "  - Search for 'Gitoke' in your application launcher"
echo "  - Or run directly: $BINARY_PATH"
echo ""
