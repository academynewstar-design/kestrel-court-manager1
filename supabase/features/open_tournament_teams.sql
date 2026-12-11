alter table public.tournament_events add column open_teams jsonb not null default '[]'::jsonb check (jsonb_typeof(open_teams)='array');
alter table public.tournament_entries add column joined_team_name text;
create function public.validate_joined_tournament_team() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.joined_team_name is not null and (new.entry_kind <> 'individual' or not exists(select 1 from public.tournament_events e, jsonb_array_elements(e.open_teams) t where e.id=new.event_id and t->>'name'=new.joined_team_name)) then
 raise exception 'Choose an available tournament team'; end if;
 return new;
end $$;
create trigger validate_joined_tournament_team before insert or update on public.tournament_entries for each row execute function public.validate_joined_tournament_team();
create function kestrel_tournaments.open_team_rosters(p_event_id bigint) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and player_type_status='approved') then raise exception 'An active account is required'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('name',t->>'name','players',coalesce(t->'players','[]'::jsonb) || coalesce((select jsonb_agg(n) from public.tournament_entries r cross join unnest(r.player_names) n where r.event_id=e.id and r.joined_team_name=t->>'name' and r.status='registered'),'[]'::jsonb))),'[]'::jsonb) from public.tournament_events e cross join jsonb_array_elements(e.open_teams) t where e.id=p_event_id and e.deleted_at is null);
end $$;
revoke all on function kestrel_tournaments.open_team_rosters(bigint) from public,anon;
grant usage on schema kestrel_tournaments to authenticated;
grant execute on function kestrel_tournaments.open_team_rosters(bigint) to authenticated;
create function public.get_open_tournament_teams(p_event_id bigint) returns jsonb language sql stable set search_path=public,pg_temp as $$ select kestrel_tournaments.open_team_rosters(p_event_id); $$;
revoke all on function public.get_open_tournament_teams(bigint) from public,anon;
grant execute on function public.get_open_tournament_teams(bigint) to authenticated;
update public.tournament_events set open_teams='[{"name":"Smashed","players":["Rob","Jag","Selven","Mala"]}]'::jsonb where slug='mississauga-recreational-volleyball-2026-12-27' and deleted_at is null;
