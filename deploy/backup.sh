#!/usr/bin/env bash
# Runs on the server (nightly from cron). Keeps 14 days of database dumps in /opt/tutorbase/backups.
set -euo pipefail
cd /opt/tutorbase
mkdir -p backups
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U tutorbase -Fc tutorbase > "backups/tutorbase-$(date +%F).dump"
find backups -name 'tutorbase-*.dump' -mtime +14 -delete
