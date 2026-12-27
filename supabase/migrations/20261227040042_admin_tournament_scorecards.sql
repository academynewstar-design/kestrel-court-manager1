create table public.tournament_scorecards (
 event_id bigint primary key references public.tournament_events(id) on delete cascade,
 state jsonb not null check (jsonb_typeof(state)='object' and octet_length(state::text)<100000),
 version integer not null default 1 check(version>0),
 updated_at timestamptz not null default now()
);
alter table public.tournament_scorecards enable row level security;
revoke all on public.tournament_scorecards from public, anon, authenticated;
grant select,insert,update on public.tournament_scorecards to authenticated;
create policy tournament_scorecards_admin_read on public.tournament_scorecards for select to authenticated using ((select public.is_admin()));
create policy tournament_scorecards_admin_insert on public.tournament_scorecards for insert to authenticated with check ((select public.is_admin()));
create policy tournament_scorecards_admin_update on public.tournament_scorecards for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
