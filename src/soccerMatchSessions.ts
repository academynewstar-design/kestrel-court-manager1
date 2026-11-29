type Session={id:number;session_date:string;start_time:string};
type Row={session_id:number};
export function groupSoccerMatches<T extends Session>(sessions:T[],results:Row[],videos:Row[]){
 const groups=new Map<string,T[]>();
 for(const s of sessions){const key=s.session_date+'|'+s.start_time;groups.set(key,[...(groups.get(key)||[]),s]);}
 const aliases=new Map<number,number>();
 const matches=[...groups.values()].map(rows=>{
  const ordered=[...rows].sort((a,b)=>Number(results.some(r=>r.session_id===b.id))-Number(results.some(r=>r.session_id===a.id))||Number(videos.some(r=>r.session_id===b.id))-Number(videos.some(r=>r.session_id===a.id))||a.id-b.id);
  const match=ordered[0];for(const s of rows)aliases.set(s.id,match.id);return match;
 });
 return {matches,aliases};
}
export function mergeSoccerRows<T extends Row>(rows:T[],aliases:Map<number,number>,key:(row:T)=>string){
 const merged=new Map<string,T&{source_session_id:number}>();
 for(const row of rows){const session_id=aliases.get(row.session_id)||row.session_id;const id=session_id+'|'+key(row);const existing=merged.get(id);if(!existing||row.session_id===session_id)merged.set(id,{...row,session_id,source_session_id:row.session_id});}
 return [...merged.values()];
}
