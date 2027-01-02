-- Isolated QA only. Run after the migration on a fresh synthetic PostgreSQL database.
-- The service-role-only RPC must preserve a complete audit with optimistic concurrency.
insert into public.lumi_analytics_admins(telegram_user_id) values(900000001);
do $$
begin
 if (select count(*) from public.lumi_season_prices)<>5 then raise exception 'seed count'; end if;
 if (select price_stars from public.lumi_season_prices where story_id='last-online' and season_id='season-1')<>149 then raise exception 'wrong seed'; end if;
 if (select price_stars from public.lumi_season_prices where story_id='house-of-black-roses')<>249 then raise exception 'wrong seed'; end if;
 if (select price_stars from public.lumi_season_prices where story_id='memory-for-two') is not null then raise exception 'pilot enabled'; end if;
 if (select count(*) from public.lumi_pilot_legacy_access)<>1 then raise exception 'legacy E2 snapshot'; end if;
 if has_table_privilege('authenticated','public.lumi_pilot_legacy_access','SELECT') or has_table_privilege('service_role','public.lumi_pilot_legacy_access','INSERT') then raise exception 'legacy access permissions'; end if;
 if has_table_privilege('anon','public.lumi_season_prices','SELECT') or has_table_privilege('authenticated','public.lumi_season_prices','UPDATE') or has_function_privilege('anon','public.set_lumi_season_price(text,text,integer,integer,bigint)','EXECUTE') then raise exception 'reader permissions'; end if;
 if has_table_privilege('service_role','public.lumi_season_prices','UPDATE') then raise exception 'audit bypass'; end if;
end $$;
set role service_role;
do $$
begin
 begin perform * from public.set_lumi_season_price('last-online','season-1',199,1,900000002); raise exception 'unauthorized write'; exception when insufficient_privilege then null; end;
 begin perform * from public.set_lumi_season_price('last-online','season-1',0,1,900000001); raise exception 'invalid price'; exception when invalid_parameter_value then null; end;
 if (select price_stars from public.set_lumi_season_price('memory-for-two','season-1',199,1,900000001))<>199 then raise exception 'draft save'; end if;
 if (select version from public.set_lumi_season_price('last-online','season-1',199,1,900000001))<>2 then raise exception 'live version'; end if;
 if exists(select 1 from public.set_lumi_season_price('last-online','season-1',299,1,900000001)) then raise exception 'stale version was committed'; end if;
 if (select version from public.set_lumi_season_price('last-online','season-1',199,2,900000001))<>2 then raise exception 'no-op version changed'; end if;
 if (select price_stars from public.set_lumi_season_price('last-online','season-2',199,1,900000001))<>199 then raise exception 'S2 draft price'; end if;
 if (select count(*) from public.lumi_season_price_history)<>3 then raise exception 'audit count'; end if;
 if not exists(select 1 from public.lumi_season_price_history where story_id='last-online' and old_price_stars=149 and new_price_stars=199 and version=2 and actor_telegram_user_id=900000001) then raise exception 'audit detail'; end if;
end $$;
reset role;
