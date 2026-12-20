#!/bin/bash
# Compila CW DECODER CONTEST per Mac (Apple Silicon) e prepara lo zip da pubblicare.
# Firma l'app "ad hoc" e crea lo zip con ditto: chi la scarica non vede più
# "app danneggiata", solo l'avviso "Apri comunque" (IU6CWS 1.7.0).
# Uso:  bash build-mac.sh        (dalla cartella dei sorgenti)
set -e
cd "$(dirname "$0")"
VER=$(node -p "require('./app/package.json').version")
# electron-packager 18 con Node 23 o più nuovo si ferma in silenzio mentre
# estrae Electron: lo facciamo girare con Node 22 (scaricato da npx, una volta).
PACKAGER="npx -y -p node@22 node ./node_modules/@electron/packager/bin/electron-packager.js"
OUT="$PWD/out"
APP="$OUT/CW DECODER CONTEST-darwin-arm64/CW DECODER CONTEST.app"
ZIP="$OUT/CW-DECODER-CONTEST-$VER-mac-arm64.zip"

echo "== CW DECODER CONTEST $VER per Mac =="
echo "1/5 App web..."
(cd web && npm install --no-audit --no-fund && npm run build)
echo "2/5 Pacchetto Electron..."
(cd app && rm -rf web && cp -r ../web/dist web && npm install --no-audit --no-fund)
rm -rf "$OUT/CW DECODER CONTEST-darwin-arm64"
(cd app && $PACKAGER . "CW DECODER CONTEST" --platform=darwin --arch=arm64 \
  --out="$OUT" --overwrite --icon=../icon/icon.icns --app-bundle-id=it.iu6cws.deepcw \
  --extend-info=../icon/extend-info.plist --app-version="$VER")
if [ ! -d "$APP" ]; then
  echo
  echo "ERRORE: il pacchetto non e' stato creato in $APP"
  echo "Contenuto di $OUT:"; ls -la "$OUT" 2>/dev/null || echo "(cartella out assente)"
  exit 1
fi
echo "3/5 Firma ad hoc..."
xattr -cr "$APP"
codesign --force --deep --sign - --timestamp=none "$APP"
echo "4/5 Verifica firma..."
codesign --verify --deep --strict --verbose=2 "$APP"
echo "5/5 Zip..."
rm -f "$ZIP"
ditto -c -k --sequesterRsrc --keepParent "$APP" "$ZIP"
echo
echo "Fatto: $ZIP ($(du -h "$ZIP" | cut -f1))"
echo "Caricalo nella release v$VER su GitHub."
