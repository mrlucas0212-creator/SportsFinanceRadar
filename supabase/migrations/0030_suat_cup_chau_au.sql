-- Suất Europa League và Conference League theo hạng, để biểu đồ vị trí vẽ dải "cúp châu Âu khác". Đọc ngày 23/12/2026.
--
-- Nguồn: UEFA, "Regulations of the UEFA Champions League, 2026/27 Season", Phụ lục A (bảng phân suất, quyết định của Ban chấp hành
-- UEFA ngày 20/05/2026) và điều 3; tệp do anh Lucas tải từ UEFA và gửi. Năm hiệp hội đứng đầu (Anh, Ý, Tây Ban Nha, Đức, Pháp):
-- Europa League nhận đội vô địch cúp quốc gia và đội hạng 5; Conference League nhận đội hạng 6.
-- Riêng Anh: suất Conference League thuộc về đội vô địch Cúp Liên đoàn (trang "Premier League explained" của giải), nên không khai báo theo hạng.
--
-- Đây là vị trí gốc của bảng phân suất mùa 2026/27. Suất dời xuống khi đội đoạt cúp đã có vé (điều 3.07) hoặc khi hiệp hội được thêm
-- suất Champions League nhờ thành tích (điều 3.08); UEFA chốt bảng cho mùa sau khi mùa này kết thúc. Trang ghi rõ các điều kiện đó.
-- Đặt ở khoá `europe`, không phải `slots`: `slots` sinh ra câu hỏi và xác suất cả mùa, còn suất này phụ thuộc kết quả cúp nên không mô phỏng.
begin;

update public.seasons s set rules = s.rules || jsonb_build_object('europe',
    case when c.slug_en = 'premier-league' then '{"europa_rank": 5, "conference_via": "league_cup", "access_list": "2026/27"}'::jsonb
      else '{"europa_rank": 5, "conference_rank": 6, "access_list": "2026/27"}'::jsonb end)
  from public.competitions c where c.id = s.competition_id and c.is_focus and s.label = '2026/27' and s.rules is not null;

commit;
