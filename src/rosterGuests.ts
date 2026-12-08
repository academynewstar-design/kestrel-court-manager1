export function expandRosterGuests(rows:any[]):any[]{
 return rows.flatMap(r=>[r,...(r.activity_registration_guests||[]).map((g:any)=>({...r,id:'guest-'+g.id,user_id:'guest-'+g.id,is_guest:true,registration_type:'dropin',profiles:{full_name:g.guest_name||'Guest'},payment_status:g.payment_status,activity_registration_guests:[]}))]);
}
export function expandTeamGuests(teams:any[],registrations:any[]):any[]{
 return teams.flatMap(t=>[t,...registrations.filter(r=>String(r.user_id)===String(t.user_id)).flatMap(r=>(r.activity_registration_guests||[]).map((g:any)=>({...t,user_id:'guest-'+g.id,profiles:{full_name:g.guest_name||'Guest'}})))]);
}
