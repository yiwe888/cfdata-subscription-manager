#!/bin/sh
# Run from any directory. No OpenClash/firewall/DNS-host modifications.
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$root"
case "$(uname -m)" in
 x86_64) export ETM_ARCH=amd64 ETM_PLATFORM=linux/amd64 ETM_DOCKERFILE=Dockerfile ;;
 aarch64) export ETM_ARCH=arm64 ETM_PLATFORM=linux/arm64 ETM_DOCKERFILE=deployment/Dockerfile.istoreos-arm64 ;;
 *) echo 'Only the current x86_64/aarch64 iStoreOS targets are configured.' >&2; exit 1 ;;
esac
docker compose version >/dev/null
instance=${INSTANCE:-etm}
case "$instance" in ''|*[!a-z0-9_-]*) echo 'INSTANCE: use lowercase letters, digits, _ or -' >&2; exit 1;; esac
envfile=${ENV_FILE:-istoreos.env}
if [ ! -f "$envfile" ]; then echo "Copy deployment/istoreos.env.example to $envfile and edit it first." >&2; exit 1; fi
if [ "$#" -eq 0 ]; then set -- up -d --build; fi
if [ "$1" = setup-key ]; then
 if [ "$#" -ne 1 ]; then echo 'setup-key does not accept arguments' >&2; exit 1; fi
 set -- exec -T panel node deployment/show-setup-key.mjs
fi
exec docker compose --env-file "$envfile" -p "$instance" -f deployment/istoreos.compose.yaml "$@"
