import {it,expect} from 'vitest';
import {groupSoccerMatches,mergeSoccerRows} from '../src/soccerMatchSessions';
it('shows one match per date and time, preserving the session with saved scores',()=>{
 const sessions=[{id:358,session_date:'2026-11-28',start_time:'16:00'},{id:1884,session_date:'2026-11-28',start_time:'16:00'},{id:4268,session_date:'2026-11-28',start_time:'16:00'},{id:359,session_date:'2026-12-05',start_time:'16:00'}];
 const {matches,aliases}=groupSoccerMatches(sessions,[{session_id:1884}],[{session_id:1884}]);
 expect(matches.map(s=>s.id)).toEqual([1884,359]);
 const goals=mergeSoccerRows([{session_id:1884,player_id:'a',goals:2},{session_id:4268,player_id:'b',goals:1}],aliases,g=>g.player_id);
 expect(goals.map(g=>g.session_id)).toEqual([1884,1884]);
 expect(goals[1].source_session_id).toBe(4268);
});
it('keeps separate start times and both camera recordings',()=>{
 const {matches,aliases}=groupSoccerMatches([{id:1,session_date:'2026-12-05',start_time:'16:00'},{id:2,session_date:'2026-12-05',start_time:'18:00'}],[],[]);
 expect(matches).toHaveLength(2);
 expect(mergeSoccerRows([{session_id:1,camera:1},{session_id:1,camera:2}],aliases,v=>String(v.camera))).toHaveLength(2);
});
