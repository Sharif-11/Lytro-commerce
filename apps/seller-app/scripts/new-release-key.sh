#!/usr/bin/env bash
# Makes the seller app's release signing key (app.lytro.seller), once, in a folder of your choosing outside this repo. As
# the listener's (agreed 2026-11-03): the key stays on the owner's computer, with a backup, and nothing that signs a real
# release ever goes near GitHub or CI. The owner runs this and chooses the password; nobody else ever sees either.
#
# There is exactly one key for app.lytro.seller, ever. Every copy of the app, downloaded or from Play, must carry the same
# signature, or a seller has to uninstall (losing the sign-in) to update. Lose it and every seller reinstalls, so back it
# up the moment it exists.
#
#   apps/seller-app/scripts/new-release-key.sh <folder outside the repo>
#   e.g. apps/seller-app/scripts/new-release-key.sh D:/lytro-signing
set -euo pipefail

folder="${1:-}"
if [ -z "$folder" ]; then
  echo "Say where to keep it: new-release-key.sh <folder outside this repo>" >&2
  exit 2
fi

# keytool: JAVA_HOME's, else the one on PATH, else this PC's JDK 17 (D:/Android/jdk17).
if [ -n "${JAVA_HOME:-}" ] && { [ -x "$JAVA_HOME/bin/keytool" ] || [ -x "$JAVA_HOME/bin/keytool.exe" ]; }; then
  keytool_bin="$JAVA_HOME/bin/keytool"
elif command -v keytool >/dev/null 2>&1; then
  keytool_bin="keytool"
elif [ -x "/d/Android/jdk17/bin/keytool.exe" ] || [ -x "/d/Android/jdk17/bin/keytool" ]; then
  keytool_bin="/d/Android/jdk17/bin/keytool"
else
  echo "No keytool: set JAVA_HOME to a JDK (17 or later), e.g. JAVA_HOME=D:/Android/jdk17." >&2
  exit 2
fi

# Git Bash on Windows writes one folder two ways (/d/x and D:/x), so both sides go through the same `pwd`, and Git itself
# is asked too: this repo is public, so a key must never be able to land inside it.
repo="$(cd "$(cd "$(dirname "$0")" && git rev-parse --show-toplevel)" && pwd -P)"
# The nearest folder that exists. Git Bash sees D:/x's drive as "D:", which is never a folder and is its own dirname, so
# the walk goes through /d/x; and a walk that stops moving ends there rather than looping forever.
parent="$folder"
if command -v cygpath >/dev/null 2>&1; then parent="$(cygpath -u "$parent")"; fi
while [ ! -d "$parent" ]; do
  next="$(dirname "$parent")"
  if [ "$next" = "$parent" ]; then
    echo "Refusing: none of the folders above $folder exists." >&2
    exit 2
  fi
  parent="$next"
done
case "$(cd "$parent" && pwd -P)/" in
  "$repo"/*)
    echo "Refusing: $folder is inside this repo, and this repo is public." >&2
    exit 2
    ;;
esac
if git -C "$parent" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Refusing: $folder is inside a Git repo, where a key could be committed." >&2
  exit 2
fi

mkdir -p "$folder"
folder="$(cd "$folder" && pwd -P)"

# Only the seller app's two names are ever touched here; the listener's key beside them is its own and stays as it is.
key="$folder/lytro-seller-release.jks"
properties="$folder/lytro-seller-release.properties"
if [ -e "$key" ] || [ -e "$properties" ]; then
  echo "Refusing: the seller app's key already exists in $(cygpath -m "$folder" 2>/dev/null || echo "$folder")." >&2
  echo "There is one key, ever: a second would make every seller uninstall the app to update it." >&2
  exit 2
fi

password="${SELLER_KEY_PASSWORD:-}"
if [ -z "$password" ]; then
  read -r -s -p "Choose a password for the key (keep it in your password manager): " password
  echo
  read -r -s -p "Once more: " again
  echo
  if [ "$password" != "$again" ]; then
    echo "The two did not match; nothing was made." >&2
    exit 2
  fi
fi
if [ "${#password}" -lt 12 ]; then
  echo "Use at least 12 characters; nothing was made." >&2
  exit 2
fi
# The properties file is read by Java, where a backslash is an escape; and keytool's PKCS12 is safest with plain ASCII.
if [ -n "$(printf '%s' "$password" | LC_ALL=C tr -d '\041-\133\135-\176')" ]; then
  echo "Use letters, digits and symbols other than \\ (no spaces, no Bangla letters); nothing was made." >&2
  exit 2
fi

# RSA 4096, 100 years: far past Play's own floor (2033) and the app's life. PKCS12 keeps one password for the store and
# the key, so both lines of the properties file carry the same one.
KEY_PASSWORD="$password" "$keytool_bin" -genkeypair -noprompt \
  -keystore "$key" -storetype PKCS12 -storepass:env KEY_PASSWORD \
  -alias lytro-seller -keyalg RSA -keysize 4096 -validity 36500 \
  -dname "CN=Lytro, O=Lytro, C=BD"

# Gradle runs on Java, which reads D:/x and not Git Bash's /d/x.
native() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else echo "$1"; fi; }

{
  echo "# The seller app's (app.lytro.seller) release key. Never commit this, or the key beside it."
  echo "storeFile=$(native "$key")"
  echo "storePassword=$password"
  echo "keyAlias=lytro-seller"
  echo "keyPassword=$password"
} > "$properties"
chmod 600 "$key" "$properties"

# The certificate's fingerprints are public: Google's sign-in client and Firebase need the SHA-1, and every APK built
# later must show the same SHA-256.
fingerprints="$(KEY_PASSWORD="$password" "$keytool_bin" -list -v -keystore "$key" -storepass:env KEY_PASSWORD -alias lytro-seller)"
sha1="$(printf '%s\n' "$fingerprints" | sed -n 's/^[[:space:]]*SHA1:[[:space:]]*//p' | tr -d '\r')"
sha256="$(printf '%s\n' "$fingerprints" | sed -n 's/^[[:space:]]*SHA256:[[:space:]]*//p' | tr -d '\r')"

echo
echo "Made $(native "$key")"
echo "The certificate's fingerprints (public, safe to share):"
echo "  SHA-1:   $sha1"
echo "  SHA-256: $sha256"
echo
echo "Do these now:"
echo "  1. Copy the .jks and .properties files to two places besides this computer, such as a USB drive and your"
echo "     private cloud drive."
echo "  2. Keep the password in your password manager, not beside those copies."
echo "  3. Add the SHA-1 above to Google Cloud as an Android OAuth client for app.lytro.seller, and to Firebase's"
echo "     Android app (deploy/README.md, \"The seller app's release\")."
echo "  4. Release with: LYTRO_SELLER_KEY=\"$(native "$properties")\" apps/seller-app/scripts/build-release.sh"
