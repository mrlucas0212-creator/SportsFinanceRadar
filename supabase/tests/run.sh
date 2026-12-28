#!/usr/bin/env bash
# Chạy mọi migration lên, kiểm quyền, xuống ngược thứ tự, rồi lên lại trên một Postgres trống (biến PG* của psql).
set -euo pipefail
cd "$(dirname "$0")/.."
run() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
up=()
for f in migrations/*.sql; do [[ $f == *.down.sql ]] || up+=("$f"); done
# Hai phiên làm việc song song từng lấy trùng số. Trùng số thì thứ tự chạy phụ thuộc tên tệp, và tệp thử NNNN.sql đè lên nhau.
# 0051 trùng từ trước (hai tệp độc lập nhau), giữ nguyên vì migration đã chạy thật thì không đổi tên.
dup=$(printf '%s\n' "${up[@]}" | sed -E 's#migrations/([0-9]+)_.*#\1#' | sort | uniq -d | grep -vx 0051 || true)
[[ -z $dup ]] || { echo "Trùng số migration: $dup. Đổi tệp mới hơn sang số kế tiếp." >&2; exit 1; }

run -c "create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;"
# Supabase mặc định cấp mọi quyền trên bảng mới; giả lập để migration phải tự thu hồi.
run -c "alter default privileges in schema public grant all on tables to anon, authenticated, service_role;"
# Supabase có sẵn lược đồ `storage`; giả lập phần migration dùng tới, với quyền bảng rộng như thật để chính sách RLS là thứ duy nhất chặn.
run -c "create schema storage; create table storage.buckets (id text primary key, name text not null, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text); alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated; grant all on all tables in schema storage to anon, authenticated;"
for f in "${up[@]}"; do run -f "$f"; done
for f in tests/*.sql; do run -f "$f"; done
for ((i = ${#up[@]} - 1; i >= 0; i--)); do run -f "${up[i]%.sql}.down.sql"; done
left=$(run -At -c "select count(*) from pg_class where relnamespace = 'public'::regnamespace")
[[ $left == 0 ]] || { echo "Hoàn tác còn sót $left đối tượng" >&2; exit 1; }
for f in "${up[@]}"; do run -f "$f"; done
echo "Migration: đạt (${#up[@]} tệp)"
