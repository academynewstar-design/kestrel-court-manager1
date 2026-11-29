create or replace function public.kestrel_open_registration_immediately()
returns trigger language plpgsql set search_path='' as $$
begin new.registration_open_at:=null; new.registration_open_override:=true; return new; end $$;
revoke all on function public.kestrel_open_registration_immediately() from public;
create trigger zz_kestrel_immediate_registration before insert or update on public.sessions for each row execute function public.kestrel_open_registration_immediately();
update public.sessions set registration_open_at=null,registration_open_override=true where session_date>=(now() at time zone 'America/Toronto')::date;
create or replace function public.remove_expired_unpaid_dropins()
returns integer language plpgsql set search_path='' as $$
declare n integer:=0; guests_removed integer:=0; affected bigint[]; local_now timestamp:=now() at time zone 'America/Toronto'; checkpoint timestamptz;
begin
 checkpoint:=(date_trunc('day',local_now)+make_interval(hours=>2*(extract(hour from local_now)::integer/2))) at time zone 'America/Toronto';
 with expired as (
 select r.id,r.user_id,r.session_id from public.registrations r join public.sessions s on s.id=r.session_id
 where r.status='confirmed' and lower(coalesce(r.payment_status,''))='unpaid'
 and (r.registration_type='dropin' or (r.registration_type is null and not exists(select 1 from public.permanent_assignments pa where pa.user_id=r.user_id and pa.session_id=r.session_id)))
 and ((s.session_date+s.start_time) at time zone 'America/Toronto')>now()
 and (r.registered_at<=now()-interval '24 hours' or (s.session_date=local_now::date and r.registered_at<=checkpoint))
 ), removed as (
 update public.registrations r set status='cancelled',payment_status='removed' from expired e where r.id=e.id returning e.user_id,e.session_id
 ), groups_updated as (
 update kestrel_groups.requests g set status='expired' from removed x where g.owner_id=x.user_id and g.session_id=x.session_id and g.status='approved' returning g.id
 )
 select count(*),array_agg(distinct session_id) into n,affected from removed;
 with removed as (
 delete from public.activity_registration_guests g using public.registrations r,public.sessions s
 where g.registration_id=r.id and r.session_id=s.id and r.status='confirmed'
 and lower(coalesce(g.payment_status,''))='unpaid'
 and ((s.session_date+s.start_time) at time zone 'America/Toronto')>now()
 and (g.created_at<=now()-interval '24 hours' or (s.session_date=local_now::date and g.created_at<=checkpoint))
 returning r.session_id
 ) select count(*),coalesce(affected,'{}'::bigint[])||coalesce(array_agg(distinct session_id),'{}'::bigint[]) into guests_removed,affected from removed;
 if affected is not null then perform kestrel_groups.promote(sid) from (select distinct unnest(affected) sid) a; end if;
 return n+guests_removed;
end $$;
revoke all on function public.remove_expired_unpaid_dropins() from public,anon,authenticated;
do $$ declare j record; begin
 for j in select jobid from cron.job where command ilike '%remove_savemax_unpaid_after_16_hours%' loop perform cron.unschedule(j.jobid); end loop;
