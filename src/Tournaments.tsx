import BadmintonTournamentCard from './BadmintonTournament';
import {useEffect,useState} from 'react';
import {supabase} from './lib/supabase';

export type TournamentEvent={id:number;title:string;city:string;starts_at:string;individual_fee:number;team_fee:number;minimum_age:number;location_details:string;payment_email:string|null;status:string;registration_format?:string;open_teams?:{name:string}[];sports:{name:string}};
export type TournamentEntry={id:number;event_id:number;user_id:string;entry_kind:'individual'|'team';team_name:string|null;player_names:string[];status:string;payment_status:string;contact_phone?:string;player_id?:string;partner_id?:string;player_level?:string;partner_level?:string;profiles?:{full_name:string;email:string}};
type Event=TournamentEvent;
type Entry=TournamentEntry;
const eventSelect='id,title,city,starts_at,individual_fee,team_fee,minimum_age,location_details,payment_email,status,registration_format,open_teams,sports(name)';
const currency=(v:number)=>new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD',maximumFractionDigits:0}).format(v);
const eventTime=(v:string)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',weekday:'long',year:'numeric',month:'long',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(v))+' (Toronto time)';
export const entryFee=(event:Pick<Event,'individual_fee'|'team_fee'>,kind:Entry['entry_kind'])=>kind==='team'?event.team_fee:event.individual_fee;

export function VolleyballTournamentWhatsApp(){
 const message='Hi Kestrel Sports, I would like more information about the volleyball tournament.';
 return <a className="button outline" href={'https://wa.me/14379954821?text='+encodeURIComponent(message)} target="_blank" rel="noopener noreferrer">WhatsApp Admin for more info</a>;
}

