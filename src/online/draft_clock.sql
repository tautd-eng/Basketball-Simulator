-- Basketball Simulator: the online pick clock keeps running without the host.
-- The server keeps the deadline of the person on the clock. When it has passed (and the host is away), any member of
-- the league may make that team's GM pick and move the draft on. Before it, only the person on the clock can pick.
-- Run once in Supabase → SQL Editor, after draft_relay.sql. Safe to run again.

alter table public.leagues add column if not exists on_clock text;
alter table public.leagues add column if not exists clock_until timestamptz;

-- publish_state: plus the seconds left on the pick clock (optional – older pages keep working)
drop function if exists public.publish_state(uuid, integer, text, bigint, text, boolean);
drop function if exists public.publish_state(uuid, integer, text, bigint, text, boolean, text);
create or replace function public.publish_state(p_league uuid, p_from integer, p_data text, p_applied bigint, p_status text, p_reset_done boolean, p_on_clock text default null, p_clock_left integer default null)
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare v int;
begin
  if not is_host(p_league) then raise exception 'only the host can do that'; end if;
  update leagues set version = version + 1, applied_upto = greatest(applied_upto, p_applied), status = coalesce(p_status, status),
      on_clock = p_on_clock,
      clock_until = case when p_on_clock is null or p_clock_left is null then null else now() + make_interval(secs => p_clock_left) end,
      updated_at = now()
    where id = p_league and version = p_from returning version into v;
  if v is null then raise exception 'the league moved on – reload'; end if;
  update league_state set version = v, data = p_data, updated_at = now() where league_id = p_league;
  if p_reset_done then update members set done = false where league_id = p_league; end if;
  return v;
end $function$;

-- relay_pick: the person on the clock – or, once his time has run out, any member – moves the draft on (host away)
drop function if exists public.relay_pick(uuid, integer, text, text, text);
create or replace function public.relay_pick(p_league uuid, p_from integer, p_data text, p_status text, p_on_clock text, p_clock_left integer default null)
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare v int; l leagues;
begin
  select * into l from leagues where id = p_league;
  if l.id is null or l.on_clock is null or not is_member(p_league) then raise exception 'not your pick'; end if;
  if my_team(p_league) is distinct from l.on_clock and (l.clock_until is null or now() < l.clock_until) then
    raise exception 'not your pick';
  end if;
  if exists (select 1 from members where league_id = p_league and role = 'host' and seen_at > now() - interval '3 minutes') then
    raise exception 'the host is online – the host moves the draft on';
  end if;
  update leagues set version = version + 1, status = coalesce(p_status, status), on_clock = p_on_clock,
      clock_until = case when p_on_clock is null or p_clock_left is null then null else now() + make_interval(secs => p_clock_left) end,
      updated_at = now()
    where id = p_league and version = p_from returning version into v;
  if v is null then raise exception 'the league moved on – reload'; end if;
  update league_state set version = v, data = p_data, updated_at = now() where league_id = p_league;
  return v;
end $function$;

revoke all on function public.publish_state(uuid, integer, text, bigint, text, boolean, text, integer) from public, anon;
revoke all on function public.relay_pick(uuid, integer, text, text, text, integer) from public, anon;
grant execute on function public.publish_state(uuid, integer, text, bigint, text, boolean, text, integer) to authenticated;
grant execute on function public.relay_pick(uuid, integer, text, text, text, integer) to authenticated;
