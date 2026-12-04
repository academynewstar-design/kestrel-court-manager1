// @vitest-environment jsdom
import React from 'react';
import {afterEach,it,expect,vi} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AttendanceVote from '../src/AttendanceVote';
afterEach(cleanup);
it('shows a visible Not Attending vote and calls attendance action',async()=>{
 const onVote=vi.fn().mockResolvedValue(undefined);
 render(<AttendanceVote notAttending={false} onVote={onVote}/>);
 await userEvent.click(screen.getByRole('button',{name:/Not Attending/}));
 expect(onVote).toHaveBeenCalledTimes(1);
});
it('offers Going Again for an absence',async()=>{
 const onVote=vi.fn().mockResolvedValue(undefined);
 render(<AttendanceVote notAttending onVote={onVote}/>);
 await userEvent.click(screen.getByRole('button',{name:'Going Again'}));
 expect(onVote).toHaveBeenCalledTimes(1);
});
it('makes group cancellation scope explicit',()=>{
 render(<AttendanceVote notAttending={false} entireGroup onVote={vi.fn()}/>);
 expect(screen.getByRole('button',{name:/Not Attending — entire group/})).toBeTruthy();
});
