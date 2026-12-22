-- Hoàn tác 0006: tắt hiển thị lại, không xoá số liệu.
begin;
update public.data_sources set may_display = false, may_redistribute = false, terms_checked_at = null
  where key in ('ecb', 'nyfed', 'bls');
commit;
