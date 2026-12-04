import {useState} from 'react';

export default function AttendanceVote({notAttending,onVote,entireGroup=false}:{notAttending:boolean;onVote:()=>Promise<void>;entireGroup?:boolean}){
 const[busy,setBusy]=useState(false);
 return <button className="attendance-vote" disabled={busy} onClick={async()=>{setBusy(true);try{await onVote()}finally{setBusy(false)}}}>
  {busy?'Saving…':notAttending?'Going Again':<><span className="vote-caption">☑ Vote</span><span>{entireGroup?'Not Attending — entire group':'Not Attending'}</span></>}
 </button>;
}
