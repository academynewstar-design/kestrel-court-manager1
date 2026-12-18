
-- Downtown Monday volleyball: self-declared Intermediate/Advanced book immediately;
-- Low Intermediate requires dated Admin review. Existing Season assignments remain unchanged.
create or replace function public.kestrel_downtown_monday_level_gate()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if new.status not in ('pending','confirmed','waitlist') then return new; end if;
 if not exists(select 1 from public.sessions s join public.recurring_schedules rs on rs.id=s.recurring_schedule_id where s.id=new.session_id and rs.source_key='downtown-college-francais-volleyball-monday') then return new; end if;
 if auth.uid() is null or public.is_admin() then return new; end if;
 if exists(select 1 from public.permanent_assignments a where a.session_id=new.session_id and a.user_id=new.user_id) then return new; end if;
 if tg_op='UPDATE' and old.session_id=new.session_id and old.user_id=new.user_id then
   if old.status=new.status and old.player_level is not distinct from new.player_level then return new; end if;
   if old.status='waitlist' and new.status='confirmed' and old.player_level is not distinct from new.player_level then return new; end if;
 end if;
 if new.player_level is null or new.player_level not in ('low_intermediate','intermediate','advanced') then raise exception 'Select your volleyball level before registering for Downtown Monday.'; end if;
 if new.player_level='low_intermediate' then new.status:='pending';new.payment_status:='unpaid'; end if;
 return new;
end $$;
create trigger a_downtown_monday_level_gate before insert or update of status, session_id,user_id,player_level on public.registrations for each row execute function public.kestrel_downtown_monday_level_gate();

create or replace function public.admin_review_downtown_monday_registration(p_registration_id bigint,p_approve boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare sid bigint; r public.registrations%rowtype; s public.sessions%rowtype; result text;
begin
 if auth.uid() is null or not public.is_admin() then raise exception 'Admin only'; end if;
 if p_approve is null then raise exception 'Choose approve or reject'; end if;
 select session_id into sid from public.registrations where id=p_registration_id;
 select * into s from public.sessions where id=sid for update;
 if not found or not exists(select 1 from public.recurring_schedules rs where rs.id=s.recurring_schedule_id and rs.source_key='downtown-college-francais-volleyball-monday') then raise exception 'Not a Downtown Monday registration'; end if;
 select * into r from public.registrations where id=p_registration_id and session_id=sid for update;
 if not found or r.status<>'pending' or r.player_level is distinct from 'low_intermediate' then raise exception 'This request is no longer pending review'; end if;
 if not p_approve then update public.registrations set status='cancelled' where id=r.id; return 'cancelled'; end if;
 if not coalesce(s.dropin_enabled,false) or s.status='closed' or s.availability_status='unavailable' or ((s.session_date+s.start_time) at time zone 'America/Toronto')<=now()+interval '10 minutes' or (s.registration_deadline is not null and s.registration_deadline<now()) then raise exception 'Registration is closed for this session'; end if;
 -- Existing capacity trigger atomically changes confirmed to waitlist if full.
 update public.registrations set status='confirmed',payment_status='unpaid',registered_at=now() where id=r.id returning status into result;
 return result;
end $$;
revoke all on function public.admin_review_downtown_monday_registration(bigint,boolean) from public,anon;
grant execute on function public.admin_review_downtown_monday_registration(bigint,boolean) to authenticated;

-- Individual level submissions are required; anonymous guests cannot bypass the gate.
create or replace function public.kestrel_downtown_monday_guest_gate()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is not null and not public.is_admin() and exists(
 select 1 from public.registrations r join public.sessions s on s.id=r.session_id join public.recurring_schedules rs on rs.id=s.recurring_schedule_id where r.id=new.registration_id and rs.source_key='downtown-college-francais-volleyball-monday'
 ) then raise exception 'Downtown Monday: each player must register individually with their own level.'; end if;
 return new;
end $$;
create trigger downtown_monday_guest_gate before insert on public.activity_registration_guests for each row execute function public.kestrel_downtown_monday_guest_gate();

create or replace function kestrel_groups.downtown_monday_group_gate()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.status in ('pending','approved') and auth.uid() is not null and not public.is_admin() and exists(select 1 from public.sessions s join public.recurring_schedules rs on rs.id=s.recurring_schedule_id where s.id=new.session_id and rs.source_key='downtown-college-francais-volleyball-monday') then raise exception 'Downtown Monday: each player must register individually with their own level.'; end if;
 return new;
end $$;
create trigger downtown_monday_group_gate before insert or update of status on kestrel_groups.requests for each row execute function kestrel_groups.downtown_monday_group_gate();

