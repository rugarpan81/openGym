#!/usr/bin/env bash
# Makes the signing key of your openGym WOD app, once. Android only installs an update signed with
# the same key, so keep the two files somewhere safe: without them the app has to be uninstalled
# (and its data exported first) before a new version goes on.
#
#   scripts/android/wod-key.sh [folder]     default: ~/opengym-wod-key
#
# Then, on GitHub: your repository, Settings, Secrets and variables, Actions, New repository secret:
#   WOD_KEYSTORE_B64   the contents of keystore.b64
#   WOD_KEYSTORE_PASS  the contents of password.txt
set -euo pipefail
umask 077
OUT=${1:-$HOME/opengym-wod-key}
[ -e "$OUT/wod.p12" ] && { echo "there is a key in $OUT already, nothing changed" >&2; exit 1; }
command -v openssl >/dev/null || { echo "openssl is missing: sudo apt install openssl" >&2; exit 1; }
mkdir -p "$OUT"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
openssl rand -hex 24 | tr -d '\n' > "$OUT/password.txt"
openssl req -x509 -newkey rsa:4096 -sha256 -days 10950 -nodes -subj "/CN=openGym WOD" -keyout "$tmp/k.pem" -out "$tmp/c.pem" 2>/dev/null
openssl pkcs12 -export -name wod -inkey "$tmp/k.pem" -in "$tmp/c.pem" -out "$OUT/wod.p12" -passout "file:$OUT/password.txt"
base64 -w0 "$OUT/wod.p12" > "$OUT/keystore.b64"
echo "Done: $OUT"
echo "  keystore.b64  -> secret WOD_KEYSTORE_B64"
echo "  password.txt  -> secret WOD_KEYSTORE_PASS"
echo "Keep a copy of the folder, and never put it in the repository."
