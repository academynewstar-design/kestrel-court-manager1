CREATE OR REPLACE FUNCTION public.register_dropin(p_session_id bigint, p_player_level text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s public.sessions%rowtype; confirmed_count integer; season_count integer; effective_capacity integer; v_ids bigint[];
begin
 if auth.uid() is null then raise exception 'You must be signed in'; end if;
 if exists(select 1 from kestrel_groups.requests where owner_id=auth.uid() and session_id=any(kestrel_groups.activity_ids(p_session_id)) and status='pending' and expires_at>now()) then raise exception 'Your group request is awaiting Admin approval';end if;
 if p_player_level not in ('low_intermediate','intermediate','advanced') then raise exception 'Please select a valid player level'; end if;
 select * into s from public.sessions where id=p_session_id for update;
 if not found then raise exception 'Session not found'; end if;
 if ((s.session_date+s.start_time) at time zone 'America/Toronto')<=now()+interval '30 minutes' then raise exception 'Drop-in registration closes 30 minutes before the activity.'; end if;
 if exists(select 1 from public.sports sp where sp.id=s.sport_id and sp.name='volleyball') then
 select activity_ids into v_ids from public.get_volleyball_activity_capacity(p_session_id);
 perform pg_advisory_xact_lock(71107,v_ids[1]::integer);
 if exists(select 1 from public.registrations r where r.user_id=auth.uid() and r.session_id=any(v_ids) and r.status in ('pending','confirmed','waitlist')) then return 'already_registered'; end if;
 end if;
 if not coalesce(s.dropin_enabled,false) or coalesce(s.dropin_spots,0)<=0 then raise exception 'Drop-in is not available for this session'; end if;
 if s.status='closed' or s.availability_status='unavailable' then raise exception 'This activity is unavailable'; end if;
 if ((s.session_date+s.start_time) at time zone 'America/Toronto')<=now() then raise exception 'This session has already started'; end if;
 if s.registration_open_at is not null and now()<s.registration_open_at and not coalesce(s.registration_open_override,false) then raise exception 'Registration opens at %',to_char(s.registration_open_at at time zone 'America/Toronto','FMDay, FMMonth DD at HH12:MI AM'); end if;
 if s.registration_deadline is not null and now()>s.registration_deadline then raise exception 'Registration deadline has passed'; end if;
 if exists(select 1 from public.registrations where user_id=auth.uid() and session_id=p_session_id and status in ('pending','confirmed','waitlist')) then return 'already_registered'; end if;
 select count(*)+kestrel_groups.held(p_session_id) into confirmed_count from public.registrations where session_id=p_session_id and status='confirmed';
 select count(*) into season_count from public.permanent_assignments pa left join public.absences a on a.session_id=pa.session_id and a.user_id=pa.user_id where pa.session_id=p_session_id and not coalesce(a.not_coming,false) and not exists(select 1 from public.registrations r where r.session_id=p_session_id and r.user_id=pa.user_id);
 effective_capacity:=least(coalesce(s.capacity,0),coalesce(s.dropin_spots,s.capacity,0)+season_count);
 if exists(select 1 from public.sports sp where sp.id=s.sport_id and sp.name='volleyball') then
 select occupied,total_capacity into confirmed_count,effective_capacity from public.get_volleyball_activity_capacity(p_session_id);
 season_count:=0;
 end if;
 if s.location_id=17 and exists(select 1 from public.sports sp where sp.id=s.sport_id and lower(sp.name)='badminton') and exists(select 1 from public.permanent_assignments pa join public.sessions assigned on assigned.id=pa.session_id where pa.user_id=auth.uid() and assigned.location_id=s.location_id and assigned.session_date=s.session_date and assigned.start_time=s.start_time and assigned.end_time=s.end_time) then return 'already_registered'; end if;
 if s.location_id=17 and exists(select 1 from public.sports sp where sp.id=s.sport_id and lower(sp.name)='badminton') then
  if exists (
   select 1 from public.registrations r join public.sessions x on x.id=r.session_id
   where r.user_id=auth.uid() and r.status in ('pending','confirmed','waitlist')
   and x.location_id=s.location_id and x.session_date=s.session_date
   and x.start_time=s.start_time and x.end_time=s.end_time
  ) then return 'already_registered'; end if;
  insert into public.registrations(user_id,session_id,status,payment_status,player_level,registration_type)
  values(auth.uid(),p_session_id,'waitlist','unpaid',p_player_level,'dropin')
  on conflict(user_id,session_id) do update set status='waitlist',payment_status='unpaid',player_level=excluded.player_level,registration_type='dropin',registered_at=now();
  return (select r.status from public.registrations r join public.sessions x on x.id=r.session_id
   where r.user_id=auth.uid() and x.location_id=s.location_id and x.session_date=s.session_date
   and x.start_time=s.start_time and x.end_time=s.end_time
   order by r.registered_at desc limit 1);
 end if;
 if confirmed_count+season_count>=effective_capacity then
 insert into public.registrations(user_id,session_id,status,payment_status,player_level) values(auth.uid(),p_session_id,'waitlist','unpaid',p_player_level)
 on conflict(user_id,session_id) do update set status='waitlist',payment_status='unpaid',player_level=excluded.player_level,registration_type='dropin',registered_at=now();
 return (select r.status from public.registrations r join public.sessions x on x.id=r.session_id where r.user_id=auth.uid() and x.location_id=s.location_id and x.session_date=s.session_date and x.start_time=s.start_time and x.end_time=s.end_time order by r.registered_at desc limit 1);end if;
 insert into public.registrations(user_id,session_id,status,payment_status,player_level) values(auth.uid(),p_session_id,'confirmed','unpaid',p_player_level)
 on conflict(user_id,session_id) do update set status='confirmed',payment_status='unpaid',player_level=excluded.player_level,registration_type='dropin',registered_at=now();
 return (select r.status from public.registrations r join public.sessions x on x.id=r.session_id where r.user_id=auth.uid() and x.location_id=s.location_id and x.session_date=s.session_date and x.start_time=s.start_time and x.end_time=s.end_time order by r.registered_at desc limit 1);
end $function$
;
CREATE OR REPLACE FUNCTION kestrel_groups.guard_capacity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
declare cap record; ids bigint[];
begin
 if new.status<>'confirmed' then return new; end if;
 if tg_op='UPDATE' and old.status='confirmed' and old.session_id=new.session_id and old.user_id=new.user_id then return new; end if;
 if exists(select 1 from public.sessions s join public.sports sp on sp.id=s.sport_id where s.id=new.session_id and sp.name='volleyball') then
  select activity_ids into ids from public.get_volleyball_activity_capacity(new.session_id);
  perform pg_catalog.pg_advisory_xact_lock(71107,ids[1]::integer);
  if exists(select 1 from public.registrations r where r.session_id=any(ids) and r.user_id=new.user_id and r.status='confirmed' and not exists(select 1 from public.absences a where a.session_id=r.session_id and a.user_id=r.user_id and a.not_coming))
   or exists(select 1 from public.permanent_assignments pa where pa.session_id=any(ids) and pa.user_id=new.user_id and not exists(select 1 from public.absences a where a.session_id=pa.session_id and a.user_id=pa.user_id and a.not_coming) and not exists(select 1 from public.registrations r where r.session_id=pa.session_id and r.user_id=pa.user_id and r.status='cancelled'))
  then return new; end if;
  select * into cap from public.get_volleyball_activity_capacity(new.session_id);
  if cap.occupied>=cap.total_capacity then new.status:='waitlist'; end if;
  return new;
 end if;
 if exists(select 1 from public.sessions s join public.locations l on l.id=s.location_id join public.sports sp on sp.id=s.sport_id where s.id=new.session_id and lower(l.city)='kitchener' and sp.name='badminton') then return new; end if;
 ids:=kestrel_groups.activity_ids(new.session_id);
 if not exists(select 1 from kestrel_groups.requests where session_id=any(ids) and status in ('pending','approved')) then return new; end if;
 perform kestrel_groups.lock_activity(new.session_id);
 select * into cap from public.get_dropin_session_availability(array[new.session_id]);
 if cap.occupied>=cap.total_capacity then raise exception 'No spots available; some spots may be held for group approval'; end if;
 return new;
end $$;
REVOKE ALL ON FUNCTION kestrel_groups.guard_capacity() FROM public;
