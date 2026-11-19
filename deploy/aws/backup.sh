#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
compose=(docker compose -p aws --env-file deploy/aws/.env.production -f deploy/aws/compose.yml)

# Compose parses its environment file as data, including values containing shell metacharacters.
bucket=$("${compose[@]}" config --environment | awk '/^S3_BUCKET=/ { sub(/^S3_BUCKET=/, ""); print }')
if [[ ! $bucket =~ ^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$ ]]; then
  echo 'Set S3_BUCKET to a valid bucket name in deploy/aws/.env.production.' >&2
  exit 1
fi

stamp=$(date -u +%Y%m%dT%H%M%SZ)
"${compose[@]}" exec -T mysql sh -c 'exec mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers Noxtill' \
  | gzip \
  | aws s3 cp - "s3://$bucket/backups/mysql/noxtill-$stamp.sql.gz" --sse AES256
