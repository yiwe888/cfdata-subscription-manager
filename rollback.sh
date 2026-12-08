#!/bin/sh
set -eu
cd /opt/edgetunnel-local
test -s /opt/integration-backups/edgetunnel-pre-cutover-20261108.tgz
docker image inspect edgetunnel-local-rollback:20261108 >/dev/null
docker stop edgetunnel-local-panel-1
tar -czf /opt/integration-backups/before-rollback-$(date +%Y%m%d-%H%M%S).tgz -C /opt edgetunnel-local
tar -xzf /opt/integration-backups/edgetunnel-pre-cutover-20261108.tgz -C /opt
cat > /opt/integration-backups/rollback-image.yaml <<'EOF'
services:
  panel:
    image: edgetunnel-local-rollback:20261108
EOF
docker compose -p edgetunnel-local -f /opt/edgetunnel-local/compose.yaml -f /opt/integration-backups/rollback-image.yaml up -d --no-build --force-recreate
sh /opt/edgetunnel-local/direct-route.sh
echo 'Restored pre-integration image and saved data. OpenClash unchanged.'
