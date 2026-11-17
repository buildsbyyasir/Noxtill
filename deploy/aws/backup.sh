#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
set -a
source deploy/aws/.env.production
set +a
stamp=$(date -u +%Y%m%dT%H%M%SZ)
docker compose --env-file deploy/aws/.env.production -f deploy/aws/compose.yml exec -T mysql sh -c 'exec mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers Noxtill' \
  | gzip \
  | aws s3 cp - "s3://$S3_BUCKET/backups/mysql/noxtill-$stamp.sql.gz" --sse AES256
