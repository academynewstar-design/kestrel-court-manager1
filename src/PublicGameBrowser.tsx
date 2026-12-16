import {useEffect,useState} from 'react';
import {supabase} from './lib/supabase';
import GamePicker,{type GameSelection} from './GamePicker';
export type PublicGame={id:number;session_date:string;start_time:string;end_time:string;price:number;sport:string;city:string;location:string;court:string};
export const bookingIntentKey='kestrel-booking-intent';
export function readBookingIntent():PublicGame|null{
 try{const value=JSON.parse(sessionStorage.getItem(bookingIntentKey)||'null');return value&&Number.isSafeInteger(value.id)&&typeof value.sport==='string'&&typeof value.city==='string'&&typeof value.location==='string'?value:null}catch{return null}
}
const time=(value:string)=>{const[h,m]=value.split(':').map(Number);return `${h%12||12}:${String(m).padStart(2,'0')} ${h>=12?'PM':'AM'}`};
export default function PublicGameBrowser({onBook,busy=false}:{onBook:(game:PublicGame)=>void;busy?:boolean}){
 const[games,setGames]=useState<PublicGame[]>([]);const[loading,setLoading]=useState(true);const[error,setError]=useState('');
 const[selection,setSelection]=useState<GameSelection>({sport:'',city:'',location:''});
 useEffect(()=>{let active=true;async function load(){try{const{data,error}=await supabase.rpc('browse_public_games');if(active){setGames(error?[]:data||[]);setError(error?'Unable to load games. Please try again shortly.':'');setLoading(false)}}catch{if(active){setError('Unable to load games. Please try again shortly.');setLoading(false)}}}void load();const timer=window.setInterval(load,60000);return()=>{active=false;window.clearInterval(timer)}},[]);
 const unique=(values:string[])=>[...new Set(values)].sort();
 const sports=unique(games.map(g=>g.sport));
 const cities=unique(games.filter(g=>g.sport===selection.sport).map(g=>g.city));
 const locations=unique(games.filter(g=>g.sport===selection.sport&&g.city===selection.city).map(g=>g.location));
 const matches=games.filter(g=>g.sport===selection.sport&&g.city===selection.city&&g.location===selection.location);
 return <div id="browse-games"><p>Browse freely. Sign in with Google when you choose a slot to book. Your first sign-in saves your name and email for your player record and important club updates.</p>{loading?<p role="status">Loading games…</p>:error?<p role="alert">{error}</p>:<GamePicker selection={selection} sports={sports} cities={cities} locations={locations} onChange={setSelection}>{matches.map(game=><article className="session" key={game.id}><div><strong>{new Date(game.session_date+'T12:00:00').toLocaleDateString('en-CA',{weekday:'long',month:'short',day:'numeric'})}</strong><div>{time(game.start_time)}–{time(game.end_time)} · Toronto time{game.court&&game.court!=='General'?' · '+game.court:''}</div><div>${Number(game.price||0).toFixed(2)} · Availability confirmed when booking</div></div><button disabled={busy} onClick={()=>onBook(game)}>Book with Google</button></article>)}</GamePicker>}</div>;
}
