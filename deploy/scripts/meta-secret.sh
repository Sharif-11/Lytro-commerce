#!/usr/bin/env bash
# FACEBOOK-CONNECT-PLAN FC-40: puts Lytro's Meta app secret where the server reads it, so "Facebook দিয়ে কানেক্ট করুন"
# can finish. Run as root on the server, then paste the secret from Meta (App settings → Basic → App secret → Show) at
# the prompt, which shows nothing as you paste:
#
#   sudo bash meta-secret.sh
#
# It checks the secret looks like one (32 letters and digits), writes it into /opt/lytro/env/meta.env (root's, readable
# by the deploy group only, as every env file is), and says nothing of what it is. The API and the worker read it once
# they are remade (deploy/README.md, "Facebook connect"). The secret never goes in a chat, the repository or the
# database. Run it again with a new secret to replace the old (after "Reset" in Meta's App settings).
set -euo pipefail

ENV_DIR="${LYTRO_HOME:-/opt/lytro}/env"

[ "$(id -u)" = 0 ] || { echo 'run as root' >&2; exit 1; }
[ -t 0 ] || { echo 'run it in a terminal: it asks for the secret' >&2; exit 1; }

printf 'Meta app secret (nothing shows as you paste): ' >&2
IFS= read -rs secret
printf '\n' >&2
secret="${secret//[[:space:]]/}"
# Checked by shape only, so nothing of the secret reaches the screen.
if ! [[ "$secret" =~ ^[0-9a-fA-F]{32}$ ]]; then
  unset secret
  echo 'that is not a Meta app secret (meta_secret_shape)' >&2
  exit 1
fi

umask 077
install -d -m 750 -o root -g deploy "$ENV_DIR"
tmp="$(mktemp "$ENV_DIR/.meta.env.XXXXXX")"
printf 'META_APP_SECRET=%s\n' "$secret" > "$tmp"
unset secret
chown root:deploy "$tmp"
chmod 640 "$tmp"
mv "$tmp" "$ENV_DIR/meta.env"
echo "wrote $ENV_DIR/meta.env; remake the API and the worker"
