-- Basketball Simulator: online drafts move on without the host.
-- With the host away (not seen for 3 minutes), the person on the clock makes his pick in his own browser, the
-- computer teams pick after him until the next person is on the clock, and his browser sends that state out.
-- Run once in Supabase → SQL Editor. Safe to run again.

-- the person (team) on the clock in a draft, set with every published state
alter table public.leagues add column if not exists on_clock text;

-- publish_state as before, plus the team on the clock (optional: older pages keep working)
drop function if exists public.publish_state(uuid, integer, text, bigint, text, boolean);
create or replace function public.publish_state(p_league uuid, p_from integer, p_data text, p_applied bigint, p_status text, p_reset_done boolean, p_on_clock text default null)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v int;
begin
  if not is_host(p_league) then raise exception 'only the host can do that'; end if;
  update leagues set version = version + 1, applied_upto = greatest(applied_upto, p_applied), status = coalesce(p_status, status), on_clock = p_on_clock, updated_at = now()
    where id = p_league and version = p_from returning version into v;
  if v is null then raise exception 'the league moved on – reload'; end if;
  update league_state set version = v, data = p_data, updated_at = now() where league_id = p_league;
  if p_reset_done then update members set done = false where league_id = p_league; end if;
  return v;
end $function$;

-- the person on the clock sends the draft on (only while the host is away; the others' queued moves stay queued)
create or replace function public.relay_pick(p_league uuid, p_from integer, p_data text, p_status text, p_on_clock text)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v int; l leagues;
begin
  select * into l from leagues where id = p_league;
  if l.id is null or l.on_clock is null or my_team(p_league) is distinct from l.on_clock then raise exception 'not your pick'; end if;
  if exists (select 1 from members where league_id = p_league and role = 'host' and seen_at > now() - interval '3 minutes') then
    raise exception 'the host is online – the host moves the draft on';
  end if;
  update leagues set version = version + 1, status = coalesce(p_status, status), on_clock = p_on_clock, updated_at = now()
    where id = p_league and version = p_from returning version into v;
  if v is null then raise exception 'the league moved on – reload'; end if;
  update league_state set version = v, data = p_data, updated_at = now() where league_id = p_league;
  return v;
end $function$;

revoke all on function public.publish_state(uuid, integer, text, bigint, text, boolean, text) from public, anon;
revoke all on function public.relay_pick(uuid, integer, text, text, text) from public, anon;
grant execute on function public.publish_state(uuid, integer, text, bigint, text, boolean, text) to authenticated;
grant execute on function public.relay_pick(uuid, integer, text, text, text) to authenticated;
