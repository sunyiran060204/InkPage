#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
stage="$(mktemp -d "${TMPDIR:-/tmp}/inkpage.XXXXXX")"
trap 'rm -r "$stage"' EXIT
app="$stage/墨页.app"
mac="$app/Contents/MacOS"
res="$app/Contents/Resources"
target="${1:-$PWD/build/墨页.app}"
if [[ "$target" != "$PWD/build/墨页.app" && "$target" != "$PWD/build/test/墨页.app" ]]; then
    echo 'Expected a local build or test destination.' >&2
    exit 1
fi
mkdir -p "$mac" "$res/docs" "$stage/InkPage.iconset" "$(dirname "$target")"
cp Info.plist "$app/Contents/"
swift icon.swift "$stage/InkPage.iconset"
iconutil --convert icns "$stage/InkPage.iconset" --output "$res/InkPage.icns"
node art.cjs
cp examples/*.md examples/山水.svg "$res/docs/"
cp src/index.html src/ui.css LICENSE "$res/"
node bundle.cjs "$res"
flags=(-swift-version 5 -target arm64-apple-macos14.0)
if [[ "$target" == "$PWD/build/test/墨页.app" ]]; then
    /usr/libexec/PlistBuddy -c 'Set :CFBundleIdentifier local.inkpage.moye.test' "$app/Contents/Info.plist"
    /usr/libexec/PlistBuddy -c 'Delete :CFBundleDocumentTypes' "$app/Contents/Info.plist"
    /usr/libexec/PlistBuddy -c 'Delete :UTImportedTypeDeclarations' "$app/Contents/Info.plist"
    swiftc "${flags[@]}" -D TESTING src/main.swift src/pdf.swift tests.swift -o "$mac/InkPage"
else
    swiftc "${flags[@]}" -O src/main.swift src/pdf.swift -o "$mac/InkPage"
fi
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
if [[ -e "$target" ]]; then
    if [[ ! -f "$target/Contents/MacOS/InkPage" || -L "$target" ]]; then
        echo "Refusing to replace an unexpected target at $target" >&2
        exit 1
    fi
    mv "$target" "$stage/previous.app"
fi
mv "$app" "$target"
du -sh "$target"
