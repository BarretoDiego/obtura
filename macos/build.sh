#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"

# Serializa builds concorrentes do mesmo checkout.
LOCK="$PWD/.build.lock"
while ! mkdir "$LOCK" 2>/dev/null; do sleep 1; done
cleanup() {
  rm -rf "${ICONSET_TMP:-}" 2>/dev/null || true
  rmdir "$LOCK" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

ROOT="$(cd .. && pwd)"
DIST="$PWD/dist"
APP="$DIST/Obtura.app"
RES="$APP/Contents/Resources"
MACOS="$APP/Contents/MacOS"
VERSION=$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" Info.plist)
ARCH="$(uname -m)"
TARGET="${ARCH}-apple-macos14.0"

CI_ONLY=0
INSTALL=0
for arg in "$@"; do
  case "$arg" in
    --ci) CI_ONLY=1 ;;
    --install) INSTALL=1 ;;
    *) echo "Uso: $0 [--ci] [--install]" >&2; exit 2 ;;
  esac
done

echo "Building Obtura $VERSION ($TARGET)…"
rm -rf "$DIST"
mkdir -p "$RES" "$MACOS"

# 1. Native SwiftUI app
swiftc -O -swift-version 5 -target "$TARGET" -parse-as-library \
  -o "$MACOS/Obtura" $(find Sources -name '*.swift' | sort)

# 2. App icon (iconset temporário fora de dist/)
ICON="$ROOT/app/assets/brand/icon.png"
ICONSET_TMP="$(mktemp -d "${TMPDIR:-/tmp}/obtura-iconset.XXXXXX")"
ICONSET="$ICONSET_TMP/AppIcon.iconset"
mkdir -p "$ICONSET"
for spec in \
  "16 icon_16x16.png" \
  "32 icon_16x16@2x.png" \
  "32 icon_32x32.png" \
  "64 icon_32x32@2x.png" \
  "128 icon_128x128.png" \
  "256 icon_128x128@2x.png" \
  "256 icon_256x256.png" \
  "512 icon_256x256@2x.png" \
  "512 icon_512x512.png" \
  "1024 icon_512x512@2x.png"; do
  set -- $spec
  sips -z "$1" "$1" "$ICON" --out "$ICONSET/$2" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$RES/AppIcon.icns"
rm -rf "$ICONSET_TMP"
ICONSET_TMP=""

# 3. Embedded Rust Companion + web assets + licenses
SERVER_BIN="$ROOT/server/target/release/obtura-server"
if [ ! -x "$SERVER_BIN" ]; then
  echo "Building obtura-server release binary…"
  cargo build --release --locked --manifest-path "$ROOT/server/Cargo.toml"
fi
cp "$SERVER_BIN" "$RES/obtura-server"
chmod +x "$RES/obtura-server"
cp obtura-server-wrapper.sh "$RES/obtura-server-wrapper.sh"
chmod +x "$RES/obtura-server-wrapper.sh"
cp -R "$ROOT/web" "$RES/web"
cp LEIA-ME.md "$RES/LEIA-ME.md"
cp "$ROOT/LICENSE" "$RES/LICENSE"
cp "$ROOT/THIRD-PARTY-NOTICES.md" "$RES/THIRD-PARTY-NOTICES.md"
cp Info.plist "$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" "$APP/Contents/Info.plist" >/dev/null 2>&1 || true
plutil -lint "$APP/Contents/Info.plist" >/dev/null

# 4. Ad-hoc signature + selftest
codesign --force --deep --sign - "$APP" >/dev/null 2>&1 || true
"$MACOS/Obtura" --selftest

if [ "$CI_ONLY" = "1" ]; then
  echo "ci build ok: $APP"
  exit 0
fi

# 5. ZIP + DMG
ditto -c -k --keepParent "$APP" "$DIST/Obtura-$VERSION.zip"
STAGE="$DIST/dmg-stage"
rm -rf "$STAGE"
mkdir -p "$STAGE"
/usr/bin/ditto "$APP" "$STAGE/Obtura.app"
ln -s /Applications "$STAGE/Applications"
hdiutil create -volname "Obtura" -srcfolder "$STAGE" -ov -format UDZO "$DIST/Obtura-$VERSION.dmg" >/dev/null
rm -rf "$STAGE"
cp "$DIST/Obtura-$VERSION.dmg" "$DIST/obtura-macos-${ARCH}.dmg"

echo "app: $APP"
echo "zip: $DIST/Obtura-$VERSION.zip"
echo "dmg: $DIST/Obtura-$VERSION.dmg"
echo "asset: $DIST/obtura-macos-${ARCH}.dmg"

if [ "$INSTALL" = "1" ]; then
  DEST="/Applications/SelfStream Hub/Obtura.app"
  mkdir -p "$(dirname "$DEST")"
  rm -rf "$DEST"
  /usr/bin/ditto "$APP" "$DEST"
  echo "installed: $DEST"
fi
