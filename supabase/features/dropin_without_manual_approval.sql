-- Drop-in access uses signed-in identity and explicit account restrictions.
create or replace function kestrel_access.can_book(p_user_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p
 join auth.users u on u.id=coalesce(p.login_identity_id,p.id)
 where p.id=p_user_id and coalesce(p.player_type_status,'')<>'rejected'
 and (u.banned_until is null or u.banned_until<=now())
 and not exists(select 1 from public.blocked_registration_users b where b.user_id=p.id))
$$;
create or replace function kestrel_access.guard_booking() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.status in ('pending','confirmed','waitlist')
    and auth.uid() is not null and not public.is_admin()
    and not kestrel_access.can_book(new.user_id) then
  raise exception 'This account is restricted. Contact the administrator.';
 end if;
 return new;
end $$;
create or replace function kestrel_access.guard_group_request() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.status in ('pending','approved')
    and auth.uid() is not null and not public.is_admin()
    and not kestrel_access.can_book(new.owner_id) then
  raise exception 'This account is restricted. Contact the administrator.';
 end if;
 return new;
end $$;
-- The remaining legacy triggers no longer queue or require manual approval.
create or replace function public.kestrel_require_account_approval() returns trigger
language plpgsql security definer set search_path='' as $$
begin return new; end $$;
create or replace function public.kestrel_account_approval_on_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin return new; end $$;
;
