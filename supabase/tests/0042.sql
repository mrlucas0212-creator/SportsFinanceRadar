-- Kho tri thức. Nội dung là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
declare s bigint; e1 bigint; e2 bigint;
begin
  assert public.kb_fold('Phong ĐỘ sân nhà Ưu thế') = 'phong do san nha uu the', 'gấp chữ về không dấu';
  insert into public.kb_sources (slug, kind, title, authors, year, licence_note) values ('sach-thu', 'book', 'Sách thử', 'A. Tác Giả', 2020, 'chỉ ghi chú và dẫn nguồn') returning id into s;
  insert into public.kb_entries (slug, lang, kind, title, body, tags, source_id, locator, status, reviewed_by, public)
    values ('san-nha', 'vi', 'insight', 'Lợi thế sân nhà', 'Đội chủ nhà thắng nhiều hơn.', '{"sân nhà"}', s, 'tr. 12', 'published', 'thử', true) returning id into e1;
  insert into public.kb_entries (slug, lang, kind, title, body, source_id, locator) values ('luong-va-hang', 'vi', 'insight', 'Lương và thứ hạng', 'Quỹ lương đi cùng thứ hạng về lâu dài, nhắc tới sân nhà một lần.', s, 'ch. 3') returning id into e2;
  insert into public.kb_entries (slug, lang, kind, title, body, source_id, locator) values ('san-nha', 'en', 'insight', 'Home advantage', 'Home teams win more often.', s, 'p. 12');

  -- Ràng buộc: nhận định phải có nguồn; công khai phải đã xuất bản; qua duyệt phải có người duyệt; thân mục không dài quá.
  begin insert into public.kb_entries (slug, lang, kind, title, body) values ('x', 'vi', 'insight', 'x', 'x'); raise exception 'lọt' using errcode = 'P0001'; exception when check_violation then null; end;
  begin update public.kb_entries set public = true where id = e2; raise exception 'lọt' using errcode = 'P0001'; exception when check_violation then null; end;
  begin update public.kb_entries set status = 'reviewed' where id = e2; raise exception 'lọt' using errcode = 'P0001'; exception when check_violation then null; end;
  begin insert into public.kb_entries (slug, lang, kind, title, body) values ('y', 'vi', 'method', 'y', repeat('a', 1501)); raise exception 'lọt' using errcode = 'P0001'; exception when check_violation then null; end;
  begin insert into public.kb_entries (slug, lang, kind, title, body) values ('san-nha', 'vi', 'method', 'trùng', 'trùng'); raise exception 'lọt' using errcode = 'P0001'; exception when unique_violation then null; end;

  -- Tìm: không dấu vẫn ra; tiêu đề xếp trên thân mục; gõ dở từ cuối vẫn ra; lọc theo ngôn ngữ; chuỗi rỗng không lỗi.
  assert (select array_agg(slug order by rank desc) from public.search_kb('san nha', 'vi')) = array['san-nha', 'luong-va-hang'], 'xếp hạng';
  assert (select count(*) from public.search_kb('Sân NHÀ')) = 2 and (select source_title from public.search_kb('sân nhà', 'vi') limit 1) = 'Sách thử', 'có dấu, kèm nguồn';
  assert (select slug from public.search_kb('luong va thu h', 'vi')) = 'luong-va-hang', 'tiền tố của từ cuối';
  assert (select count(*) from public.search_kb('home', 'en')) = 1 and (select count(*) from public.search_kb('home', 'vi')) = 0, 'lọc ngôn ngữ';
  assert (select count(*) from public.search_kb('  !! ')) = 0 and (select count(*) from public.search_kb('')) = 0, 'chuỗi không có chữ';
  update public.kb_entries set status = 'deprecated' where id = e2;
  assert (select count(*) from public.search_kb('luong', 'vi')) = 0, 'mục lỗi thời không trả về';
end $$;
set local role anon;
do $$ begin
  assert (select array_agg(slug) from public.kb_entries) = array['san-nha'], 'người đọc chỉ thấy mục công khai đã xuất bản';
  assert (select count(*) from public.search_kb('home')) = 0 and (select count(*) from public.search_kb('san nha')) = 1, 'tìm kiếm theo đúng quyền';
  assert (select count(*) from public.kb_sources) = 1, 'nguồn của mục công khai thì thấy';
  begin insert into public.kb_entries (slug, lang, kind, title, body) values ('z', 'vi', 'method', 'z', 'z'); raise exception 'lọt' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
