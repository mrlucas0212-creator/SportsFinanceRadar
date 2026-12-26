-- Hoàn tác 0050. Bài máy đã gửi vẫn nằm lại trong bảng `articles` như mọi bài khác.
begin;
drop function public.article_machine_submit(jsonb);
drop function public.machine_writer();
commit;
