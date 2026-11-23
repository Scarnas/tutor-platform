#!/usr/bin/env bash
# Run on your Mac from the project folder: ./deploy/deploy.sh
# Copies the code to the server and rebuilds the stack. The server's .env is never touched.
set -euo pipefail

HOST="${DEPLOY_HOST:-tutorbase}"   # the Host name from ~/.ssh/config
DIR=/opt/tutorbase

rsync -az --delete \
  --exclude .git --exclude node_modules --exclude .next \
  --exclude .env --exclude '.env.*' --exclude tutor-import --exclude backups \
  --exclude playwright-report --exclude test-results --exclude coverage \
  --exclude tests/e2e/.auth --exclude '*.tsbuildinfo' --exclude .DS_Store \
  ./ "$HOST:$DIR/"

ssh "$HOST" "cd $DIR && docker compose -f docker-compose.prod.yml up -d --build && docker image prune -f"
echo "Deployed. Logs: ssh $HOST 'cd $DIR && docker compose -f docker-compose.prod.yml logs -f web worker'"