export default function Tournaments({profile}:{profile:{id:string;full_name:string}}){
 const[events,setEvents]=useState<Event[]>([]),[entries,setEntries]=useState<Entry[]>([]);
 const[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState('');
 async function load(){
  const[a,b]=await Promise.all([supabase.from('tournament_events').select(eventSelect).is('deleted_at',null).order('starts_at'),supabase.from('tournament_entries').select('*').or(`user_id.eq.${profile.id},player_id.eq.${profile.id},partner_id.eq.${profile.id}`)]);
  setError(a.error?.message||b.error?.message||'');setEvents(((a.data||[]) as unknown as Event[]).filter(event=>event.id!==4)); /* Completed Dec 27 Mississauga tournament: retained for admins only. */setEntries(b.data||[]);setLoading(false);
 }
 useEffect(()=>{load()},[profile.id]);
 return <details open className="card upcoming-games" id="tournaments"><summary><strong>🏆 Tournaments</strong><span className="muted">Expand for details &amp; registration</span></summary><p>Choose a tournament below to view its eligibility rules and register.</p>
  <button className="outline" onClick={load}>Refresh tournaments</button>
  {loading&&<p role="status">Loading tournaments…</p>}{error&&<p role="alert" className="error">Unable to load tournaments: {error}</p>}{message&&<p role="status">{message}</p>}
  {!loading&&!error&&events.length===0&&<p>No tournaments are listed yet.</p>}
  {events.map(event=>event.registration_format==='season_badminton_doubles'?<BadmintonTournamentCard key={event.id} event={event} profile={profile} entry={entries.find(e=>e.event_id===event.id)} onSaved={async(text)=>{setMessage(text);await load()}}/>:<TournamentCard key={event.id} event={event} profile={profile} entry={entries.find(e=>e.event_id===event.id)} onSaved={async(text)=>{setMessage(text);await load()}}/>)}
 </details>;
}
function TournamentCard({event,entry,profile,onSaved}:{event:Event;entry?:Entry;profile:{id:string;full_name:string};onSaved:(text:string)=>Promise<void>}){
 const[kind,setKind]=useState<'individual'|'team'>('individual'),[teamName,setTeamName]=useState(''),[names,setNames]=useState(''),[eligible,setEligible]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const[phone,setPhone]=useState('');
 const requiresPhone=event.sports?.name==='volleyball';
 const requiresAge=event.minimum_age>0;
 const validPhone=phone.replace(/\D/g,'').length>=10&&phone.replace(/\D/g,'').length<=15;
 const[clock,setClock]=useState(Date.now());useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),30000);return()=>clearInterval(timer)},[]);
 const open=event.status==='open'&&new Date(event.starts_at).getTime()>clock;
 const registered=entry?.status==='registered';
 async function save(){
  const players=kind==='team'?names.split('\n').map(n=>n.trim()).filter(Boolean):[profile.full_name.trim()];
  if(requiresPhone&&!validPhone){setError('Enter a valid contact phone number (10–15 digits).');return}
  if(requiresAge&&!eligible||players.length===0||players.some(n=>n.length<2)||kind==='team'&&!teamName.trim()){setError('Complete the name fields and eligibility confirmation.');return}
  setBusy(true);setError('');
  const payload={event_id:event.id,user_id:profile.id,entry_kind:kind,team_name:kind==='team'?teamName.trim():null,player_names:players,eligibility_confirmed:true,...(requiresPhone?{contact_phone:phone.trim()}:{}),status:'registered'};
  const result=await supabase.from('tournament_entries').insert(payload).select('id').single();
  if(result.error)setError(result.error.code==='23505'?'You already have an entry. Refresh tournaments to view it.':result.error.message);
  else await onSaved('Tournament entry saved. Payment is pending.');
  setBusy(false);
 }
 async function update(values:Partial<Entry>,text:string){
  if(!entry)return;setBusy(true);setError('');
  const{error}=await supabase.from('tournament_entries').update(values).eq('id',entry.id).eq('user_id',profile.id).select('id').single();
  if(error)setError(error.message);else await onSaved(text);setBusy(false);
 }
 return <article className="notice"><h3>{event.title}</h3><p><strong>{event.city} · {event.sports?.name}</strong></p><p>{eventTime(event.starts_at)}</p><p><strong>{currency(event.individual_fee)} per player or {currency(event.team_fee)} per team{requiresAge&&<> · Ages {event.minimum_age}+</>}</strong></p><p>{event.location_details}</p>
  {requiresPhone&&event.status!=='cancelled'&&<div className="rowactions"><VolleyballTournamentWhatsApp/></div>}
  {requiresPhone&&event.status!=='cancelled'&&<PublicTournamentScores eventId={event.id}/>}
  {event.status==='cancelled'?<p className="error">This tournament is cancelled.</p>:!open&&<p>Registration closed.</p>}
  {entry&&<div className="notice"><h4>My tournament entry</h4><p>{entry.entry_kind==='team'?'Team: '+entry.team_name:'Individual entry'} · {entry.status==='cancelled'?'Cancelled':'Registered'}</p><p>{entry.player_names.join(', ')}</p><p><strong>{currency(entryFee(event,entry.entry_kind))} {entry.entry_kind==='team'?'for the whole team':'for your entry'}</strong> · {entry.payment_status==='paid'?'Marked paid':'Payment pending'}</p>
   {registered&&entry.payment_status!=='paid'&&<p>{event.payment_email?<>Send {currency(entryFee(event,entry.entry_kind))} to <strong>{event.payment_email}</strong>. Include your name{entry.entry_kind==='team'?' and team name':''}.</>:<>Use <strong>Messages</strong> to ask Admin for tournament payment instructions.</>}</p>}
   {entry.status==='cancelled'&&<p>For payment or refund questions, contact Admin through Messages.</p>}
   {open&&registered&&<div className="rowactions"><button disabled={busy||entry.payment_status==='paid'} onClick={()=>{if(window.confirm('Only mark Paid after sending your tournament payment. False payment claims may result in account suspension. Have you sent the payment?'))update({payment_status:'paid'},'Tournament entry marked paid.')}}>{entry.payment_status==='paid'?'Paid ✓':'Mark tournament Paid'}</button><button className="outline" disabled={busy} onClick={()=>{if(window.confirm('Cancel your tournament entry? Contact Admin for any refund request.'))update({status:'cancelled'},'Tournament entry cancelled.')}}>Cancel tournament entry</button></div>}
   {open&&entry.status==='cancelled'&&<button disabled={busy} onClick={()=>update({status:'registered'},'Tournament entry restored with its previous payment status.')}>Rejoin tournament</button>}
  </div>}
  {!entry&&open&&<div className="form"><label>Entry type<select value={kind} onChange={e=>{setKind(e.target.value as 'individual'|'team');setEligible(false)}}><option value="individual">Individual — {currency(event.individual_fee)}</option><option value="team">Team — {currency(event.team_fee)} total</option></select></label>
   {kind==='individual'?<p>Player: <strong>{profile.full_name}</strong></p>:<><label>Team name<input value={teamName} maxLength={100} onChange={e=>setTeamName(e.target.value)}/></label><label>Player names (one per line, including yourself if playing)<textarea value={names} maxLength={10000} rows={5} onChange={e=>setNames(e.target.value)}/></label><p>You are the team contact. Team members included here do not need to register individually for the same team.</p></>}
   {requiresPhone&&<label>Contact phone number<input type="tel" autoComplete="tel" value={phone} maxLength={30} onChange={e=>setPhone(e.target.value)} required/></label>}
   {requiresAge&&<label style={{display:'flex',alignItems:'flex-start',gap:8}}><input type="checkbox" checked={eligible} onChange={e=>setEligible(e.target.checked)} style={{width:'auto'}}/>{kind==='team'?`I confirm all listed players are ${event.minimum_age}+ and I have permission to register this team.`:`I confirm I am ${event.minimum_age} or older.`}</label>}
   <p><strong>Total: {currency(entryFee(event,kind))}</strong>{kind==='team'?' for the whole team':''}</p><button disabled={busy||requiresAge&&!eligible||requiresPhone&&!validPhone||kind==='team'&&(!teamName.trim()||!names.trim())} onClick={save}>{busy?'Saving…':kind==='team'?'Register team':'Register individually'}</button>
  </div>}
  {error&&<p role="alert" className="error">{error}</p>}
 </article>;
}

