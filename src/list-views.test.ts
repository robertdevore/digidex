import {it,expect} from 'vitest';
import {readListViews,saveListView} from './list-views';
function storage(value:string){return {getItem:()=>value,setItem:(_key:string,next:string)=>{value=next;}};}
const view={workspace:'one',kind:'person',query:'',columns:['kind']};
it('rejects malformed catalogs without overwriting the original bytes',()=>{
 for(const raw of ['null','[]','{"broken":null}','{"broken":{"columns":42}}','not json']){
  const store=storage(raw);expect(()=>readListViews(store)).toThrow();
  expect(()=>saveListView(store,'New',view)).toThrow();expect(store.getItem()).toBe(raw);
 }
});
it('merges the latest catalog and preserves extension fields',()=>{
 const store=storage(JSON.stringify({'one:Saved':{...view,extension:true}}));
 const next=saveListView(store,' Saved ',{...view,query:'updated'});
 expect(next['one:Saved']).toEqual({...view,extension:true,query:'updated'});
 store.setItem('',JSON.stringify({...next,'one:Other':view}));
 expect(Object.keys(saveListView(store,'Third',view))).toHaveLength(3);
});
it('does not report a failed storage write as saved',()=>{
 const store={getItem:()=>'{}',setItem:()=>{throw new Error('quota');}};
 expect(()=>saveListView(store,'New',view)).toThrow('quota');
});
it('rejects colon-separated key collisions across workspaces',()=>{
 const store=storage(JSON.stringify({'one:two:Three':{...view,workspace:'one:two'}}));
 expect(()=>saveListView(store,'two:Three',view)).toThrow('another workspace');
 expect(readListViews(store)['one:two:Three'].workspace).toBe('one:two');
});

it('rejects keys that would render blank or misleading dropdown labels',()=>{
 for(const key of ['other:Name','one:','one:   ']){
  const raw=JSON.stringify({[key]:view}),store=storage(raw);
  expect(()=>saveListView(store,'New',view)).toThrow();expect(store.getItem()).toBe(raw);
 }
});
