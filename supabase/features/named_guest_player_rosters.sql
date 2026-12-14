CREATE OR REPLACE FUNCTION kestrel_groups.promote_on_guest_removal()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ declare sid bigint; begin select r.session_id into sid from public.registrations r where r.id=old.registration_id; if sid is not null then perform kestrel_groups.promote(sid);end if; return old; end $function$
;

CREATE OR REPLACE FUNCTION kestrel_groups.roster(p_session_id bigint)
 RETURNS TABLE(player_name text, is_me boolean, party_size integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ids bigint[];
begin
 ids:=kestrel_groups.activity_ids(p_session_id);
 if auth.uid() is null or not (
  exists(select 1 from public.registrations where session_id=any(ids) and user_id=auth.uid() and status='confirmed')
  or exists(select 1 from public.permanent_assignments pa where session_id=any(ids) and user_id=auth.uid()
   and not exists(select 1 from public.absences a where a.session_id=pa.session_id and a.user_id=pa.user_id and a.not_coming)
   and not exists(select 1 from public.registrations r where r.session_id=pa.session_id and r.user_id=pa.user_id and r.status='cancelled'))
 ) then raise exception 'You must be attending this activity to view its roster';end if;
 return query with attendees as (
  select r.user_id from public.registrations r where r.session_id=any(ids) and r.status='confirmed'
   and not exists(select 1 from public.absences a where a.session_id=r.session_id and a.user_id=r.user_id and a.not_coming)
  union select pa.user_id from public.permanent_assignments pa where pa.session_id=any(ids)
   and not exists(select 1 from public.absences a where a.session_id=pa.session_id and a.user_id=pa.user_id and a.not_coming)
   and not exists(select 1 from public.registrations r where r.session_id=pa.session_id and r.user_id=pa.user_id and r.status='cancelled')
 ), grouped as (
  select coalesce(g.owner_id,a.user_id) as lead_id,count(*)::integer as size
  from attendees a left join kestrel_groups.members m on m.player_id=a.user_id
   and exists(select 1 from kestrel_groups.requests q where q.id=m.request_id and q.status='approved' and q.session_id=any(ids))
  left join kestrel_groups.requests g on g.id=m.request_id and g.status='approved' and g.session_id=any(ids)
  group by coalesce(g.owner_id,a.user_id)
 )
 select (coalesce(nullif(p.full_name,''),'Player')||case when g.size>1 then ' + '||(g.size-1)::text else '' end)::text,
 (g.lead_id=auth.uid()),g.size from grouped g join public.profiles p on p.id=g.lead_id 
 union all
 select coalesce(nullif(btrim(guest.guest_name),''),'Guest')::text,false,1
 from public.activity_registration_guests guest
 join public.registrations r on r.id=guest.registration_id
 where r.session_id=any(ids) and r.status='confirmed'
 and not exists(select 1 from public.absences a where a.session_id=r.session_id and a.user_id=r.user_id and a.not_coming);

end $function$
;

CREATE OR REPLACE FUNCTION public.get_my_session_court_roster(p_session_ids bigint[])
 RETURNS TABLE(session_id bigint, user_id uuid, full_name text, court_name text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
with allowed as (
 select s.* from public.sessions s where s.id=any(p_session_ids) and auth.uid() is not null
 and ((s.session_date+s.start_time) at time zone 'America/Toronto') between now()-interval '2 hours' and now()+interval '60 days'
 and (exists(select 1 from public.registrations r where r.session_id=s.id and r.user_id=auth.uid() and r.status='confirmed')
 or exists(select 1 from public.permanent_assignments pa where pa.session_id=s.id and pa.user_id=auth.uid()
 and not exists(select 1 from public.absences ab where ab.session_id=s.id and ab.user_id=auth.uid() and ab.not_coming=true)))
), related as (
 select a.id requested_id,s.id,s.court from allowed a join public.sessions s on
 s.sport_id=a.sport_id and s.location_id=a.location_id and s.session_date=a.session_date and s.start_time=a.start_time and s.end_time=a.end_time
), attendees as (
 select distinct on (x.requested_id,x.user_id) x.requested_id,x.user_id,x.court from (
 select q.requested_id,r.user_id,coalesce(prc.court,q.court) court,1 priority
 from related q join public.registrations r on r.session_id=q.id
 left join public.permanent_roster_courts prc on prc.session_id=q.id and prc.user_id=r.user_id
 where r.status='confirmed' and not exists(select 1 from public.absences ab where ab.session_id=q.id and ab.user_id=r.user_id and ab.not_coming=true)
 union all
 select q.requested_id,pa.user_id,coalesce(prc.court,q.court),2
 from related q join public.permanent_assignments pa on pa.session_id=q.id
 left join public.permanent_roster_courts prc on prc.session_id=q.id and prc.user_id=pa.user_id
 where not exists(select 1 from public.absences ab where ab.session_id=q.id and ab.user_id=pa.user_id and ab.not_coming=true)
 and not exists(select 1 from public.registrations r where r.session_id=q.id and r.user_id=pa.user_id and r.status='cancelled')
 ) x order by x.requested_id,x.user_id,x.priority
)
select a.requested_id,a.user_id,coalesce(nullif(btrim(p.full_name),''),'Player'),coalesce(nullif(a.court,''),'Unassigned')
from attendees a join public.profiles p on p.id=a.user_id

union all
select distinct q.requested_id,md5('activity-guest-'||g.id::text)::uuid,
 coalesce(nullif(btrim(g.guest_name),''),'Guest'),coalesce(nullif(prc.court,''),nullif(q.court,''),'Unassigned')
from related q
join public.registrations r on r.session_id=q.id and r.status='confirmed'
join public.activity_registration_guests g on g.registration_id=r.id
left join public.permanent_roster_courts prc on prc.session_id=q.id and prc.user_id=r.user_id
where not exists(select 1 from public.absences ab where ab.session_id=q.id and ab.user_id=r.user_id and ab.not_coming=true)
$function$
;
revoke all on function kestrel_groups.promote_on_guest_removal() from public,anon,authenticated;
drop trigger if exists promote_waitlist_on_guest_removal on public.activity_registration_guests;
create trigger promote_waitlist_on_guest_removal after delete on public.activity_registration_guests for each row execute function kestrel_groups.promote_on_guest_removal();