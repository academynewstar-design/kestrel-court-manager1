type Session={session_date:string;start_time:string;end_time:string;locations?:{name?:string}};

// Show every time on the next date, without repeating individual courts.
export function locationSessionSummary(sessions:Session[]):Record<string,string>{
 const grouped=new Map<string,Session[]>();
 for(const s of sessions){const name=s.locations?.name;if(name)grouped.set(name,[...(grouped.get(name)||[]),s])}
 const fmt=(time:string)=>new Date('2000-01-01T'+time).toLocaleTimeString('en-CA',{hour:'numeric',minute:'2-digit'});
 return Object.fromEntries([...grouped].map(([name,rows])=>{
  const date=rows.map(s=>s.session_date).sort()[0];
  const times=[...new Map(rows.filter(s=>s.session_date===date).sort((a,b)=>a.start_time.localeCompare(b.start_time)).map(s=>[s.start_time+'|'+s.end_time,fmt(s.start_time)+'–'+fmt(s.end_time)])).values()];
  return [name,new Date(date+'T12:00:00').toLocaleDateString('en-CA',{weekday:'long',month:'short',day:'numeric'})+' · '+times.join(' / ')];
 }));
}