export function AdminTournaments(){
 const[events,setEvents]=useState<Event[]>([]),[entries,setEntries]=useState<Entry[]>([]),[selected,setSelected]=useState(''),[email,setEmail]=useState(''),[status,setStatus]=useState('open'),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 async function load(){const[a,b]=await Promise.all([supabase.from('tournament_events').select(eventSelect).is('deleted_at',null).order('starts_at'),supabase.from('tournament_entries').select('*,profiles!user_id(full_name,email)').order('created_at')]);setMessage(a.error?.message||b.error?.message||'');setEvents((a.data||[]) as unknown as Event[]);setEntries(b.data||[]);setLoading(false)}
 useEffect(()=>{load()},[]);
 const event=events.find(e=>String(e.id)===selected),list=entries.filter(e=>String(e.event_id)===selected);
 const[allocations,setAllocations]=useState<{entry_id:number;allocation_status:string}[]>([]);
 useEffect(()=>{let active=true;setAllocations([]);if(event?.registration_format==='season_badminton_doubles')supabase.rpc('get_badminton_tournament_status',{p_event_id:event.id}).then(({data,error})=>{if(!active)return;if(error)setMessage(error.message);else setAllocations(data?.entries||[])});return()=>{active=false}},[selected,entries]);
 async function updateEntry(entry:Entry,values:Partial<Entry>){setBusy(true);const{error}=await supabase.from('tournament_entries').update(values).eq('id',entry.id).select('id').single();if(error)setMessage(error.message);else{await load();setMessage('Tournament entry updated.')}setBusy(false)}
 async function deleteTournament(){
  if(!event||busy||!window.confirm('Delete "'+event.title+'" from tournament lists? Registration and payment records will be kept.'))return;
  setBusy(true);setMessage('');
  try{const{error}=await supabase.rpc('admin_delete_tournament',{p_event_id:event.id});if(error)throw error;setSelected('');await load();setMessage('Tournament deleted from tournament lists.');}
  catch(error:any){setMessage(error.message||'Unable to delete tournament. Please retry.');}finally{setBusy(false)}
 }
 async function saveSettings(){if(!event)return;setBusy(true);const{error}=await supabase.from('tournament_events').update({payment_email:email.trim()||null,status}).eq('id',event.id).select('id').single();if(error)setMessage(error.message);else{await load();setMessage('Tournament settings saved.')}setBusy(false)}
 return <section className="card"><h2>🏆 Tournament registrations</h2><button className="outline" onClick={load}>Refresh tournament entries</button>{loading&&<p>Loading tournaments…</p>}{message&&<p role="status">{message}</p>}
  <label>Tournament<select value={selected} onChange={e=>{setSelected(e.target.value);const event=events.find(x=>String(x.id)===e.target.value);setEmail(event?.payment_email||'');setStatus(event?.status||'open')}}><option value="">Choose tournament</option>{events.map(e=><option key={e.id} value={e.id}>{e.title} · {eventTime(e.starts_at)}</option>)}</select></label>
  {event&&<><form onSubmit={e=>{e.preventDefault();saveSettings()}}><label>Tournament payment email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Payment recipient"/></label><label>Registration status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="open">Open</option><option value="closed">Closed</option><option value="cancelled">Tournament cancelled</option></select></label><button disabled={busy}>Save tournament settings</button><button type="button" className="danger" disabled={busy} onClick={deleteTournament}>Delete tournament</button></form>
   {event.sports?.name?.toLowerCase()==='volleyball'&&<TournamentScoreManager key={event.id} eventId={event.id} suggested={Array.from(new Map([...list.filter(e=>e.status==='registered'&&e.entry_kind==='team').map(e=>e.team_name||''),...(event.open_teams||[]).map(t=>t.name)].map(n=>n.trim()).filter(Boolean).map(n=>[n.toLowerCase(),n])).values())}/>}
   <p>{list.filter(e=>e.status==='registered'&&e.entry_kind==='team').length} team entries · {list.filter(e=>e.status==='registered'&&e.entry_kind==='individual').length} individual entries · {list.filter(e=>e.status==='registered'&&e.payment_status==='unpaid').length} unpaid entries</p>
   {list.map(entry=><article className="notice" key={entry.id}><h3>{entry.entry_kind==='team'?entry.team_name:'Individual: '+entry.player_names[0]}</h3><p>Contact: {entry.profiles?.full_name} · {entry.profiles?.email}</p>{entry.contact_phone&&<p>Phone: <a href={'tel:'+entry.contact_phone.replace(/[^+\d]/g,'')}>{entry.contact_phone}</a></p>}<p>Players: {entry.player_names.join(', ')}</p>{event.registration_format==='season_badminton_doubles'&&<p>Levels: {entry.player_level==='low_intermediate'?'Low Intermediate':'Intermediate'} / {entry.partner_level==='low_intermediate'?'Low Intermediate':'Intermediate'}</p>}<p>{event.registration_format==='season_badminton_doubles'?(entry.status==='cancelled'?'Cancelled':allocations.find(a=>a.entry_id===entry.id)?.allocation_status||'Checking spot status…'):entry.status} · {currency(entryFee(event,entry.entry_kind))} · {entry.payment_status}</p><div className="rowactions"><button disabled={busy||entry.status!=='registered'} onClick={()=>updateEntry(entry,{payment_status:entry.payment_status==='paid'?'unpaid':'paid'})}>{entry.payment_status==='paid'?'Change to Unpaid':'Mark Paid'}</button><button className="outline" disabled={busy} onClick={()=>{if(window.confirm('Change this tournament entry status?'))updateEntry(entry,{status:entry.status==='registered'?'cancelled':'registered'})}}>{entry.status==='registered'?'Cancel entry':'Restore entry'}</button></div></article>)}
   {list.length===0&&<p>No tournament registrations yet.</p>}
  </>}
 </section>;
}

