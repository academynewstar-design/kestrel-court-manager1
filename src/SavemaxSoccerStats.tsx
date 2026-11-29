import {groupSoccerMatches,mergeSoccerRows} from './soccerMatchSessions';
import {useEffect,useState} from 'react';
import {supabase} from './lib/supabase';
type Session={id:number;session_date:string;start_time:string};
type Result={session_id:number;blue_score:number;red_score:number};
type Goal={source_session_id?:number;session_id:number;player_id:string;team:'Blue'|'Red';goals:number};
type Player={id:string;full_name:string};
type Video={source_session_id?:number;camera?:number;session_id:number;youtube_url:string;youtube_video_id:string};
function youtubeId(value:string){try{const u=new URL(value.trim());const host=u.hostname.toLowerCase().replace(/^www\./,'').replace(/^m\./,'');let id='';if(host==='youtu.be')id=u.pathname.split('/')[1]||'';else if(host==='youtube.com'||host==='youtube-nocookie.com'){id=u.searchParams.get('v')||'';if(!id)id=u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1]||'';}return /^[A-Za-z0-9_-]{11}$/.test(id)?id:null}catch{return null}}
export default function SavemaxSoccerStats(){
 const [sessions,setSessions]=useState<Session[]>([]);
 const [results,setResults]=useState<Result[]>([]);
 const [goals,setGoals]=useState<Goal[]>([]);
 const [players,setPlayers]=useState<Player[]>([]);
 const [matchPlayers,setMatchPlayers]=useState<Player[]>([]);
 const [videos,setVideos]=useState<Video[]>([]),[videoUrl,setVideoUrl]=useState('');
 const [selected,setSelected]=useState('');
 const [sessionAliases,setSessionAliases]=useState<Map<number,number>>(new Map());
 const [camera,setCamera]=useState(1);
 const videoTable=camera===1?'savemax_match_videos':'savemax_match_videos_camera2';
 const [blue,setBlue]=useState(0),[red,setRed]=useState(0);
 const [player,setPlayer]=useState(''),[team,setTeam]=useState<'Blue'|'Red'>('Blue'),[count,setCount]=useState(1);
 const [editable,setEditable]=useState(false),[busy,setBusy]=useState(false),[msg,setMsg]=useState('');
 const [tab,setTab]=useState<'results'|'standings'|'strikers'>('results');
 async function load(){
  const [s,r,g,p,v,u,v2]=await Promise.all([
   supabase.from('sessions').select('id,session_date,start_time').eq('sport_id',4).eq('location_id',18).order('session_date',{ascending:false}).limit(120),
   supabase.from('savemax_match_results').select('session_id,blue_score,red_score'),
   supabase.from('savemax_match_goals').select('session_id,player_id,team,goals'),
   supabase.from('profiles').select('id,full_name').order('full_name').limit(1000),
   supabase.from('savemax_match_videos').select('session_id,youtube_url,youtube_video_id'),
   supabase.auth.getUser(),
   supabase.from('savemax_match_videos_camera2').select('session_id,youtube_url,youtube_video_id')
  ]);
  if(s.error||r.error||g.error||p.error||v.error||v2.error){setMsg(s.error?.message||r.error?.message||g.error?.message||p.error?.message||v.error?.message||v2.error?.message||'Unable to load scores');return}
  const recordings=[...(v.data||[]).map(x=>({...x,camera:1})),...(v2.data||[]).map(x=>({...x,camera:2}))];
  const {matches,aliases}=groupSoccerMatches((s.data||[]) as Session[],r.data||[],recordings);
  setSessionAliases(aliases);setSessions(matches);setResults(mergeSoccerRows((r.data||[]) as Result[],aliases,()=>''));setGoals(mergeSoccerRows((g.data||[]) as Goal[],aliases,x=>x.player_id));setPlayers((p.data||[]) as Player[]);setVideos(mergeSoccerRows(recordings,aliases,x=>String(x.camera)));
  setSelected(prev=>prev?String(aliases.get(Number(prev))||prev):String(matches[0]?.id||''));
  const uid=u.data.user?.id;
  const profile=(p.data||[]).find(x=>x.id===uid);
  // The database enforces this permission again for every write.
  const {data:role}=await supabase.from('profiles').select('is_admin').eq('id',uid||'00000000-0000-0000-0000-000000000000').maybeSingle();
  setEditable(!!role?.is_admin||uid==='fb86161a-203b-4638-ab7d-265b7f75b954'||uid==='bd4e9abe-ef78-4917-92b1-f63060b37256');
  void profile;
 }
 useEffect(()=>{void load()},[]);
 useEffect(()=>{const r=results.find(x=>String(x.session_id)===selected);setBlue(r?.blue_score??0);setRed(r?.red_score??0)},[selected,results]);
 useEffect(()=>{let active=true;setMatchPlayers([]);setPlayer('');if(editable&&selected){void supabase.from('savemax_score_player_directory').select('id,full_name').in('session_id',[...sessionAliases].filter(([,id])=>id===Number(selected)).map(([id])=>id)).order('full_name').then(({data,error})=>{if(!active)return;if(error){setMsg(error.message);return}const roster=[...new Map(((data||[]) as Player[]).map(p=>[p.id,p])).values()];setMatchPlayers(roster);setPlayers(prev=>[...new Map([...prev,...roster].map(p=>[p.id,p])).values()]);});}return()=>{active=false}},[editable,selected,sessionAliases]);
 const sessionGoals=goals.filter(g=>String(g.session_id)===selected);
 const blueRecorded=sessionGoals.filter(g=>g.team==='Blue').reduce((n,g)=>n+g.goals,0);
 const redRecorded=sessionGoals.filter(g=>g.team==='Red').reduce((n,g)=>n+g.goals,0);
 const goalsReconciled=blueRecorded===blue&&redRecorded===red;
 const currentVideo=videos.find(v=>String(v.session_id)===selected&&v.camera===camera);
 const sums=goals.reduce((acc,g)=>{const entry=acc.get(g.player_id)||{goals:0,matches:0};entry.goals+=g.goals;entry.matches++;acc.set(g.player_id,entry);return acc},new Map<string,{goals:number;matches:number}>());
 const completed=results.filter(r=>Number.isFinite(r.blue_score)&&Number.isFinite(r.red_score));
 const blueWins=completed.filter(r=>r.blue_score>r.red_score).length;
 const redWins=completed.filter(r=>r.red_score>r.blue_score).length;
 const draws=completed.filter(r=>r.red_score===r.blue_score).length;
 const blueGoals=completed.reduce((n,r)=>n+r.blue_score,0);
 const redGoals=completed.reduce((n,r)=>n+r.red_score,0);
 const leaders=[...sums.entries()].map(([id,stats])=>({name:players.find(p=>p.id===id)?.full_name||'Player',...stats})).sort((a,b)=>b.goals-a.goals);
 async function saveVideo(){const id=youtubeId(videoUrl);if(!id){setMsg('Enter a valid YouTube video link.');return}if(!selected)return;setBusy(true);setMsg('');const {data:u}=await supabase.auth.getUser();const {error}=await supabase.from(videoTable).upsert({session_id:currentVideo?.source_session_id||Number(selected),youtube_url:'https://www.youtube.com/watch?v='+id,youtube_video_id:id,updated_by:u.user?.id,updated_at:new Date().toISOString()},{onConflict:'session_id'});setMsg(error?.message||'Match video saved');setBusy(false);if(!error){setVideoUrl('');await load()}}
 async function removeVideo(){if(!selected)return;setBusy(true);const {error}=await supabase.from(videoTable).delete().eq('session_id',currentVideo?.source_session_id||Number(selected));setMsg(error?.message||'Match video removed');setBusy(false);if(!error)await load()}
 async function saveScore(){
  if(!selected)return;
  if(!editable||busy)return;
  if(!Number.isInteger(blue)||!Number.isInteger(red)||blue<0||red<0||blue>99||red>99){setMsg('Enter whole-number scores from 0 to 99.');return}
  setBusy(true);setMsg('');
  const {data:u}=await supabase.auth.getUser();
  const {error}=await supabase.from('savemax_match_results').upsert({session_id:Number(selected),blue_score:blue,red_score:red,updated_by:u.user?.id},{onConflict:'session_id'});
  setMsg(error?.message||'Match score saved');setBusy(false);if(!error)await load();
 }
 async function saveGoals(){
  if(!editable||!selected||!matchPlayers.some(p=>p.id===player))return;setBusy(true);setMsg('');
  const {error}=await supabase.from('savemax_match_goals').upsert({session_id:sessionGoals.find(g=>g.player_id===player)?.source_session_id||Number(selected),player_id:player,team,goals:count},{onConflict:'session_id,player_id'});
  setMsg(error?.message||'Goals saved');setBusy(false);if(!error)await load();
 }
 async function removeGoals(g:Goal){
  setBusy(true);const {error}=await supabase.from('savemax_match_goals').delete().eq('session_id',g.source_session_id||g.session_id).eq('player_id',g.player_id);
  setMsg(error?.message||'Goals removed');setBusy(false);if(!error)await load();
 }
 return <section className="card"><h2>⚽ Savemax Soccer — Scores & Statistics</h2>
 <div className="tabs"><button className={tab==='results'?'active':''} onClick={()=>setTab('results')}>Match Results</button><button className={tab==='standings'?'active':''} onClick={()=>setTab('standings')}>🔴 Red vs Blue 🔵</button><button className={tab==='strikers'?'active':''} onClick={()=>setTab('strikers')}>🏆 Top Scorers</button></div>
 {msg&&<p role="status">{msg}</p>}
 {tab==='standings'?<><h3>Season Red vs Blue Standings</h3><p className="muted">Calculated from saved match scores only; matches without scores are excluded.</p><table><thead><tr><th>Team</th><th>Played</th><th>Wins</th><th>Draws</th><th>Losses</th><th>Goals For</th><th>Goals Against</th><th>Goal Difference</th></tr></thead><tbody><tr><td>🔴 Red</td><td>{completed.length}</td><td>{redWins}</td><td>{draws}</td><td>{blueWins}</td><td>{redGoals}</td><td>{blueGoals}</td><td>{redGoals-blueGoals}</td></tr><tr><td>🔵 Blue</td><td>{completed.length}</td><td>{blueWins}</td><td>{draws}</td><td>{redWins}</td><td>{blueGoals}</td><td>{redGoals}</td><td>{blueGoals-redGoals}</td></tr></tbody></table></>:tab==='strikers'?<><h3>Best Striker Leaderboard</h3><p className="muted">Goals recorded across Savemax sessions.</p><table><thead><tr><th>Rank</th><th>Player</th><th>Goals</th><th>Scoring sessions</th></tr></thead><tbody>{leaders.map((p,i)=><tr key={p.name+i}><td>{i+1}</td><td>{p.name}</td><td>{p.goals}</td><td>{p.matches}</td></tr>)}</tbody></table>{!leaders.length&&<p>No goals recorded yet.</p>}</>:<>
 <label>Session date<select value={selected} onChange={e=>setSelected(e.target.value)}>{sessions.map(s=><option key={s.id} value={s.id}>{s.session_date} · {s.start_time}</option>)}</select></label>
 <div style={{display:'flex',gap:12,flexWrap:'wrap'}}><strong>🔵 Blue: {results.find(r=>String(r.session_id)===selected)?.blue_score??'—'}</strong><strong>🔴 Red: {results.find(r=>String(r.session_id)===selected)?.red_score??'—'}</strong></div>
 <h3>Match Videos</h3><div className="tabs" aria-label="Soccer video cameras">{[1,2].map(n=><button key={n} className={camera===n?'active':'outline'} aria-pressed={camera===n} onClick={()=>{setCamera(n);setVideoUrl('')}}>Camera {n}</button>)}</div>{currentVideo?<div><p><a href={currentVideo.youtube_url} target="_blank" rel="noopener noreferrer">▶ Watch Camera {camera} on YouTube</a></p><iframe title={'Savemax soccer camera '+camera+' recording'} src={'https://www.youtube-nocookie.com/embed/'+currentVideo.youtube_video_id} style={{width:'100%',maxWidth:560,aspectRatio:'16 / 9',border:0}} allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin"/></div>:<p className="muted">No recording shared for Camera {camera} yet.</p>}{editable&&<div><label>Camera {camera} YouTube link<input type="url" value={videoUrl} placeholder="https://www.youtube.com/watch?v=..." onChange={e=>setVideoUrl(e.target.value)}/></label><button disabled={busy||!selected||!videoUrl.trim()} onClick={saveVideo}>{currentVideo?'Replace Match Video':'Share Match Video'}</button>{currentVideo&&<button className="outline" disabled={busy} onClick={removeVideo}>Remove Video</button>}</div>}<h3>Goalscorers</h3>{sessionGoals.map(g=><div key={g.player_id} style={{display:'flex',justifyContent:'space-between',gap:8,marginBottom:8}}><span>{players.find(p=>p.id===g.player_id)?.full_name||'Player'} · {g.team} · {g.goals} goal(s)</span>{editable&&<button className="outline" disabled={busy} onClick={()=>removeGoals(g)}>Remove</button>}</div>)}
 {!sessionGoals.length&&<p className="muted">No goals recorded for this session.</p>}
 {editable&&<><h3>Captain / Admin Score Entry</h3><p className="muted">Team Blue: Peter v · Team Red: Johnny Licta</p><div style={{display:'flex',gap:12,flexWrap:'wrap'}}><label>Blue score<input type="number" min="0" max="99" value={blue} onChange={e=>setBlue(Math.max(0,Math.min(99,Number(e.target.value)||0)))}/></label><label>Red score<input type="number" min="0" max="99" value={red} onChange={e=>setRed(Math.max(0,Math.min(99,Number(e.target.value)||0)))}/></label></div><p role="status" className={goalsReconciled?'success':'muted'}>{goalsReconciled?'✓ Team scores match recorded player goals.':'⚠ Goals mismatch: Blue '+blueRecorded+'/'+blue+' · Red '+redRecorded+'/'+red+'. You can save the final score now and update player goals later.'}</p><button disabled={busy||!selected} onClick={saveScore}>Confirm final match score</button>
 <h4>Record player goals</h4><label>Player<select value={player} onChange={e=>setPlayer(e.target.value)}><option value="">Select player</option>{matchPlayers.map(p=><option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label><label>Team<select value={team} onChange={e=>setTeam(e.target.value as 'Blue'|'Red')}><option>Blue</option><option>Red</option></select></label><label>Goals<input type="number" min="1" max="99" value={count} onChange={e=>setCount(Math.max(1,Math.min(99,Number(e.target.value)||1)))}/></label><button disabled={busy||!selected||!player} onClick={saveGoals}>Save player goals</button></>}
 {!editable&&<p className="muted">Only captains Peter v and Johnny Licta, and administrators, can enter or edit scores.</p>}
 </>}
 </section>
}