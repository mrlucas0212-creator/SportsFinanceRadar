-- Hoàn tác 0005. Dừng và báo lỗi nếu ba chỉ số này đã có số liệu.
begin;
drop view public.current_observations;
delete from public.indicators where (source_key, provider_key) in (('nyfed', 'effr'), ('bls', 'CUUR0000SA0'), ('ecb', 'D.USD.EUR.SP00.A'));
update public.data_sources set attribution = null where key in ('ecb', 'bls', 'nyfed');
update public.data_sources set terms_url = 'https://www.bls.gov/bls/linksite.htm' where key = 'bls';
alter table public.indicators drop column description_vi, drop column description_en, drop column decimals, drop column transform;
commit;
