create table public.savemax_match_videos_camera2 (
session_id bigint primary key references public.sessions(id) on delete cascade,
youtube_url text not null,
youtube_video_id text not null check(youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
updated_by uuid not null references auth.users(id),
updated_at timestamptz not null default now());
alter table public.savemax_match_videos_camera2 enable row level security;
grant select,insert,update,delete on public.savemax_match_videos_camera2 to authenticated;
create policy camera2_read on public.savemax_match_videos_camera2 for select to authenticated using(true);
create policy camera2_insert on public.savemax_match_videos_camera2 for insert to authenticated with check(public.savemax_can_edit_scores() and updated_by=auth.uid() and exists(select 1 from public.sessions s where s.id=session_id and s.sport_id=4 and s.location_id=18));
create policy camera2_update on public.savemax_match_videos_camera2 for update to authenticated using(public.savemax_can_edit_scores()) with check(public.savemax_can_edit_scores() and updated_by=auth.uid() and exists(select 1 from public.sessions s where s.id=session_id and s.sport_id=4 and s.location_id=18));
create policy camera2_delete on public.savemax_match_videos_camera2 for delete to authenticated using(public.savemax_can_edit_scores());