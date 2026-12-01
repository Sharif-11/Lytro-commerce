#!/usr/bin/env bash
# SELLER-APP-PLAN SA-8 (Slice SA.1): puts Lytro's Firebase service account key where the server reads it, so the seller
# app's push goes out. Run as root on the server, with the JSON key file Firebase gave (Project settings → Service
# accounts → Generate new private key), copied to the server by you:
#
#   sudo bash firebase-key.sh /root/firebase-key.json
#
# It checks the file looks like a service account key, writes it base64 on one line into
# /opt/lytro/env/firebase.env (root's, readable by the deploy group only, as every env file is), and says nothing of
# what is in it. The API and the worker read it once they are remade (deploy/README.md, "The seller app's push"). Delete
# the JSON afterwards: firebase.env is the one copy on the server. Run it again with a new key to replace the old.
set -euo pipefail

KEY_FILE="${1:?usage: firebase-key.sh <the service account JSON file>}"
ENV_DIR="${LYTRO_HOME:-/opt/lytro}/env"

[ "$(id -u)" = 0 ] || { echo 'run as root' >&2; exit 1; }
[ -f "$KEY_FILE" ] || { echo "no file at $KEY_FILE" >&2; exit 1; }
# Checked by shape only, so nothing of the key reaches the screen.
if ! grep -q '"type": *"service_account"' "$KEY_FILE" || ! grep -q 'PRIVATE KEY' "$KEY_FILE" ||
  ! grep -q '"client_email"' "$KEY_FILE" || ! grep -q '"project_id"' "$KEY_FILE"; then
  echo "$KEY_FILE is not a Firebase service account key (fcm_key_fields)" >&2
  exit 1
fi

umask 077
install -d -m 750 -o root -g deploy "$ENV_DIR"
tmp="$(mktemp "$ENV_DIR/.firebase.env.XXXXXX")"
printf 'FIREBASE_SERVICE_ACCOUNT_BASE64=%s\n' "$(base64 -w0 < "$KEY_FILE")" > "$tmp"
chown root:deploy "$tmp"
chmod 640 "$tmp"
mv "$tmp" "$ENV_DIR/firebase.env"
echo "wrote $ENV_DIR/firebase.env; remake the API and the worker, then delete $KEY_FILE"
