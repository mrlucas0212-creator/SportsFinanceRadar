-- Hoàn tác 0018: bỏ hàm dọn, trả raw_payloads về chỉ-thêm tuyệt đối. Dữ liệu đã dọn không lấy lại được.
begin;
drop function public.maintain_storage(int, int);
drop trigger raw_payloads_guard_delete on public.raw_payloads;
drop function public.raw_payloads_guard_delete();
drop trigger raw_payloads_append_only on public.raw_payloads;
create trigger raw_payloads_append_only before update or delete or truncate on public.raw_payloads
  for each statement execute function public.forbid_change();
commit;
