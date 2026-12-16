// @vitest-environment jsdom
import React from 'react';
import {afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../src/lib/supabase',()=>({supabase:{rpc}}));
import PublicGameBrowser,{bookingIntentKey,readBookingIntent} from '../src/PublicGameBrowser';
const game={id:123,session_date:'2026-12-18',start_time:'19:00:00',end_time:'21:00:00',price:6,sport:'volleyball',city:'London',location:'La Pommeraie',court:'General'};
afterEach(()=>{cleanup();vi.clearAllMocks();sessionStorage.clear()});
describe('public browsing',()=>{
 it('lets visitors choose a real slot without auth, then requests Google at booking',async()=>{
  rpc.mockResolvedValue({data:[game],error:null});const onBook=vi.fn();const user=userEvent.setup();render(<PublicGameBrowser onBook={onBook}/>);
  await user.click(await screen.findByRole('button',{name:'volleyball'}));
  await user.click(screen.getByRole('button',{name:'London'}));
  await user.click(screen.getByRole('button',{name:/La Pommeraie/}));
  expect(screen.getByText(/7:00 PM–9:00 PM/)).toBeTruthy();expect(onBook).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button',{name:'Book with Google'}));expect(onBook).toHaveBeenCalledWith(game);expect(rpc).toHaveBeenCalledWith('browse_public_games');
 });
 it('reports schedule errors without asking the visitor to register',async()=>{
  rpc.mockResolvedValue({data:null,error:{message:'offline'}});render(<PublicGameBrowser onBook={vi.fn()}/>);expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.queryByRole('button',{name:'Book with Google'})).toBeNull();
 });
 it('restores the slot choice and safely ignores malformed storage',()=>{
  sessionStorage.setItem(bookingIntentKey,JSON.stringify(game));expect(readBookingIntent()).toEqual(game);sessionStorage.setItem(bookingIntentKey,'broken');expect(readBookingIntent()).toBeNull();
 });
});
