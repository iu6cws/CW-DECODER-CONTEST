#!/bin/bash
# Compila CW DECODER CONTEST per Windows 64 bit (dal Mac) e prepara lo zip (IU6CWS 1.7.0).
# Uso:  bash build-win.sh
set -e
cd "$(dirname "$0")"
VER=$(node -p "require('./app/package.json').version")
# electron-packager 18 con Node 23 o più nuovo si ferma in silenzio mentre
# estrae Electron: lo facciamo girare con Node 22 (scaricato da npx, una volta).
PACKAGER="npx -y -p node@22 node ./node_modules/@electron/packager/bin/electron-packager.js"
OUT="$PWD/out"
DIR="$OUT/CW DECODER CONTEST-win32-x64"
ZIP="$OUT/CW-DECODER-CONTEST-$VER-win-x64.zip"

echo "== CW DECODER CONTEST $VER per Windows x64 =="
(cd web && npm install --no-audit --no-fund && npm run build)
(cd app && rm -rf web && cp -r ../web/dist web && npm install --no-audit --no-fund)
(cd app && $PACKAGER . "CW DECODER CONTEST" --platform=win32 --arch=x64 \
  --out="$OUT" --overwrite --icon=../icon/icon.ico --app-version="$VER")
rm -f "$ZIP"
# niente risorse Mac nello zip per Windows
ditto -c -k --norsrc --keepParent "$DIR" "$ZIP"
echo
echo "Fatto: $ZIP ($(du -h "$ZIP" | cut -f1))"
