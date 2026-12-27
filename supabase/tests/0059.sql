-- 0059: bài tài chính do máy soạn. Bài là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
create function pg_temp.fails(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm not like p_like then raise exception 'Bị chặn sai lý do: "%", chờ "%"', sqlerrm, p_like; end if;
    return;
  end;
  raise exception 'Lẽ ra phải bị chặn: %', p_like;
end $$;
do $$
declare
  vi bigint; en bigint;
  p jsonb := '{"kind": "finance", "topic": "thu-ti-gia", "lang": "vi", "slug": "thu-ti-gia", "title": "Bài thử về tỉ giá", "summary": "Tóm tắt thử.", "seo_title": "Tiêu đề SEO thử", "seo_description": "Mô tả SEO thử.",
    "body": {"answer_box": "Câu trả lời.", "sections": [{"layer": "data", "heading": "A", "paragraphs": ["Một đoạn."]}], "key_numbers": [{"label": "Tỉ giá", "value": "1,05", "fact_path": "facts.0"}], "faq": []},
    "sources": [{"name": "Nguồn", "url": "https://example.com"}], "check_report": {"errors": [], "warnings": [], "checked_at": "2026-12-27T00:00:00Z"}}';
begin
  assert not has_function_privilege('anon', 'public.article_machine_finance_submit(jsonb)', 'execute'), 'khách không gọi được';
  assert not has_function_privilege('authenticated', 'public.article_machine_finance_submit(jsonb)', 'execute'), 'người đăng nhập không gọi được';
  assert has_function_privilege('service_role', 'public.article_machine_finance_submit(jsonb)', 'execute'), 'khoá máy chủ gọi được';
  vi := public.article_machine_finance_submit(p);
  assert (select status = 'published' and kind = 'finance' and match_id is null and published_at <= now() and created_by = public.machine_writer() and body ->> 'origin' = 'machine' from public.articles where id = vi), 'bài lên web, có dấu máy soạn';
  assert (select count(*) = 1 from public.article_revisions where article_id = vi), 'có bản lưu đầu tiên';
  en := public.article_machine_finance_submit(p || '{"lang": "en", "slug": "test-exchange-rate"}');
  assert (select a.translation_group = b.translation_group from public.articles a, public.articles b where a.id = vi and b.id = en), 'cùng chủ đề thì thành một cặp';
  assert public.article_machine_finance_submit(p || '{"slug": "thu-ti-gia-2"}') is null, 'chủ đề đã có bài thì không đăng thêm';
  update public.articles set status = 'withdrawn' where id = vi;
  assert public.article_machine_finance_submit(p || '{"slug": "thu-ti-gia-3"}') is null, 'bài đã rút không tự lên lại';
  perform pg_temp.fails(format('select public.article_machine_finance_submit(%L)', p || '{"kind": "preview"}'), '%chỉ nhận bài tài chính%');
  perform pg_temp.fails(format('select public.article_machine_finance_submit(%L)', p || '{"topic": "Sai Dạng"}'), '%Chủ đề không hợp lệ%');
  perform pg_temp.fails(format('select public.article_machine_finance_submit(%L)', p || '{"topic": "khac", "check_report": {"errors": [{"where": "x", "message": "y"}], "warnings": [], "checked_at": "2026-12-27T00:00:00Z"}}'), '%chưa qua kiểm%');
  perform pg_temp.fails(format('select public.article_machine_finance_submit(%L)', jsonb_set(p, '{body,sections,0,layer}', '"mystic"') || '{"topic": "khac"}'), '%huyền học%');
  perform pg_temp.fails(format('select public.article_machine_finance_submit(%L)', (p - 'summary') || '{"topic": "khac"}'), '%còn thiếu%');
end $$;
rollback;
