// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
vi.mock('../src/lib/supabase',()=>({supabase:{auth:{getUser:async()=>({data:{user:null}})},from:(table:string)=>{const data=table==='sessions'?[{id:10,session_date:'2026-11-28',start_time:'16:00'}]:table==='savemax_match_videos'?[{session_id:10,youtube_url:'https://youtu.be/aaaaaaaaaaa',youtube_video_id:'aaaaaaaaaaa'}]:table==='savemax_match_videos_camera2'?[{session_id:10,youtube_url:'https://youtu.be/bbbbbbbbbbb',youtube_video_id:'bbbbbbbbbbb'}]:[];const q:any={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,maybeSingle:async()=>({data:{is_admin:false},error:null}),then:(resolve:any)=>Promise.resolve({data,error:null}).then(resolve)};return q;}}}));
import SavemaxSoccerStats from '../src/SavemaxSoccerStats';
afterEach(cleanup);
it('switches between two independent camera recordings for the selected match',async()=>{
 render(<SavemaxSoccerStats/>);
 expect((await screen.findByRole('link',{name:'▶ Watch Camera 1 on YouTube'})).getAttribute('href')).toBe('https://youtu.be/aaaaaaaaaaa');
 fireEvent.click(screen.getByRole('button',{name:'Camera 2'}));
 expect(screen.getByRole('link',{name:'▶ Watch Camera 2 on YouTube'}).getAttribute('href')).toBe('https://youtu.be/bbbbbbbbbbb');
 expect(screen.getByTitle('Savemax soccer camera 2 recording').getAttribute('src')).toContain('bbbbbbbbbbb');
 fireEvent.click(screen.getByRole('button',{name:'Camera 1'}));
 expect(screen.getByRole('link',{name:'▶ Watch Camera 1 on YouTube'}).getAttribute('href')).toContain('aaaaaaaaaaa');
});
