#!/usr/bin/env bash
# Build Spotifit for Android: web bundle -> app assets -> APK.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(dirname "$here")"
assets="$here/app/src/main/assets/www"
web="$root/dist-mobile"

export JAVA_HOME="${JAVA_HOME:-C:/Program Files/Microsoft/jdk-21.0.11.10-hotspot}"
gradle="${GRADLE_BIN:-gradle}"

echo "1/5 youtube worker"
cd "$root"
./node_modules/.bin/vite build --config android-mobile/shell/vite.worker.config.ts

echo "2/5 web bundle (mobile CSP)"
SPOTIFIT_MOBILE_SHELL=1 ./node_modules/.bin/vite build --base=./ --outDir dist-mobile

echo "3/5 copy to the apk assets"
rm -rf "$assets"
mkdir -p "$assets"
cp -r "$web"/. "$assets"/
cp "$here/shell/native-bridge.js" "$assets/native-bridge.js"
cp "$here/shell/dist/youtube-worker.js" "$assets/youtube-worker.js"

echo "4/5 add the shell scripts to index.html"
python - "$assets/index.html" <<'PY'
import sys

path = sys.argv[1]
html = open(path, encoding="utf-8").read()
tags = (
    '<script src="./native-bridge.js"></script>\n'
    '    <script src="./youtube-worker.js"></script>'
)
if "youtube-worker.js" not in html:
    head = html.index("<head>") + len("<head>")
    html = html[:head] + "\n    " + tags + html[head:]
    open(path, "w", encoding="utf-8").write(html)
PY

echo "5/5 apk"
"$gradle" -p "$here" assembleDebug --no-daemon
ls -la "$here/app/build/outputs/apk/debug/app-debug.apk"
