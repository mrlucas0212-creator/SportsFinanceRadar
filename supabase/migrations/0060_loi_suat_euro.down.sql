-- Hoàn tác 0060. Số liệu nạp lại được từ nguồn bất cứ lúc nào.
begin;
alter table public.observations disable trigger user;
delete from public.observations o using public.indicators i where i.id = o.indicator_id and i.provider_key = 'YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_2Y';
alter table public.observations enable trigger user;
delete from public.indicators where provider_key = 'YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_2Y';
commit;
