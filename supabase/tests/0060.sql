-- 0060: lợi suất 2 năm khu vực đồng euro. Giá trị là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
set local role service_role;
select public.ingest_observations('ecb', 'YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_2Y', '[{"period":"2030-01-10","value":3.0266649}]'::jsonb);
reset role;
set local role anon;
do $$ begin
  assert (select count(*) from public.current_observations c join public.indicators i on i.id = c.indicator_id where i.slug_en = 'euro-area-2-year-yield' and c.value = 3.0266649) = 1, 'khách đọc được số vừa nạp';
end $$;
rollback;
