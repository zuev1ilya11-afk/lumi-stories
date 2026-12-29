begin;
create function public.lumi_wn_continuation_lock_entitlement(p_player uuid,p_story text,p_season text) returns boolean language plpgsql security invoker set search_path='' as $$
declare personal_free boolean;
begin
 if p_story is null or p_season is null or not (p_story='white-noise' and p_season='season-1') then return false;end if;
 select free_access into personal_free from public.players where id=p_player for share;
 if not found then return false;end if;
 if personal_free is true then return true;end if;
 perform 1 from public.star_payments where player_id=p_player and product_id='season:'||p_story||':'||p_season and status='paid' for share;
 return found;
end $$;
create function public.lumi_white_noise_e2_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if (new.story_id='white-noise' and new.season_id='season-1' and new.episode_id='white-noise-s1-e2') or (tg_op='UPDATE' and old.story_id='white-noise' and old.season_id='season-1' and old.episode_id='white-noise-s1-e2') then
 if pg_catalog.current_setting('lumi.white_noise_e2_cas',true) is distinct from 'on' then raise exception 'WHITE_NOISE_E2_CAS_REQUIRED' using errcode='42501';end if;end if;
 return new;
end $$;
create trigger lumi_white_noise_e2_guard before insert or update on public.progress for each row execute function public.lumi_white_noise_e2_guard();
create function public.lumi_white_noise_e2_commit(p_player_id uuid,p_previous jsonb,p_next jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare src public.progress%rowtype; checkpoint public.episode_checkpoints%rowtype; is_start boolean; old_setting text;
begin
 if not public.lumi_wn_continuation_lock_entitlement(p_player_id,'white-noise','season-1') then return null;end if;
 select * into src from public.progress where player_id=p_player_id and story_id='white-noise' and season_id='season-1' for update;
 if not found then return null;end if;
 if p_previous->>'playerId' is distinct from p_player_id::text or p_previous->>'storyId' is distinct from src.story_id or p_previous->>'seasonId' is distinct from src.season_id or p_previous->>'episodeId' is distinct from src.episode_id or p_previous->>'sceneId' is distinct from src.scene_id or (p_previous->>'updatedAt')::timestamptz is distinct from src.updated_at or p_previous->'flags' is distinct from src.flags or (p_previous->>'junhoScore')::integer is distinct from src.junho_score or (p_previous->>'taeyunScore')::integer is distinct from src.taeyun_score or (p_previous->>'truthScore')::integer is distinct from src.truth_score or (p_previous->>'riskScore')::integer is distinct from src.risk_score then return null;end if;
 if p_next->>'storyId' is distinct from 'white-noise' or p_next->>'seasonId' is distinct from 'season-1' or p_next->>'episodeId' is distinct from 'white-noise-s1-e2' or coalesce(p_next->>'sceneId','')='' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' or p_next->'junhoScore' is distinct from '0'::jsonb or p_next->'taeyunScore' is distinct from '0'::jsonb or p_next->'truthScore' is distinct from '0'::jsonb or p_next->'riskScore' is distinct from '0'::jsonb or not ((p_next->'flags') @> src.flags) then return null;end if;
 is_start:=src.episode_id='white-noise-s1-e1';
 if is_start then
 if src.scene_id<>'wn_end' or p_next->>'sceneId'<>'wn2_morning' or p_next->'flags' is distinct from src.flags then return null;end if;
 insert into public.episode_checkpoints(player_id,story_id,season_id,episode_id,scene_id,junho_score,taeyun_score,truth_score,risk_score,flags) values(p_player_id,'white-noise','season-1','white-noise-s1-e2','wn2_morning',0,0,0,0,src.flags) on conflict(player_id,story_id,season_id,episode_id) do nothing;
 select * into checkpoint from public.episode_checkpoints where player_id=p_player_id and story_id='white-noise' and season_id='season-1' and episode_id='white-noise-s1-e2' for share;
 if not found or checkpoint.scene_id<>'wn2_morning' or checkpoint.flags is distinct from src.flags or checkpoint.junho_score<>0 or checkpoint.taeyun_score<>0 or checkpoint.truth_score<>0 or checkpoint.risk_score<>0 then return null;end if;
 elsif src.episode_id<>'white-noise-s1-e2' or src.scene_id in ('wn2_pool_final','wn2_home_final') then return null;
 end if;
 old_setting:=pg_catalog.current_setting('lumi.white_noise_e2_cas',true);
 perform pg_catalog.set_config('lumi.white_noise_e2_cas','on',true);
 update public.progress set episode_id='white-noise-s1-e2',scene_id=p_next->>'sceneId',junho_score=0,taeyun_score=0,truth_score=0,risk_score=0,flags=p_next->'flags',updated_at=pg_catalog.clock_timestamp() where id=src.id returning * into src;
 perform pg_catalog.set_config('lumi.white_noise_e2_cas',coalesce(old_setting,''),true);
 return pg_catalog.jsonb_build_object('playerId',src.player_id,'storyId',src.story_id,'seasonId',src.season_id,'episodeId',src.episode_id,'sceneId',src.scene_id,'junhoScore',src.junho_score,'taeyunScore',src.taeyun_score,'truthScore',src.truth_score,'riskScore',src.risk_score,'flags',src.flags,'updatedAt',src.updated_at);
end $$;

create function public.lumi_wn_continuation_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-wn-paid-continuation-v1'::text;$$;
revoke all on function public.lumi_wn_continuation_lock_entitlement(uuid,text,text),public.lumi_white_noise_e2_guard(),public.lumi_white_noise_e2_commit(uuid,jsonb,jsonb),public.lumi_wn_continuation_readiness() from public,anon,authenticated;
grant execute on function public.lumi_wn_continuation_lock_entitlement(uuid,text,text),public.lumi_white_noise_e2_guard(),public.lumi_white_noise_e2_commit(uuid,jsonb,jsonb),public.lumi_wn_continuation_readiness() to service_role;
commit;
