#!/usr/bin/env bash
# Chạy migration lên, kiểm quyền, xuống, rồi lên lại trên một Postgres trống (biến PG* của psql).
set -euo pipefail
cd "$(dirname "$0")/.."
run() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
run -c "create role anon nologin; create role authenticated nologin;"
run -f migrations/0001_bai_viet.sql
run -f tests/0001.sql
run -f migrations/0001_bai_viet.down.sql
run -f migrations/0001_bai_viet.sql
echo "Migration: đạt"
