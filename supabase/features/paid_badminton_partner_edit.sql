CREATE OR REPLACE FUNCTION public.validate_tournament_entry()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare event_row public.tournament_events; player_name text; admin_actor boolean;
begin
  admin_actor:=coalesce(public.is_admin(),false);
  if TG_OP='UPDATE' and (new.user_id<>old.user_id or new.event_id<>old.event_id or new.created_at<>old.created_at) then
    raise exception 'Entry ownership, event and creation date cannot be changed';
  end if;
  select * into strict event_row from public.tournament_events where id=new.event_id;
  if not admin_actor then
    if auth.uid() is null or new.user_id<>auth.uid() or not exists(select 1 from public.profiles where id=auth.uid() and player_type_status='approved') then
      raise exception 'An active account is required';
    end if;
    if event_row.status<>'open' or event_row.starts_at<=now() then
      raise exception 'Tournament registration is closed. Contact Admin for changes';
    end if;
    if TG_OP='INSERT' then
      new.created_at:=now();
      if new.payment_status<>'unpaid' or new.status<>'registered' then
        raise exception 'Register first, then record payment after sending it';
      end if;
    else
      if old.payment_status='paid' and new.payment_status<>'paid' then
        raise exception 'Contact Admin to change a paid entry';
      end if;
      if old.payment_status='paid' and (new.entry_kind<>old.entry_kind or (event_row.registration_format='season_badminton_doubles' and new.player_id is distinct from old.player_id) or (coalesce(event_row.registration_format,'')<>'season_badminton_doubles' and (new.team_name is distinct from old.team_name or new.player_names<>old.player_names))) then
        raise exception 'Contact Admin to change a paid entry';
      end if;
      if new.payment_status='paid' and (new.status<>'registered' or old.status<>'registered') and new.payment_status<>old.payment_status then
        raise exception 'Only an active registration can be marked paid';
      end if;
    end if;
  end if;
  foreach player_name in array new.player_names loop
    if player_name is null or length(btrim(player_name)) not between 2 and 100 then
      raise exception 'Enter a real player name for each participant';
    end if;
  end loop;
  return new;
end $function$
;