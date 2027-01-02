-- Additive race safety for the existing WN E1 rewind (49 Stars). Does not
-- authorize a new E2 rewind, change prices, or alter existing reader/payment data.
begin;
create function public.lumi_white_noise_e1_rewind_preapprove(p_payment_id uuid,p_player_id uuid,p_query_id text) returns boolean language plpgsql security invoker set search_path='' as $$
declare src public.progress%rowtype; pay public.star_payments%rowtype; personal_free boolean;
begin
 if p_query_id is null or p_query_id='' or length(p_query_id)>1000 then return false;end if;
 select free_access into personal_free from public.players where id=p_player_id for share;
 if not found then return false;end if;
 -- Shared ordering with E2 CAS: players -> progress -> payment; the trigger
 -- checks payment state while the E1/E2 row lock excludes another approval.
 select * into src from public.progress where player_id=p_player_id and story_id='white-noise' and season_id='season-1' for update;
 if not found then return false;end if;
 select * into pay from public.star_payments where id=p_payment_id and player_id=p_player_id for update;
 if not found or pay.product_id<>'episode-rewind:white-noise-s1-e1' or pay.amount<>49 or pay.currency<>'XTR' then return false;end if;
 if pay.status='approved' and pay.pre_checkout_query_id=p_query_id then return true;end if;
 if pay.status<>'pending' or personal_free is true or src.episode_id<>'white-noise-s1-e1' or src.scene_id<>'wn_end' then return false;end if;
 if exists(select 1 from public.star_payments where player_id=p_player_id and id<>p_payment_id and product_id='episode-rewind:white-noise-s1-e1' and (status='approved' or (status='paid' and fulfilled_at is null))) then return false;end if;
 update public.star_payments set status='approved',pre_checkout_query_id=p_query_id where id=p_payment_id and status='pending';
 return found;
end $$;
create function public.lumi_white_noise_e1_rewind_pending_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.story_id='white-noise' and old.season_id='season-1' and old.episode_id='white-noise-s1-e1' and new.story_id='white-noise' and new.season_id='season-1' and new.episode_id='white-noise-s1-e2' then
 if exists(select 1 from public.star_payments where player_id=old.player_id and product_id='episode-rewind:white-noise-s1-e1' and (status='approved' or (status='paid' and fulfilled_at is null))) then
 raise exception 'WHITE_NOISE_E1_REWIND_PENDING' using errcode='P0001';end if;end if;
 return new;
end $$;
create trigger lumi_white_noise_e1_rewind_pending_guard before update on public.progress for each row execute function public.lumi_white_noise_e1_rewind_pending_guard();
revoke all on function public.lumi_white_noise_e1_rewind_preapprove(uuid,uuid,text),public.lumi_white_noise_e1_rewind_pending_guard() from public,anon,authenticated;
grant execute on function public.lumi_white_noise_e1_rewind_preapprove(uuid,uuid,text),public.lumi_white_noise_e1_rewind_pending_guard() to service_role;
-- WN continuation requires *both* migrations.
create or replace function public.lumi_wn_continuation_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-wn-paid-continuation-v2'::text;$$;
commit;
