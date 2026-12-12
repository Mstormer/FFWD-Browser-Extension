#!/bin/bash
# Builds the Safari Web Extension app (no Xcode UI needed): run python3 build.py first.
# Output: build/Safari-App/FFWD Extension.app (ad-hoc signed; see INSTALL.md for what Safari needs).
set -eu
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
OUT=build/Safari-Xcode
APP_ID=com.amplifyinteractions.ffwd.extension
[[ -d $OUT ]] && /usr/bin/trash "$OUT"
xcrun safari-web-extension-packager build/Safari --project-location "$OUT" --app-name "FFWD Extension" \
  --bundle-identifier "$APP_ID" --swift --macos-only --copy-resources --no-open --no-prompt --force >/dev/null
P="$OUT/FFWD Extension"
cp native/SafariWebExtensionHandler.swift "$P/FFWD Extension Extension/"
# Make the app's ID the parent of the extension's ID, and match FFWD's minimum macOS.
for f in "$P/FFWD Extension.xcodeproj/"project.xcproj "$P/FFWD Extension.xcodeproj/"project.pbxproj; do
  [[ -f $f ]] || continue
  /usr/bin/sed -i '' -e "s/com.amplifyinteractions.ffwd.FFWD-Extension;/$APP_ID;/" \
    -e "s/\"com.amplifyinteractions.ffwd.FFWD-Extension\"/\"$APP_ID\"/" \
    -e 's/MACOSX_DEPLOYMENT_TARGET\(["]*\)\([:=]\) *"*[0-9.]*"*/MACOSX_DEPLOYMENT_TARGET\1\2 "14.2"/' "$f"
done
xcodebuild -quiet -project "$P/FFWD Extension.xcodeproj" -scheme "FFWD Extension" -configuration Release \
  -derivedDataPath "$OUT/DerivedData" CODE_SIGN_IDENTITY="${CODE_SIGN_IDENTITY:--}" CODE_SIGN_STYLE=Manual \
  DEVELOPMENT_TEAM="${DEVELOPMENT_TEAM:-}" ENABLE_HARDENED_RUNTIME=YES CODE_SIGN_INJECT_BASE_ENTITLEMENTS=NO OTHER_CODE_SIGN_FLAGS="--timestamp" build
mkdir -p build/Safari-App
[[ -d "build/Safari-App/FFWD Extension.app" ]] && /usr/bin/trash "build/Safari-App/FFWD Extension.app"
cp -R "$OUT/DerivedData/Build/Products/Release/FFWD Extension.app" build/Safari-App/
echo "Built build/Safari-App/FFWD Extension.app"
