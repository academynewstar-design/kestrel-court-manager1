-- Preserve shared content when its author is permanently deleted.
alter table public.savemax_match_results alter column updated_by drop not null;
alter table public.savemax_match_videos alter column updated_by drop not null;
alter table public.savemax_match_videos_camera2 alter column updated_by drop not null;
alter table public.bhakti_youtube_tunes alter column uploaded_by drop not null;
alter table kestrel_attendance.history alter column actor drop not null;
create schema if not exists kestrel_player_admin;
revoke all on schema kestrel_player_admin from public,anon;
grant usage on schema kestrel_player_admin to authenticated;
create or replace function kestrel_player_admin.delete_player(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); target public.profiles;
begin
 if actor_id is null or not exists(select 1 from public.profiles where id=actor_id and is_admin) then
  raise exception 'Admin access required' using errcode='42501';
 end if;
 if p_user_id is null or p_user_id=actor_id then raise exception 'You cannot permanently delete your own admin account.'; end if;
 select * into target from public.profiles where id=p_user_id for update;
 if not found then raise exception 'Player not found. Refresh the player list.'; end if;
 if target.is_admin then raise exception 'Another admin account cannot be permanently deleted here.'; end if;
 if target.managed_by is not null then raise exception 'Remove this family member through family management.'; end if;
 if exists(select 1 from public.profiles where id<>p_user_id and (managed_by=p_user_id or login_identity_id=p_user_id)) then
  raise exception 'Move or remove the linked family members before deleting this account.';
 end if;
 -- Remove owned records with restrictive foreign keys before profile cascades.
 delete from public.payment_reviews where user_id=p_user_id;
 delete from public.tournament_entries where user_id=p_user_id or player_id=p_user_id or partner_id=p_user_id;
 delete from public.savemax_match_goals where player_id=p_user_id;
 -- Retain shared content and other players' records without an author reference.
 update public.communications set created_by=null where created_by=p_user_id;
 update public.recurring_permanent_requests set reviewed_by=null where reviewed_by=p_user_id;
 update public.season_court_change_requests set reviewed_by=null where reviewed_by=p_user_id;
 update kestrel_groups.requests set reviewed_by=null where reviewed_by=p_user_id;
 update public.dropin_account_approvals set reviewed_by=null where reviewed_by=p_user_id;
 update public.payment_reviews set verified_by=null where verified_by=p_user_id;
 update kestrel_attendance.sheets set updated_by=null where updated_by=p_user_id;
 update kestrel_attendance.history set actor=null where actor=p_user_id;
 update public.sports_media_links set created_by=null where created_by=p_user_id;
 update public.savemax_match_results set updated_by=null where updated_by=p_user_id;
 update public.savemax_match_videos set updated_by=null where updated_by=p_user_id;
 update public.savemax_match_videos_camera2 set updated_by=null where updated_by=p_user_id;
 update public.bhakti_youtube_tunes set uploaded_by=null where uploaded_by=p_user_id;
 update public.bhakti_members set granted_by=null where granted_by=p_user_id;
 delete from auth.sessions where user_id=p_user_id;
 delete from public.profiles where id=p_user_id;
 delete from auth.users where id=p_user_id;
 if exists(select 1 from public.profiles where id=p_user_id) or exists(select 1 from auth.users where id=p_user_id) then
  raise exception 'Deletion could not be verified';
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function kestrel_player_admin.delete_player(uuid) from public,anon;
grant execute on function kestrel_player_admin.delete_player(uuid) to authenticated;
create or replace function public.admin_permanently_delete_player(p_user_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select kestrel_player_admin.delete_player(p_user_id);
$$;
revoke all on function public.admin_permanently_delete_player(uuid) from public,anon;
grant execute on function public.admin_permanently_delete_player(uuid) to authenticated;
