grant select (event_id, state, updated_at) on public.tournament_scorecards to anon;
create policy tournament_scorecards_public_read on public.tournament_scorecards for select to anon, authenticated using (true);