type ScoreMatch={id:string;round:number;court:number;a:string;b:string;sa:number|null;sb:number|null};
type ScoreState={teams:string[];courts:number;group:ScoreMatch[];semis:ScoreMatch[];final:ScoreMatch|null};
// Display-only abbreviations: preserve full team names in saved scores and standings.
export function tournamentTeamCodes(teams:string[]){
 const codes=new Map<string,string>(),used=new Set<string>();
 const base=(name:string)=>name.normalize('NFKD').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,3)||'T';
 const reserved=new Set(teams.map(base));
 for(const name of teams){
  if(codes.has(name))continue;
  const prefix=base(name);let code=prefix;
  if(used.has(code)){
   let i=1;
   do{const suffix=(i++).toString(36).toUpperCase();code=prefix.slice(0,3-suffix.length)+suffix}while(used.has(code)||reserved.has(code));
  }
  codes.set(name,code);used.add(code);
 }return codes;
}
function TeamCodeLegend({codes}:{codes:Map<string,string>}){
 return <div style={{display:'flex',flexWrap:'wrap',columnGap:16,rowGap:4,margin:'10px 0'}} aria-label="Team abbreviations">{Array.from(codes,([name,code])=><small key={name}><strong>{code}</strong> – {name}</small>)}</div>;
}
function TeamCode({name,codes}:{name:string;codes:Map<string,string>}){
 return <span title={name} aria-label={name}>{codes.get(name)||name}</span>;
}
const completeScore=(m:ScoreMatch)=>m.sa!==null&&m.sb!==null&&m.sa!==m.sb;
const winner=(m:ScoreMatch)=>completeScore(m)?(m.sa!>m.sb!?m.a:m.b):'';
function newMatch(id:string,round:number,court:number,a:string,b:string):ScoreMatch{return{id,round,court,a,b,sa:null,sb:null}}
export function roundRobin(teams:string[],courts:number){
 const pool=[...teams];if(pool.length%2)pool.push('');
 const matches:ScoreMatch[]=[];let slot=1;
 for(let r=0;r<pool.length-1;r++){
  let pair=0;
  for(let i=0;i<pool.length/2;i++){const a=pool[i],b=pool[pool.length-1-i];if(!a||!b)continue;
   matches.push(newMatch('g'+(matches.length+1),slot+Math.floor(pair/courts),pair%courts+1,a,b));pair++}
  slot+=Math.ceil(pair/courts);pool.splice(1,0,pool.pop()!);
 }return matches;
}
export function tournamentStandings(teams:string[],matches:ScoreMatch[]){
 const rows=teams.map(name=>({name,played:0,wins:0,losses:0,pf:0,pa:0,diff:0}));
 for(const m of matches){if(!completeScore(m))continue;const a=rows.find(r=>r.name===m.a),b=rows.find(r=>r.name===m.b);if(!a||!b)continue;
  const sa=m.sa!,sb=m.sb!;a.played++;b.played++;a.pf+=sa;a.pa+=sb;b.pf+=sb;b.pa+=sa;
  if(sa>sb){a.wins++;b.losses++}else{b.wins++;a.losses++}a.diff=a.pf-a.pa;b.diff=b.pf-b.pa;
 }return rows.sort((a,b)=>b.wins-a.wins||b.diff-a.diff||b.pf-a.pf||a.name.localeCompare(b.name));
}
function TournamentScoreRow({match,disabled,onSave,codes}:{match:ScoreMatch;disabled:boolean;onSave:(a:number,b:number)=>void;codes:Map<string,string>}){
 const[a,setA]=useState(match.sa===null?'':String(match.sa)),[b,setB]=useState(match.sb===null?'':String(match.sb));
 useEffect(()=>{setA(match.sa===null?'':String(match.sa));setB(match.sb===null?'':String(match.sb))},[match.sa,match.sb]);
 const valid=/^\d+$/.test(a)&&/^\d+$/.test(b)&&Number(a)<=999&&Number(b)<=999&&Number(a)!==Number(b);
 return <form className="notice" style={{margin:'6px 0'}} onSubmit={e=>{e.preventDefault();if(valid&&!disabled)onSave(Number(a),Number(b))}}>
  <small className="muted">{match.id.startsWith('g')?'Round '+match.round+' · Court '+match.court:match.id==='f'?'Final':'Semifinal '+match.id.slice(1)}</small>
  <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) 72px 72px minmax(0,1fr)',alignItems:'center',gap:8}}>
   <strong style={{overflowWrap:'anywhere'}}><TeamCode name={match.a} codes={codes}/></strong><input aria-label={match.a+' score '+match.id} inputMode="numeric" type="number" min={0} max={999} step={1} value={a} disabled={disabled} onChange={e=>setA(e.target.value)}/>
   <input aria-label={match.b+' score '+match.id} inputMode="numeric" type="number" min={0} max={999} step={1} value={b} disabled={disabled} onChange={e=>setB(e.target.value)}/><strong style={{overflowWrap:'anywhere'}}><TeamCode name={match.b} codes={codes}/></strong>
  </div><div className="rowactions"><button disabled={disabled||!valid||(Number(a)===match.sa&&Number(b)===match.sb)}>Save score</button>{completeScore(match)&&<span className="success">Winner: <TeamCode name={winner(match)} codes={codes}/></span>}</div>
 </form>
}
function TournamentScoreManager({eventId,suggested}:{eventId:number;suggested:string[]}){
 const[state,setState]=useState<ScoreState|null>(null),[version,setVersion]=useState(0),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[teamText,setTeamText]=useState(suggested.join('\n')),[courts,setCourts]=useState(2),[seeds,setSeeds]=useState<string[]>([]);
 async function load(){setLoading(true);setError('');const{data,error}=await supabase.from('tournament_scorecards').select('state,version').eq('event_id',eventId).maybeSingle();
  if(error)setError(error.message);else{setState(data?.state||null);setVersion(data?.version||0);setSeeds([])}setLoading(false)}
 useEffect(()=>{void load()},[eventId]);
 async function save(next:ScoreState){if(busy)return;setBusy(true);setError('');setNotice('');
  try{const payload={state:next,version:version+1,updated_at:new Date().toISOString()};
   const result=version===0?await supabase.from('tournament_scorecards').insert({event_id:eventId,...payload}).select('version').single():await supabase.from('tournament_scorecards').update(payload).eq('event_id',eventId).eq('version',version).select('version').maybeSingle();
   if(result.error)throw result.error;if(!result.data)throw new Error('Another admin updated the tournament. Refresh scores before saving again.');
   setState(next);setVersion(result.data.version);setNotice('Saved.');
  }catch(e:any){setError(e.message||'Could not save. Please refresh and retry.')}finally{setBusy(false)}
 }
 const teams=teamText.split('\n').map(t=>t.trim()).filter(Boolean),validTeams=teams.length>=4&&teams.length<=32&&new Set(teams.map(t=>t.toLowerCase())).size===teams.length;
 const standings=state?tournamentStandings(state.teams,state.group):[];
 const codes=tournamentTeamCodes(state?.teams||[]);
 const finished=!!state&&state.group.length>0&&state.group.every(completeScore);
 const tied=(a:typeof standings[number],b:typeof standings[number])=>a.wins===b.wins&&a.diff===b.diff&&a.pf===b.pf;
 const seedNames=seeds.length===4?seeds:standings.slice(0,4).map(r=>r.name);
 const seedValid=seedNames.length===4&&new Set(seedNames).size===4&&seedNames.every((n,i)=>{const row=standings.find(r=>r.name===n);return !!row&&tied(row,standings[i])});
 const hasTie=standings.slice(0,4).some((r,i)=>standings.some((s,j)=>i!==j&&tied(r,s)));
 function saveMatch(m:ScoreMatch,a:number,b:number){if(!state)return;const updated={...m,sa:a,sb:b};
  if(m.id.startsWith('g')){if(state.semis.length)return;void save({...state,group:state.group.map(x=>x.id===m.id?updated:x)});return}
  if(m.id==='f'){void save({...state,final:updated});return}
  if(state.final&&completeScore(state.final))return;
  const semis=state.semis.map(x=>x.id===m.id?updated:x);const final=semis.every(completeScore)?newMatch('f',0,1,winner(semis[0]),winner(semis[1])):null;
  void save({...state,semis,final});
 }
 return <section className="card" style={{margin:'16px 0'}}><h2>🏐 Scores &amp; playoffs</h2><button type="button" className="outline" disabled={loading||busy} onClick={load}>Refresh scores</button>
 {error&&<p role="alert" className="error">{error}</p>}{notice&&<p role="status" className="success">{notice}</p>}
 {loading?<p>Loading scores…</p>:!state?<><p>Confirm the participating teams before generating fixtures. Each team plays every other team once.</p><label>Team names (one per line)<textarea rows={8} value={teamText} onChange={e=>setTeamText(e.target.value)}/></label><button className="outline" onClick={()=>setTeamText(suggested.join('\n'))}>Use registered team names</button><label>Courts<select value={courts} onChange={e=>setCourts(Number(e.target.value))}>{[1,2,3,4].map(n=><option key={n}>{n}</option>)}</select></label><p>{teams.length} teams · {teams.length*(teams.length-1)/2} games · {Math.max(0,teams.length-1)} games per team</p><button disabled={!validTeams||busy||!!error} onClick={()=>save({teams,courts,group:roundRobin(teams,courts),semis:[],final:null})}>Generate fixtures</button></>:<>
 <h3>Standings</h3><p className="muted">Rank by wins, then point difference, then points scored. Exact ties require admin confirmation. Top 4 qualify after all group games.</p>
 <div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:'right'}}><thead><tr>{['Rank','Team','P','W','L','PF','PA','Diff'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{standings.map((r,i)=><tr key={r.name} style={{fontWeight:i<4?700:400}}><td>{standings.findIndex(s=>tied(s,r))+1}</td><td style={{textAlign:'left'}}>{r.name}</td><td>{r.played}</td><td>{r.wins}</td><td>{r.losses}</td><td>{r.pf}</td><td>{r.pa}</td><td>{r.diff>0?'+':''}{r.diff}</td></tr>)}</tbody></table></div>
 <TeamCodeLegend codes={codes}/>
 <details open={!state.semis.length}><summary><strong>Group games · {state.group.filter(completeScore).length}/{state.group.length} scored</strong></summary>
 {state.group.map(m=><TournamentScoreRow key={m.id} match={m} codes={codes} disabled={busy||!!state.semis.length} onSave={(a,b)=>saveMatch(m,a,b)}/>)}</details>
 {!state.semis.length&&<><h3>Semifinal qualification</h3>{finished?<>{hasTie&&<p className="notice">Exact ranking tie: confirm the seeds using your tournament tie-break decision. Only tied teams can exchange positions.</p>}{seedNames.map((n,i)=><label key={i}>Seed {i+1}<select value={n} onChange={e=>setSeeds(seedNames.map((x,j)=>j===i?e.target.value:x))}>{standings.filter(r=>tied(r,standings[i])).map(r=><option key={r.name}>{r.name}</option>)}</select></label>)}<button disabled={busy||!seedValid} onClick={()=>{if(window.confirm('Confirm the four seeds and lock group scores?'))void save({...state,semis:[newMatch('s1',0,1,seedNames[0],seedNames[3]),newMatch('s2',0,Math.min(2,state.courts),seedNames[1],seedNames[2])]})}}>Confirm semifinal bracket</button></>:<p>Record all group scores to qualify teams.</p>}</>}
 {state.semis.length>0&&<><h3>Semifinals</h3>{state.semis.map(m=><TournamentScoreRow key={m.id} match={m} codes={codes} disabled={busy||!!(state.final&&completeScore(state.final))} onSave={(a,b)=>saveMatch(m,a,b)}/>)}{state.semis.every(m=>!completeScore(m))&&<button className="outline" disabled={busy} onClick={()=>{if(window.confirm('Remove the unplayed semifinal bracket and unlock group scores?'))void save({...state,semis:[],final:null})}}>Unlock group scores</button>}</>}
 {state.final&&<><h3>Final</h3><TournamentScoreRow match={state.final} codes={codes} disabled={busy} onSave={(a,b)=>saveMatch(state.final!,a,b)}/>{completeScore(state.final)&&<h3 className="success">🏆 Champion: {winner(state.final)}</h3>}</>}
 {!state.group.some(completeScore)&&!state.semis.length&&<button className="outline" disabled={busy} onClick={()=>{if(window.confirm('Rebuild unplayed fixtures from the current confirmed list?')){setTeamText(state.teams.join('\n'));setCourts(state.courts);setState(null)}}}>Edit teams / courts</button>}
 </>}
 </section>
}

