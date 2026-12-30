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
# Supabase mặc định cấp mọi quyền trên bảng, hàm và bộ đếm mới; giả lập để migration phải tự thu hồi.
run -c "alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role; alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;"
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

# Hoàn tác trên cơ sở dữ liệu có sẵn dữ liệu: chạy được trên bảng trống chưa chắc chạy được khi đã có dòng.
# Dữ liệu lấy từ chính các bài thử, lần này giữ lại thay vì hoàn tác. Bài mới chạy trước; bài nào đụng dữ liệu của bài trước thì bỏ qua.
kept=0
tests=(tests/*.sql)
for ((i = ${#tests[@]} - 1; i >= 0; i--)); do
  if sed 's/^rollback;/commit;/' "${tests[i]}" | run >/dev/null 2>&1; then kept=$((kept + 1)); fi
done
rows=$(run -At -c "select least((select count(*) from public.matches), (select count(*) from public.predictions), (select count(*) from public.prediction_scores),
  (select count(*) from public.articles), (select count(*) from public.question_outcomes), (select count(*) from public.probability_history), (select count(*) from public.match_moments))")
[[ $kept -ge 30 && $rows -gt 0 ]] || { echo "Thử hoàn tác trên dữ liệu có sẵn: mới giữ được $kept bài thử, có bảng chính còn trống" >&2; exit 1; }
# Tệp cố ý từ chối khi đã có xác suất khoá (ghi ở dòng đầu của tệp). Không lùi qua nó được, nên các tệp cũ hơn chỉ thử trên bảng trống.
refuses=0058
state() {
  run -At -c "select md5(string_agg(x, '|' order by x)) from (
    select table_name || '.' || column_name || ' ' || data_type as x from information_schema.columns where table_schema = 'public'
    union all select conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace
    union all select p.oid::regprocedure || ' ' || md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace
    union all select c.relname || ' ' || query_to_xml(format('select count(*) from public.%I', c.relname), false, true, '')::text from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r') t"
}
for ((i = ${#up[@]} - 1; i >= 0; i--)); do
  if [[ ${up[i]} == migrations/${refuses}_* ]]; then
    before=$(state)
    if run -f "${up[i]%.sql}.down.sql" 2>/dev/null; then echo "$refuses hoàn tác được dù đã có xác suất khoá" >&2; exit 1; fi
    [[ $(state) == "$before" ]] || { echo "$refuses từ chối nhưng đã kịp đổi cơ sở dữ liệu" >&2; exit 1; }
    break
  fi
  run -f "${up[i]%.sql}.down.sql" || { echo "Hoàn tác ${up[i]} hỏng khi bảng đã có dữ liệu" >&2; exit 1; }
done
echo "Migration: đạt (${#up[@]} tệp; hoàn tác trên dữ liệu có sẵn từ $kept bài thử, tới $refuses)"
