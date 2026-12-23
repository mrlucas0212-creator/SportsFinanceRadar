begin;
update public.seasons set rules = rules - 'europe' where rules ? 'europe';
commit;
