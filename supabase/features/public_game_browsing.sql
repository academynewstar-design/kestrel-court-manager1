-- Intentionally public, read-only schedule API. No profiles, rosters, payment
-- addresses or contact details are exposed. Booking RPCs retain their auth checks.
create or replace function public.browse_public_games()
returns table(id bigint,session_date date,start_time time,end_time time,price numeric,
 sport text,city text,location text,court text)
language sql stable security definer set search_path = ''
as $$
 select s.id,s.session_date,s.start_time,s.end_time,s.price,sp.name,l.city,l.name,s.court
 from public.sessions s
 join public.sports sp on sp.id=s.sport_id
 join public.locations l on l.id=s.location_id
 where s.session_date between (now() at time zone 'America/Toronto')::date
 and (now() at time zone 'America/Toronto')::date+90
 and (s.session_date+s.start_time) at time zone 'America/Toronto'>now()
 and s.dropin_enabled and coalesce(s.dropin_spots,s.capacity,0)>0
 and coalesce(s.availability_status,'available')<>'unavailable'
 and s.status in ('open','full')
 and not exists(select 1 from public.sessions blocked
   where blocked.location_id=s.location_id and blocked.sport_id=s.sport_id
   and blocked.session_date=s.session_date and blocked.availability_status='unavailable'
   and s.location_id<>18)
 order by s.session_date,s.start_time,s.id
 limit 1000;
$$;
revoke all on function public.browse_public_games() from public;
grant execute on function public.browse_public_games() to anon,authenticated;
