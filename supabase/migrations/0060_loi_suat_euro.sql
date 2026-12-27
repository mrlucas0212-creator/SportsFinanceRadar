-- Lợi suất 2 năm của khu vực đồng euro (trái phiếu chính phủ hạng AAA), do ECB tính và công bố mỗi ngày làm việc.
-- Điều khoản chung của ECB (đã duyệt ở 0006) cho dùng lại khi ghi nguồn; trang đường cong lợi suất ghi thêm: số chỉ để thông tin, không để tìm cơ hội giao dịch.
begin;
insert into public.indicators (slug_vi, slug_en, name_vi, name_en, description_vi, description_en, unit, decimals, frequency, transform, source_key, provider_key) values
  ('loi-suat-euro-2-nam', 'euro-area-2-year-yield', 'Lợi suất 2 năm khu vực đồng euro', 'Euro area 2-year yield',
   'Lãi suất nhà đầu tư đòi khi cho các chính phủ có xếp hạng AAA trong khu vực đồng euro vay hai năm. ECB tính con số này từ giá trái phiếu mỗi ngày làm việc.',
   'What investors ask for lending to AAA-rated euro area governments for two years. The ECB works it out from bond prices every business day.',
   '%', 2, 'daily', 'none', 'ecb', 'YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_2Y');
commit;
