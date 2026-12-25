-- Kho tri thức: mỗi mục ghi địa chỉ của bản ở ngôn ngữ kia (nếu có), để nút đổi ngôn ngữ và thẻ hreflang dẫn đúng sang bản đó.
begin;

alter table public.kb_entries add column if not exists twin_slug text;
comment on column public.kb_entries.twin_slug is 'Slug của cùng mục ở ngôn ngữ kia; null khi chưa có bản dịch.';

commit;
