#!/bin/sh
# Nightly logical backup with 14-day retention (development reference implementation).
set -e
while true; do
  ts=$(date +%Y%m%d-%H%M%S)
  pg_dump -h postgres -U s7etna -F c -f /backups/s7etna-$ts.dump s7etna
  find /backups -name 's7etna-*.dump' -mtime +14 -delete
  sleep 86400
done
