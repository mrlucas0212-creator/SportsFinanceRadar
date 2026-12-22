-- Trang chỉ số: mô tả, cách hiện, giá trị hiện hành, câu ghi nguồn. Mọi nguồn vẫn tắt hiển thị cho tới khi được duyệt.
begin;

alter table public.indicators
  add column description_vi text not null,
  add column description_en text not null,
  add column decimals int not null check (decimals between 0 and 6),
  -- yoy: hiện mức thay đổi % so với cùng kỳ năm trước, do Lucas Sport tính từ giá trị gốc.
  add column transform text not null default 'none' check (transform in ('none', 'yoy'));

-- Số được nguồn sửa lại thì lấy dòng mới nhất.
create view public.current_observations with (security_invoker = true) as
  select distinct on (indicator_id, period) indicator_id, period, value, fetched_at
  from public.observations order by indicator_id, period, id desc;
revoke all on public.current_observations from anon, authenticated, service_role;
grant select on public.current_observations to anon, authenticated, service_role;

update public.data_sources set attribution = 'Source: European Central Bank (ECB).' where key = 'ecb';
update public.data_sources set attribution = 'Source: U.S. Bureau of Labor Statistics. BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov.',
  terms_url = 'https://www.bls.gov/opub/copyright-information.htm' where key = 'bls';
-- Fed New York bắt buộc dùng nguyên văn câu này khi đăng lãi suất tham chiếu.
update public.data_sources set attribution = 'The Effective Federal Funds Rate is subject to the Terms of Use posted at newyorkfed.org. The New York Fed is not responsible for publication of the Effective Federal Funds Rate by Lucas Sport, does not sanction or endorse any particular republication, and has no liability for your use.'
  where key = 'nyfed';

insert into public.indicators (slug_vi, slug_en, name_vi, name_en, description_vi, description_en, unit, decimals, frequency, transform, source_key, provider_key) values
  ('lai-suat-fed', 'fed-funds-rate', 'Lãi suất quỹ liên bang Mỹ', 'Effective federal funds rate',
   'Lãi suất các ngân hàng ở Mỹ cho nhau vay qua đêm. Cục Dự trữ Liên bang (Fed) điều chỉnh khung mục tiêu để giữ lãi suất này trong tầm mong muốn.',
   'What banks in the US charge each other for overnight loans. The Federal Reserve sets a target range to steer it.',
   '%', 2, 'daily', 'none', 'nyfed', 'effr'),
  ('lam-phat-my', 'us-inflation', 'Lạm phát Mỹ', 'US inflation',
   'Giá tiêu dùng ở khu vực thành thị Mỹ đã đổi bao nhiêu so với cùng tháng năm trước, chưa điều chỉnh mùa vụ.',
   'How much US urban consumer prices have changed from the same month a year earlier, not seasonally adjusted.',
   '%', 1, 'monthly', 'yoy', 'bls', 'CUUR0000SA0'),
  ('ti-gia-eur-usd', 'eur-usd', 'Tỉ giá EUR/USD', 'EUR/USD exchange rate',
   'Một euro đổi được bao nhiêu đô la Mỹ, theo tỉ giá tham chiếu hằng ngày của Ngân hàng Trung ương châu Âu.',
   'How many US dollars one euro buys, using the European Central Bank''s daily reference rate.',
   'USD', 4, 'daily', 'none', 'ecb', 'D.USD.EUR.SP00.A');

commit;