end $$;
CREATE OR REPLACE FUNCTION public.queue_unpaid_removal_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
 if old.status='confirmed' and lower(coalesce(old.payment_status,''))='unpaid'
 and new.status='cancelled' and new.payment_status='removed'
 and (new.registration_type='dropin' or (new.registration_type is null and not exists(
 select 1 from public.permanent_assignments pa where pa.session_id=new.session_id and pa.user_id=new.user_id))) then
  insert into public.email_notifications(user_id,notification_type,registration_id,recipient_email,subject,body)
  select new.user_id,'unpaid_removed',new.id,p.email,
   'Your Drop-in spot was removed - Kestrel Sports',
   'You have lost your spot for '||coalesce(sp.name,'your activity')||' at '||coalesce(l.name,'your location')||
   ' on '||to_char(s.session_date,'FMDay, FMMonth DD, YYYY')||' at '||to_char(s.start_time,'HH12:MI AM')||
   ' (Toronto time) because your payment status showed Unpaid when the system checked.'||chr(10)||chr(10)||
   'Registration is open immediately. Unpaid bookings are removed after 24 hours. On game day, unpaid bookings are checked every two hours in Toronto time. Registration closes 30 minutes before the activity.'||chr(10)||chr(10)||
   'If registration is still open, you may join again if a spot is available. After sending payment, tap Mark Paid in the app.'||chr(10)||chr(10)||
   'If you already sent payment, please contact Admin through Messages in the app for help.'||chr(10)||'https://kestrelsports.ca'
  from public.profiles p join public.sessions s on s.id=new.session_id
  left join public.sports sp on sp.id=s.sport_id left join public.locations l on l.id=s.location_id
  where p.id=new.user_id and nullif(btrim(p.email),'') is not null;
 end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION kestrel_groups.request(p_session_id bigint, p_guest_names text[], p_level text, p_eligible boolean)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.sessions%rowtype; cap record; ids bigint[]; names text[]; lead_spot integer; result bigint; n text;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and managed_by is null and player_type_status='approved') then raise exception 'An active signed-in account is required';end if;
 if p_eligible is distinct from true then raise exception 'Confirm that every guest has agreed to attend and meets the activity requirements';end if;
 if p_level is null or p_level not in ('low_intermediate','intermediate','advanced') then raise exception 'Select a valid player level';end if;
 perform kestrel_groups.lock_activity(p_session_id);
 select * into s from public.sessions where id=p_session_id;
 ids:=kestrel_groups.activity_ids(p_session_id);
 if not coalesce(s.dropin_enabled,false) or coalesce(s.dropin_spots,0)<=0 or s.status='closed' or s.availability_status='unavailable' then raise exception 'Drop-in is unavailable';end if;
 if ((s.session_date+s.start_time) at time zone 'America/Toronto')<=now()+interval '30 minutes' then raise exception 'Drop-in registration closes 30 minutes before the activity';end if;
 if s.registration_open_at>now() and not coalesce(s.registration_open_override,false) then raise exception 'Registration is not open yet';end if;
 if s.registration_deadline<now() then raise exception 'Registration deadline has passed';end if;
 if exists(select 1 from public.permanent_assignments where user_id=auth.uid() and session_id=any(ids)) then raise exception 'Use a different Drop-in activity for a group booking; your Season spot is managed separately';end if;
 update kestrel_groups.requests set status='expired' where owner_id=auth.uid() and session_id=any(ids) and status='pending' and expires_at<=now();
 if exists(select 1 from kestrel_groups.requests where owner_id=auth.uid() and session_id=any(ids) and status in ('pending','approved')) then raise exception 'You already have an active group request for this activity';end if;
 if exists(select 1 from public.registrations where user_id=auth.uid() and session_id=any(ids) and status in ('pending','waitlist')) then raise exception 'Leave your existing waitlist or pending booking before requesting a group';end if;
 if exists(select 1 from public.registrations where user_id=auth.uid() and session_id=any(ids) and status='confirmed' and session_id<>p_session_id) then raise exception 'Use the session where you already hold a spot';end if;
 select array_agg(regexp_replace(btrim(x),'[[:space:]]+',' ','g') order by i) into names from unnest(p_guest_names) with ordinality a(x,i);
 if names is null or cardinality(names)<1 or cardinality(names)>=s.capacity then raise exception 'Enter guest names for a group that fits this activity';end if;
 if (select count(distinct lower(x)) from unnest(names) x)<>cardinality(names) then raise exception 'Enter each guest once';end if;
 foreach n in array names loop
  if n is null or public.classify_player_name(n)='invalid' then raise exception 'Enter a real name for every guest';end if;
  if exists(select 1 from public.profiles where id=auth.uid() and lower(full_name)=lower(n)) then raise exception 'The group total already includes you; enter guests only';end if;
  if exists(select 1 from kestrel_groups.guest_players g join public.registrations r on r.user_id=g.player_id where g.owner_id=auth.uid() and lower(g.full_name)=lower(n) and r.session_id=any(ids) and r.status in ('confirmed','pending','waitlist')) then raise exception '% already has a spot in this activity',n;end if;
 end loop;
 select * into cap from public.get_dropin_session_availability(array[p_session_id]);
 select case when exists(select 1 from public.registrations where user_id=auth.uid() and session_id=p_session_id and status='confirmed') then 1 else 0 end into lead_spot;
 if cap.total_capacity-cap.occupied < cardinality(names)+1-lead_spot then raise exception 'Not enough spots: % available, % required',greatest(cap.total_capacity-cap.occupied,0),cardinality(names)+1-lead_spot;end if;
 insert into kestrel_groups.requests(owner_id,session_id,guest_names,player_level,expires_at,unit_price,eligibility_confirmed)
 values(auth.uid(),p_session_id,names,p_level,least(now()+interval '24 hours',((s.session_date+s.start_time) at time zone 'America/Toronto')-interval '30 minutes'),coalesce(s.price,0),true)
 returning id into result;
 return result;
end $function$
;