export function PublicTournamentScores({eventId,title='Tournament standings'}:{eventId:number;title?:string}){
 const[state,setState]=useState<ScoreState|null>(null),[updated,setUpdated]=useState(''),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{let active=true;let pending=false;
  async function refresh(){if(pending)return;pending=true;try{
   const{data,error}=await supabase.from('tournament_scorecards').select('state,updated_at').eq('event_id',eventId).maybeSingle();if(!active)return;
   if(error){setError('Unable to refresh tournament scores. Retrying…');return}
   setState(data?.state||null);setUpdated(data?.updated_at||'');setError('');
  }catch{if(active)setError('Unable to refresh tournament scores. Retrying…')}finally{pending=false;if(active)setLoading(false)}}
  setState(null);setUpdated('');setLoading(true);void refresh();const timer=window.setInterval(()=>void refresh(),15000);
  return()=>{active=false;window.clearInterval(timer)}
 },[eventId]);
 const standings=state?tournamentStandings(state.teams,state.group):[];
 const codes=tournamentTeamCodes(state?.teams||[]);
 const finished=state?.group.filter(completeScore).length||0;
 const qualification=state?.semis.flatMap(m=>[m.a,m.b])||[];
 const matchResult=(m:ScoreMatch)=><div className="session" key={m.id} style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) auto minmax(0,1fr)',gap:10,alignItems:'center',margin:'6px 0'}}><div style={{overflowWrap:'anywhere',fontWeight:winner(m)===m.a?700:400}}><TeamCode name={m.a} codes={codes}/></div><strong style={{whiteSpace:'nowrap'}}>{completeScore(m)?m.sa+' – '+m.sb:'vs'}</strong><div style={{textAlign:'right',overflowWrap:'anywhere',fontWeight:winner(m)===m.b?700:400}}><TeamCode name={m.b} codes={codes}/></div><small className="muted" style={{gridColumn:'1 / -1'}}>{m.id.startsWith('g')?'Round '+m.round+' · Court '+m.court:m.id==='f'?'Final':'Semifinal '+m.id.slice(1)} · {completeScore(m)?'Completed':'Awaiting score'}</small></div>;
 return <section className="card" id={'tournament-standings-'+eventId} aria-label={title}><h2>🏐 {title}</h2>
 {loading&&<p role="status">Loading tournament standings…</p>}
 {error&&<p className="muted" role="status">{error}</p>}
 {!loading&&!state&&!error&&<p>Fixtures and standings will appear here as soon as Admin confirms the teams.</p>}
 {state&&<><p><strong>{finished}/{state.group.length}</strong> group matches completed · {state.teams.length} teams</p>
 {updated&&<p className="muted">Last saved: {new Date(updated).toLocaleTimeString('en-CA',{timeZone:'America/Toronto',hour:'numeric',minute:'2-digit'})} Toronto time · Refreshes every 15 seconds</p>}
 <div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:'right',fontSize:'0.88rem'}}><thead><tr>{['Rank','Team','P','W','L','PF','PA','Diff'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{standings.map(r=>{const rank=standings.findIndex(s=>s.wins===r.wins&&s.diff===r.diff&&s.pf===r.pf)+1;return <tr key={r.name}><td>{rank}</td><td style={{textAlign:'left',fontWeight:qualification.includes(r.name)?700:400}}>{r.name}{qualification.includes(r.name)&&<small className="success"> ✓</small>}</td><td>{r.played}</td><td>{r.wins}</td><td>{r.losses}</td><td>{r.pf}</td><td>{r.pa}</td><td>{r.diff>0?'+':''}{r.diff}</td></tr>})}</tbody></table></div>
 <p className="muted">Ranked by wins, point difference, then points scored. Exact ties require Admin confirmation. {qualification.length?'✓ Qualified for semifinals.':'Top four qualify after group games.'}</p>
 <TeamCodeLegend codes={codes}/>
 <details><summary><strong>Match results &amp; fixtures ({finished}/{state.group.length})</strong></summary>{state.group.map(matchResult)}</details>
 <h3>Semifinals</h3>{state.semis.length?state.semis.map(matchResult):<p className="muted">1st vs 4th · 2nd vs 3rd after group stage.</p>}
 <h3>Final</h3>{state.final?matchResult(state.final):<p className="muted">Semifinal winners qualify.</p>}
 {state.final&&completeScore(state.final)&&<h3 className="success">🏆 Champion: {winner(state.final)}</h3>}
 </>}
 </section>
}
