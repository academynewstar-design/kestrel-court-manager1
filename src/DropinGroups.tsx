import {useEffect,useRef,useState} from 'react';
import {supabase} from './lib/supabase';

export type DropinGroup={id:number;owner_id:string;owner_name:string;session_id:number;guest_names:string[];total_people:number;status:string;expires_at:string;review_note:string|null;unit_price:number;total_price:number;credit_paid:number;amount_due:number;session_date:string;start_time:string;end_time:string;sport:string;location:string;court:string;member_ids:string[]};
const money=(n:number)=>'$'+Number(n||0).toFixed(2);
const when=(g:DropinGroup)=>g.session_date+' · '+g.start_time.slice(0,5)+'–'+g.end_time.slice(0,5);
const expiry=(g:DropinGroup)=>new Date(g.expires_at).toLocaleString('en-CA',{timeZone:'America/Toronto',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const changed=()=>window.dispatchEvent(new Event('kestrel-group-bookings-changed'));

export function GroupRequestButton({session,availability,registered,level,requests,onSaved,onBookSingle,disabled=false}:{session:any;availability?:{occupied:number;total_capacity:number};registered:boolean;level:string;requests:DropinGroup[];onSaved:()=>void;onBookSingle?:()=>void;disabled?:boolean}){
 const[open,setOpen]=useState(false),[quantity,setQuantity]=useState('1'),[names,setNames]=useState<string[]>([]),[eligible,setEligible]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const dialog=useRef<HTMLDialogElement>(null);
 const active=requests.some(g=>String(g.session_id)===String(session.id)&&['pending','approved'].includes(g.status));
 const max=availability?Math.max(0,availability.total_capacity-availability.occupied+(registered?1:0)):0;
 const count=Number(quantity);
 useEffect(()=>{if(open&&!dialog.current?.open)dialog.current?.showModal()},[open]);
 function editQuantity(value:string){setQuantity(value);const n=Number(value);if(value!==''&&Number.isInteger(n)&&n>0&&n<=max)setNames(old=>Array.from({length:n-1},(_,i)=>old[i]||''))}
 function normalizeQuantity(){const n=Number(quantity);if(quantity===''||!Number.isInteger(n)||n<(registered?2:1)||n>max)return;setNames(old=>Array.from({length:n-1},(_,i)=>old[i]||''))}
 function close(){if(busy)return;dialog.current?.close();setOpen(false)}
 async function submit(){
  if(busy)return;setBusy(true);setError('');
  try{
   if(count===1&&!registered){onBookSingle?.();dialog.current?.close();setOpen(false);return;}
   const{error}=await supabase.rpc('book_dropin_group_direct',{p_session_id:session.id,p_guest_names:names.map(n=>n.trim()),p_level:level,p_eligible:eligible});
   if(error)throw error;setMessage('Guests booked successfully. Your group is confirmed.');
   dialog.current?.close();setOpen(false);setEligible(false);onSaved();changed();
  }catch(e:any){setError(e.message||'Unable to request group spots.')}finally{setBusy(false)}
 }
 return <>{!active&&<div className="rowactions">{!registered&&onBookSingle&&<button type="button" disabled={disabled} onClick={onBookSingle}>{availability&&max===0?'Join Waitlist':'Book my spot'}</button>}<button type="button" className="outline" disabled={disabled||max<2} onClick={()=>{setQuantity('2');setNames(['']);setEligible(false);setOpen(true);setError('');setMessage('')}}>{registered?'Add Guests':'Book with guests'}</button></div>}{message&&<p role="status" className="success">{message}</p>}{open&&<dialog ref={dialog} aria-labelledby={'group-request-title-'+session.id} onCancel={e=>{e.preventDefault();close()}} style={{width:'min(94vw,540px)',maxHeight:'85dvh',overflowY:'auto',border:0,borderRadius:16,padding:24}}>
 <h2 id={'group-request-title-'+session.id}>{registered?'Add guests':'Book Drop-in'}</h2>
 <p>{session.sports?.name} · {session.locations?.name}<br/>{session.session_date} · {session.start_time.slice(0,5)}–{session.end_time.slice(0,5)}</p>
 <p>{max} total places available for your group{registered?' (including your existing spot)':''}. Every person uses one spot.</p>
 <form onSubmit={e=>{e.preventDefault();submit()}}>
 <label>Total people, including you<input required type="number" min={registered?2:1} max={max} step={1} value={quantity} onChange={e=>editQuantity(e.target.value)} onBlur={normalizeQuantity}/></label>
 {names.map((name,i)=><label key={i}>Guest {i+1}: real name<input required maxLength={80} autoComplete="off" value={name} onChange={e=>setNames(old=>old.map((n,k)=>k===i?e.target.value:n))}/></label>)}
 <p><strong>{Number.isInteger(count)&&count>=1?money(count*Number(session.price||0)):'—'} for the whole group</strong> · {money(Number(session.price||0))} per person.</p>
 <p className="muted">Guests are booked directly when spaces are available. Each guest uses one roster spot. Your roster label will show your name + {Math.max(0,count-1)}.</p>
 {registered&&<p className="muted">Your existing spot stays confirmed. An existing payment will be credited.</p>}
 <label style={{display:'flex',alignItems:'flex-start',gap:8}}><input type="checkbox" style={{width:'auto'}} checked={eligible} onChange={e=>setEligible(e.target.checked)}/>I have permission to register these guests and confirm they meet this activity's age and participation requirements.</label>
 <p>The organiser manages payment and attendance for the whole group. Send the amount due, then tap Mark Paid. Not Going cancels every group member.</p>
 {error&&<p className="error" role="alert">{error}</p>}
 <div className="rowactions"><button disabled={busy||(count>1&&!eligible)||!Number.isInteger(count)||count<(registered?2:1)||count>max||names.length!==count-1||names.some(n=>!n.trim())}>{busy?'Booking…':count===1?'Book my spot':'Book '+count+' spots'}</button><button type="button" className="outline" disabled={busy} onClick={close}>Cancel</button></div>
 </form></dialog>}</>;
}

export function MyGroupRequests({requests,onChanged}:{requests:DropinGroup[];onChanged:()=>void}){
 const[busy,setBusy]=useState<number|null>(null),[error,setError]=useState('');
 const rows=requests.slice(0,20);
 async function removeGuest(g:DropinGroup,name:string){if(!window.confirm('Remove '+name+' from '+g.owner_name+'’s group? This releases one spot.'))return;setBusy(g.id);setError('');const{error}=await supabase.rpc('remove_dropin_group_guest',{p_request_id:g.id,p_guest_name:name});if(error)setError(error.message);else{onChanged();changed()}setBusy(null)}
 async function cancel(g:DropinGroup){setBusy(g.id);setError('');const{error}=await supabase.rpc('cancel_dropin_group',{p_request_id:g.id});if(error)setError(error.message);else{onChanged();changed()}setBusy(null)}
 if(!rows.length)return null;
 return <section className="card"><h2>My group Drop-in requests</h2>{error&&<p className="error" role="alert">{error}</p>}{rows.map(g=><article className="notice" key={g.id}><strong>{g.owner_name} + {g.total_people-1} · {g.total_people} people</strong><p>{g.sport} · {g.location} · {g.court}<br/>{when(g)}</p><p><strong>{g.status==='pending'?'Awaiting Admin approval':g.status==='rejected'?'Not approved':g.status==='expired'?'Request expired':g.status==='approved'?'Group confirmed':'Group cancelled'}</strong></p>{g.status==='pending'&&<><p className="muted">Guests are not on the Going List yet. Spots held until {expiry(g)} Toronto time. Do not pay for guests until approval.</p><button className="outline" disabled={busy!==null} onClick={()=>cancel(g)}>{busy===g.id?'Withdrawing…':'Withdraw group request'}</button></>}{g.status==='approved'&&<><p>Manage guests (removing a guest releases their spot):</p>{g.guest_names.map(name=><button key={name} className="outline" disabled={busy!==null} onClick={()=>removeGuest(g,name)}>Remove {name}</button>)}</>}{g.review_note&&<p>Admin: {g.review_note}</p>}</article>)}</section>;
}

export function AdminGroupApprovals(){
 const[requests,setRequests]=useState<DropinGroup[]>([]),[notes,setNotes]=useState<Record<string,string>>({}),[checked,setChecked]=useState<Record<string,boolean>>({}),[busy,setBusy]=useState<number|null>(null),[error,setError]=useState(''),[message,setMessage]=useState('');
 const[loading,setLoading]=useState(false),[loaded,setLoaded]=useState(false);
 const loadingRef=useRef(false);
 async function load(){
  if(loadingRef.current)return;
  loadingRef.current=true;setLoading(true);
  try{
   const{data,error}=await supabase.rpc('list_dropin_groups');
   if(error)throw error;
   setError('');setLoaded(true);setRequests((data||[]).filter((g:DropinGroup)=>['pending','approved'].includes(g.status)));
  }catch(e:any){
   const detail=e?.message||'';
   setError(/failed to fetch|networkerror|network request failed|load failed/i.test(detail)
    ?'Could not connect to load group approvals. Check your connection and tap Refresh. We will also retry when you return to this page or reconnect.'
    :detail||'Could not load group approvals. Tap Refresh to try again.');
  }finally{loadingRef.current=false;setLoading(false)}
 }
 useEffect(()=>{
  load();
  const refresh=()=>{if(document.visibilityState!=='hidden')load()};
  const t=setInterval(refresh,30000);
  window.addEventListener('online',refresh);window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('kestrel-group-bookings-changed',load);
  return()=>{clearInterval(t);window.removeEventListener('online',refresh);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('kestrel-group-bookings-changed',load)};
 },[]);
 async function removeAdminGuest(g:DropinGroup,name:string){if(!window.confirm('Remove '+name+' from '+g.owner_name+'’s booking?'))return;setBusy(g.id);setError('');const{error}=await supabase.rpc('remove_dropin_group_guest',{p_request_id:g.id,p_guest_name:name});if(error)setError(error.message);else{setMessage(name+' removed; spot released.');await load();changed()}setBusy(null)}
 async function review(g:DropinGroup,approve:boolean){setBusy(g.id);setError('');setMessage('');const{error}=await supabase.rpc('review_dropin_group',{p_request_id:g.id,p_approve:approve,p_note:notes[String(g.id)]||null});if(error)setError(error.message);else{setMessage(approve?g.owner_name+' + '+(g.total_people-1)+' approved. All '+g.total_people+' places are now on the roster.':'Group request rejected; held spots released.');await load();changed()}setBusy(null)}
 if(!requests.length&&!error&&!message)return null;
 return <section className="card"><div className="sectionhead"><h2>Group Drop-in approvals{loaded?' ('+requests.length+')':''}</h2><button className="outline" disabled={loading} onClick={load}>{loading?'Loading…':'Refresh'}</button></div>{error&&<p className="error" role="alert">{error}</p>}{message&&<p className="success" role="status">{message}</p>}{requests.map(g=><article className="notice" key={g.id}><h3>{g.owner_name} + {g.total_people-1} · {g.total_people} people</h3><p>{g.sport} · {g.location} · {g.court}<br/>{when(g)}</p><p>Guests: {g.guest_names.join(', ')}</p>{g.status==='approved'&&<div className="rowactions">{g.guest_names.map(name=><button key={name} className="outline" disabled={busy!==null} onClick={()=>removeAdminGuest(g,name)}>Remove {name}</button>)}</div>}<p>{money(g.total_price)} total · hold expires {expiry(g)} Toronto time</p>{g.status==='pending'&&<><label>Optional reply / review note<input maxLength={500} value={notes[String(g.id)]||''} onChange={e=>setNotes(old=>({...old,[g.id]:e.target.value}))}/></label><label style={{display:'flex',alignItems:'flex-start',gap:8}}><input type="checkbox" style={{width:'auto'}} checked={!!checked[String(g.id)]} onChange={e=>setChecked(old=>({...old,[g.id]:e.target.checked}))}/>I checked the guest names and activity eligibility. Capacity will be checked again on approval.</label><div className="rowactions"><button disabled={busy!==null||!checked[String(g.id)]} onClick={()=>review(g,true)}>{busy===g.id?'Saving…':'Approve '+g.total_people+' people'}</button><button className="outline" disabled={busy!==null} onClick={()=>review(g,false)}>Reject</button></div></>}</article>)}</section>;
}

export function collapseGroupRoster(rows:any[],groups:DropinGroup[]){
 const memberToGroup=new Map<string,DropinGroup>();
 groups.filter(g=>g.status==='approved').forEach(g=>g.member_ids.forEach(id=>memberToGroup.set(String(g.session_id)+'|'+id,g)));
 const result:any[]=[];const emitted=new Set<number>();
 for(const row of rows){
  const group=memberToGroup.get(String(row.session_id)+'|'+String(row.user_id));
  if(!group){result.push({...row,party_size:1});continue}
  if(emitted.has(group.id))continue;emitted.add(group.id);
  const members=rows.filter(r=>String(r.session_id)===String(group.session_id)&&group.member_ids.includes(String(r.user_id)));
  const lead=members.find(r=>String(r.user_id)===group.owner_id)||row;
  result.push({...lead,party_size:members.length,profiles:{...lead.profiles,full_name:group.owner_name+(members.length>1?' + '+(members.length-1):'')},group_booking:group});
 }
 return result;
}
