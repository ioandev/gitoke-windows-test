# Changing the Gitoke Icon

This guide explains how to update the application icon for Gitoke, whether you're starting with an SVG or PNG source file.

## Prerequisites

You'll need ImageMagick installed for PNG generation:

```bash
# On CachyOS/Arch
sudo pacman -S imagemagick

# Verify installation
magick --version
```

## Option 1: Starting with an SVG Icon

If you have a vector SVG icon (recommended for best quality):

### Step 1: Replace the SVG file

```bash
# Copy your new icon to the icons directory
cp /path/to/your/new-icon.svg src-tauri/icons/icon.svg
```

### Step 2: Generate all PNG sizes from SVG

```bash
cd src-tauri/icons

# Generate all required PNG sizes with RGBA format
magick icon.svg -resize 16x16 -alpha on PNG32:16x16.png
magick icon.svg -resize 32x32 -alpha on PNG32:32x32.png
magick icon.svg -resize 48x48 -alpha on PNG32:48x48.png
magick icon.svg -resize 128x128 -alpha on PNG32:128x128.png
magick icon.svg -resize 256x256 -alpha on PNG32:icon.png
magick icon.svg -resize 512x512 -alpha on PNG32:512x512.png

# Generate 128x128@2x (high DPI version)
magick icon.svg -resize 256x256 -alpha on PNG32:128x128@2x.png
```

### Step 3: Generate platform-specific formats

```bash
# Generate macOS icon (.icns)
magick icon.svg -resize 1024x1024 -alpha on PNG32:icon-1024.png
png2icns icon.icns icon-1024.png
rm icon-1024.png  # Clean up temporary file

# Generate Windows icon (.ico) with multiple sizes
magick icon.svg -define icon:auto-resize=256,128,64,48,32,16 -alpha on icon.ico
```

**Note:** If you don't have `png2icns`, you can use Tauri's icon generator instead:
```bash
cd ../..  # Return to project root
yarn tauri icon src-tauri/icons/icon.svg
```

### Step 4: Install desktop integration

```bash
# Return to project root if not already there
cd /home/ioan/Documents/repos/gitoke

# Run the installation script
./install-dev-desktop.sh
```

### Step 5: Refresh your desktop environment

```bash
# For Niri compositor
killall -HUP niri

# Or restart your compositor/desktop environment
```

---

## Option 2: Starting with a PNG Icon

If you have a high-resolution PNG icon (minimum 512x512 recommended):

### Step 1: Replace the base PNG file

```bash
# Copy your new icon (should be at least 512x512 or 1024x1024)
cp /path/to/your/new-icon.png src-tauri/icons/icon.png

# Verify it has RGBA format
file src-tauri/icons/icon.png
# Should show: "PNG image data, ... 8-bit/color RGBA"

# If it doesn't have RGBA, convert it:
cd src-tauri/icons
magick icon.png -alpha on PNG32:icon.png
```

### Step 2: Generate all required PNG sizes

```bash
cd src-tauri/icons

# Generate all required sizes with RGBA format
magick icon.png -resize 16x16 -alpha on PNG32:16x16.png
magick icon.png -resize 32x32 -alpha on PNG32:32x32.png
magick icon.png -resize 48x48 -alpha on PNG32:48x48.png
magick icon.png -resize 128x128 -alpha on PNG32:128x128.png
magick icon.png -resize 512x512 -alpha on PNG32:512x512.png

# Generate 128x128@2x (high DPI version)
magick icon.png -resize 256x256 -alpha on PNG32:128x128@2x.png
```

### Step 3: Generate platform-specific formats

```bash
# Generate macOS icon (.icns)
magick icon.png -resize 1024x1024 -alpha on PNG32:icon-1024.png
png2icns icon.icns icon-1024.png
rm icon-1024.png  # Clean up temporary file

# Generate Windows icon (.ico) with multiple sizes
magick icon.png -define icon:auto-resize=256,128,64,48,32,16 -alpha on icon.ico
```

**Note:** If you don't have `png2icns`, you can use Tauri's icon generator instead:
```bash
cd ../..  # Return to project root
yarn tauri icon src-tauri/icons/icon.png
```

### Step 4: (Optional) Create SVG version

For best scalability on modern compositors like Niri, consider creating an SVG version:

