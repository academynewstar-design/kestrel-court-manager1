import {it,expect} from 'vitest';
import {expandRosterGuests,expandTeamGuests} from './rosterGuests';
it('includes named guests exactly once in the roster and their host team',()=>{
 const rows=[{id:1,user_id:'host',profiles:{full_name:'Swapnil'},activity_registration_guests:[{id:24,guest_name:'Seelan',payment_status:'paid'}]}];
 const roster=expandRosterGuests(rows);expect(roster.map(r=>r.profiles.full_name)).toEqual(['Swapnil','Seelan']);expect(roster[1].payment_status).toBe('paid');
 const teams=expandTeamGuests([{user_id:'host',team_no:3,profiles:{full_name:'Swapnil'}}],rows);expect(teams).toHaveLength(2);expect(teams[1]).toMatchObject({team_no:3,profiles:{full_name:'Seelan'}});
});
