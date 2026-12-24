begin;
update public.authors set name = replace(name, 'Sports Finance Radar', 'Lucas Sport'), bio_vi = replace(bio_vi, 'Sports Finance Radar', 'Lucas Sport'), bio_en = replace(bio_en, 'Sports Finance Radar', 'Lucas Sport')
  where slug = 'ban-bien-tap';
update public.data_sources set attribution = replace(attribution, 'Sports Finance Radar', 'Lucas Sport') where attribution like '%Sports Finance Radar%';
commit;
