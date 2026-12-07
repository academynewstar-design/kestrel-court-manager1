import {expect,it} from 'vitest';
import {locationSessionSummary} from './locationSessionSummary';
it('shows both DSJ sessions once each despite multiple courts and later dates',()=>{
 const session=(start_time:string,end_time:string,session_date='2026-12-07')=>({session_date,start_time,end_time,locations:{name:'David Saint-Jacques'}});
 const result=locationSessionSummary([session('19:45:00','21:30:00'),session('18:00:00','19:45:00'),session('18:00:00','19:45:00'),session('17:00:00','18:00:00','2026-12-10')])['David Saint-Jacques'];
 expect(result).toContain('6:00');expect(result).toContain('7:45');expect(result.split(' / ')).toHaveLength(2);expect(result).not.toContain('5:00');
});
