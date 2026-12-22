-- Bật hiển thị ba nguồn tài chính đã đọc điều khoản và được chủ trang duyệt ngày 22/12/2026. World Bank vẫn tắt.
begin;
update public.data_sources set may_display = true, may_redistribute = true, terms_checked_at = '2026-12-22'
  where key in ('ecb', 'nyfed', 'bls');
commit;