```bash
# You can use an online converter or a tool like potrace
# For example, using an online tool:
# 1. Upload icon.png to https://convertio.co/png-svg/
# 2. Download the result as icon.svg
# 3. Place it in src-tauri/icons/icon.svg

# Or use ImageMagick to trace (results may vary):
magick icon.png icon.svg
```

### Step 5: Install desktop integration

```bash
# Return to project root if not already there
cd /home/ioan/Documents/repos/gitoke

# Run the installation script
./install-dev-desktop.sh
```

### Step 6: Refresh your desktop environment

```bash
# For Niri compositor
killall -HUP niri

# Or restart your compositor/desktop environment
```

---

## Quick Command Reference

### All-in-one: Generate all icons from SVG

```bash
cd src-tauri/icons
magick icon.svg -resize 16x16 -alpha on PNG32:16x16.png && \
magick icon.svg -resize 32x32 -alpha on PNG32:32x32.png && \
magick icon.svg -resize 48x48 -alpha on PNG32:48x48.png && \
magick icon.svg -resize 128x128 -alpha on PNG32:128x128.png && \
magick icon.svg -resize 256x256 -alpha on PNG32:icon.png && \
magick icon.svg -resize 256x256 -alpha on PNG32:128x128@2x.png && \
magick icon.svg -resize 512x512 -alpha on PNG32:512x512.png && \
magick icon.svg -define icon:auto-resize=256,128,64,48,32,16 -alpha on icon.ico
cd ../.. && ./install-dev-desktop.sh
```

### All-in-one: Generate all icons from PNG

```bash
cd src-tauri/icons
magick icon.png -resize 16x16 -alpha on PNG32:16x16.png && \
magick icon.png -resize 32x32 -alpha on PNG32:32x32.png && \
magick icon.png -resize 48x48 -alpha on PNG32:48x48.png && \
magick icon.png -resize 128x128 -alpha on PNG32:128x128.png && \
magick icon.png -resize 256x256 -alpha on PNG32:128x128@2x.png && \
magick icon.png -resize 512x512 -alpha on PNG32:512x512.png && \
magick icon.png -define icon:auto-resize=256,128,64,48,32,16 -alpha on icon.ico
cd ../.. && ./install-dev-desktop.sh
```

---

## Troubleshooting

### Icons don't appear after installation

1. **Update icon cache manually:**
   ```bash
   gtk-update-icon-cache -f -t ~/.local/share/icons/hicolor
   update-desktop-database ~/.local/share/applications
   ```

2. **Restart Niri compositor:**
   ```bash
   killall -HUP niri
   ```

3. **Check if icons are RGBA format:**
   ```bash
   file src-tauri/icons/*.png
   ```
   All should show "8-bit/color RGBA"

### Tauri build fails with "icon is not RGBA" error

Regenerate the problematic icon with RGBA format:

```bash
cd src-tauri/icons
magick <icon-name>.png -alpha on PNG32:<icon-name>.png
```

### Icon appears blurry

Make sure you're starting with a high-resolution source (at least 512x512 for PNG, or vector SVG).

---

## File Checklist

After changing the icon, you should have these files in `src-tauri/icons/`:

- [ ] `icon.svg` (scalable vector, recommended)
- [ ] `icon.png` (256x256, RGBA)
- [ ] `16x16.png` (RGBA)
- [ ] `32x32.png` (RGBA)
- [ ] `48x48.png` (RGBA)
- [ ] `128x128.png` (RGBA)
- [ ] `128x128@2x.png` (256x256, RGBA, high DPI)
- [ ] `512x512.png` (RGBA)
- [ ] `icon.ico` (Windows format)
- [ ] `icon.icns` (macOS format)
- [ ] All Windows/UWP specific icons (Square*.png, StoreLogo.png)

The Windows/UWP icons can be regenerated using:
```bash
yarn tauri icon src-tauri/icons/icon.png
```

---

## Notes for CachyOS + Niri + Noctalia

- The SVG icon (`icon.svg`) is preferred for scalability in modern compositors like Niri
- Icons are installed to `~/.local/share/icons/hicolor/` which Noctalia should recognize via the GTK3 icon theme fallback
- The installation script updates the GTK icon cache automatically
- Desktop file is installed to `~/.local/share/applications/gitoke.desktop`
