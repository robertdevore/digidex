import {describe,it,expect,vi} from 'vitest';
import {connectionOffsets} from './network-edges';
import {layoutJob} from './layout-job';
describe('parallel connection routing',()=>{
 it('preserves deterministic opposite-direction offsets without mutating input',()=>{
  const edges=[{id:'z',source:'b',target:'a'},{id:'a',source:'a',target:'b'}];
  expect([...connectionOffsets(edges)]).toEqual([['a',-32.5],['z',-32.5]]);
  expect(edges[0].id).toBe('z');expect(connectionOffsets([...edges].reverse())).toEqual(connectionOffsets(edges));
 });
 it('keeps endpoint groups distinct even with delimiters',()=>{
  expect([...connectionOffsets([{id:'1',source:'a:b',target:'c'},{id:'2',source:'a',target:'b:c'}]).values()]).toEqual([0,0]);
 });
});
describe('layout worker lifetime',()=>{
 function fixture(){const worker={onmessage:null,onerror:null,onmessageerror:null,terminate:vi.fn(),postMessage:vi.fn()} as unknown as Worker;return worker;}
 it('does not commit queued results after cancellation',()=>{
  const worker=fixture(),done=vi.fn(),fail=vi.fn();const cancel=layoutJob(()=>worker,{},done,fail);
  const queued=worker.onmessage!;cancel();queued.call(worker,{data:[]} as MessageEvent);
  expect(done).not.toHaveBeenCalled();expect(fail).not.toHaveBeenCalled();expect(worker.terminate).toHaveBeenCalled();
 });
 it('reports construction and posting failures instead of leaving loading stuck',()=>{
  const fail=vi.fn();layoutJob(()=>{throw new Error('CSP');},{},vi.fn(),fail);expect(fail).toHaveBeenCalledOnce();
  const worker=fixture();vi.mocked(worker.postMessage).mockImplementation(()=>{throw new Error('clone');});
  layoutJob(()=>worker,{},vi.fn(),fail);expect(fail).toHaveBeenCalledTimes(2);expect(worker.terminate).toHaveBeenCalledOnce();
 });
 it('releases worker on success and message decoding failure',()=>{
  const worker=fixture(),done=vi.fn(),fail=vi.fn();layoutJob(()=>worker,{},done,fail);
  worker.onmessage!.call(worker,{data:['position']} as MessageEvent);expect(done).toHaveBeenCalledWith(['position']);expect(worker.terminate).toHaveBeenCalledOnce();
  const broken=fixture();layoutJob(()=>broken,{},done,fail);broken.onmessageerror!.call(broken,{} as MessageEvent);
  expect(fail).toHaveBeenCalledOnce();expect(broken.terminate).toHaveBeenCalledOnce();
 });
});
