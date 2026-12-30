#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
testdir="$PWD/build/test"
mkdir -p "$testdir"
bash build.sh "$testdir/墨页.app"
"$testdir/墨页.app/Contents/MacOS/InkPage" "$testdir"
