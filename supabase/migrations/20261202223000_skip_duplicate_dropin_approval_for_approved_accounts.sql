-- Account approval is sufficient for every drop-in sport and location.
-- Keep pending/rejected account handling and season approvals unchanged.
create or replace function public.kestrel_skip_duplicate_dropin_approval()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
 if new.status='pending'
 and exists (
   select 1 from public.profiles p where p.id=new.user_id
   and p.player_type_status is distinct from 'rejected'
   and (
     exists(select 1 from public.dropin_account_approvals a where a.user_id=p.id and a.status='approved')
     or (p.player_type_status='approved' and not exists(
       select 1 from public.dropin_account_approvals a where a.user_id=p.id and a.status='rejected'
     ))
   )
 ) then
   new.status := 'approved';
   new.reviewed_at := now();
 end if;
 return new;
end;
$$;
revoke all on function public.kestrel_skip_duplicate_dropin_approval() from public;
create trigger kestrel_skip_duplicate_dropin_approval
before insert or update on public.dropin_player_requests
for each row execute function public.kestrel_skip_duplicate_dropin_approval();

-- Reconcile redundant requests; the trigger only clears requests for approved accounts.
update public.dropin_player_requests set status=status where status='pending';
