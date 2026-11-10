#!/usr/bin/env bash
# Starts a project-local PostgreSQL cluster on port 5433 (fallback when Docker is unavailable).
# Usage: scripts/local-db.sh [start|stop|status]
set -e
cd "$(dirname "$0")/.."
PGBIN="${PGBIN:-/c/Program Files/PostgreSQL/18/bin}"
DATA=.local/pgdata
cmd="${1:-start}"
if [ "$cmd" = "start" ] && [ ! -d "$DATA" ]; then
  mkdir -p .local && echo "s7etna_dev_pw" > .local/pwfile
  "$PGBIN/initdb" -D "$DATA" -U s7etna --pwfile=.local/pwfile -A scram-sha-256 -E UTF8 --locale=C
  "$PGBIN/pg_ctl" -D "$DATA" -o "-p 5433" -l .local/pg.log start
  sleep 2
  PGPASSWORD=s7etna_dev_pw "$PGBIN/psql" -h localhost -p 5433 -U s7etna -d postgres -c "create database s7etna;" -c "create database s7etna_test;"
  exit 0
fi
case "$cmd" in
  start) "$PGBIN/pg_ctl" -D "$DATA" -o "-p 5433" -l .local/pg.log start ;;
  stop) "$PGBIN/pg_ctl" -D "$DATA" stop ;;
  status) "$PGBIN/pg_ctl" -D "$DATA" status ;;
esac
