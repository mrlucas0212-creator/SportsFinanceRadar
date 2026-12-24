-- Sản phẩm đổi tên thành Sports Finance Radar (anh Lucas chốt 24/12/2026): sửa tên trong dữ liệu đã ghi.
begin;
update public.authors set name = replace(name, 'Lucas Sport', 'Sports Finance Radar'), bio_vi = replace(bio_vi, 'Lucas Sport', 'Sports Finance Radar'), bio_en = replace(bio_en, 'Lucas Sport', 'Sports Finance Radar')
  where slug = 'ban-bien-tap';
update public.data_sources set attribution = replace(attribution, 'Lucas Sport', 'Sports Finance Radar') where attribution like '%Lucas Sport%';
commit;
