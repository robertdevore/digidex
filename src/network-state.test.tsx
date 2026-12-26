// @vitest-environment jsdom
import {act,useEffect} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {Network} from './Network';
const mocks=vi.hoisted(()=>({command:vi.fn(),canvas:{} as Record<string,any>,autoReady:true}));
vi.mock('./Select',()=>({Select:(props:any)=><select {...props}/>}));
vi.mock('./bridge',()=>({command:mocks.command,download:vi.fn()}));
vi.mock('./NetworkCanvas',()=>({NetworkCanvas:(props:Record<string,any>)=>{mocks.canvas=props;useEffect(()=>{if(mocks.autoReady)props.onReady(props.nodes.length>0);});return null;}}));
let container:HTMLDivElement,root:Root;
beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});container=document.createElement('div');document.body.append(container);root=createRoot(container);vi.resetAllMocks();mocks.autoReady=true;});
afterEach(()=>{act(()=>root.unmount());container.remove();});
const graph={nodes:[{id:'a',name:'A',kind:'person',confidence:80,updated_at:'2026-11-12'}],edges:[]};
const saved={layout_version:2,name:'Support view',workspace:'default',start:'a',target:'',depth:1,verified:false,directed:false,type:'',confidence:0,relation:'supports',date:'',exclude:'',view:{x:0,y:0,scale:1}};
async function render(focus='a'){await act(async()=>root.render(<Network workspace="default" focus={focus} onOpen={()=>{}}/>));}
it('does not leave the previous graph visible after a failed focus request',async()=>{
 mocks.command.mockImplementation(async(action:string,args:any)=>action==='graph'?(args.id==='a'?graph:Promise.reject(new Error('not found'))):action==='settings_get'?[]:{enabled:false});
 await render();expect(mocks.canvas.nodes).toHaveLength(1);
 await render('missing');expect(mocks.canvas.nodes).toHaveLength(0);expect(container.textContent).toContain('not found');
});
it('restores the network lens label along with saved relationship filters',async()=>{
 mocks.command.mockImplementation(async(action:string)=>action==='graph'?graph:action==='settings_get'?[saved]:{enabled:false});
 await render();
 const labels=[...container.querySelectorAll('label')];const savedSelect=labels.find(l=>l.textContent?.startsWith('Saved views'))!.querySelector('select')!;
 await act(async()=>{savedSelect.value='Support view';savedSelect.dispatchEvent(new Event('change',{bubbles:true}));});
 expect(labels.find(l=>l.textContent?.startsWith('Network lens'))!.querySelector('select')!.value).toBe('supports');
 expect(mocks.command).toHaveBeenCalledWith('graph',expect.objectContaining({filter:expect.objectContaining({relationship:'supports'})}));
 expect(mocks.canvas.preserveViewport).toBe(true);
 await act(async()=>mocks.canvas.onFocus('b'));
 await act(async()=>mocks.canvas.onFocus('a'));
 expect(mocks.canvas.preserveViewport).toBe(false);
});

it('labels a pending request and disables export instead of suggesting that records are absent',async()=>{
 let resolve!:(value:unknown)=>void;mocks.command.mockImplementation(async(action:string)=>action==='graph'?new Promise(r=>{resolve=r;}):action==='settings_get'?[]:{enabled:false});
 await render();expect(container.querySelector('[role=status]')?.textContent).toBe('Loading network…');
 expect([...container.querySelectorAll('button')].find(b=>b.textContent==='Export')!.disabled).toBe(true);
 expect(container.textContent).not.toContain('Create records and relationships');
 await act(async()=>resolve(graph));expect(container.querySelector('[role=status]')).toBeNull();
 expect([...container.querySelectorAll('button')].find(b=>b.textContent==='Export')!.disabled).toBe(false);
});

function button(text:string){return [...container.querySelectorAll('button')].find(b=>b.textContent===text)!;}
async function nameView(name:string){const input=[...container.querySelectorAll('label')].find(l=>l.textContent?.startsWith('View name'))!.querySelector('input')!;await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,name);input.dispatchEvent(new Event('input',{bubbles:true}));});}
it('prevents saving before settings arrive and preserves extension fields with a compare-and-swap snapshot',async()=>{
 let resolve!:(value:unknown)=>void;const original=[{...saved,extension:{owner:'agent'}},{...saved,name:'Other',workspace:'other',extension:true}];
 mocks.command.mockImplementation(async(action:string)=>action==='graph'?graph:action==='settings_get'?new Promise(r=>resolve=r):action==='settings_set'?{}:{enabled:false});
 await render();await nameView('Support view');expect(button('Save view').disabled).toBe(true);
 await act(async()=>resolve(original));await act(async()=>button('Save view').click());
 const call=mocks.command.mock.calls.find(c=>c[0]==='settings_set')!;
 expect(call[1].expected_value).toEqual(original);
 expect(call[1].value.find((v:any)=>v.workspace==='other').extension).toBe(true);
 expect(call[1].value.find((v:any)=>v.workspace==='default').extension).toEqual({owner:'agent'});
});
it('keeps invalid saved settings protected and their error visible during graph reloads',async()=>{
 mocks.command.mockImplementation(async(action:string)=>action==='graph'?graph:action==='settings_get'?{broken:true}:{enabled:false});
 await render();await nameView('Recovery');await render('b');
 expect(button('Save view').disabled).toBe(true);expect(container.textContent).toContain('Could not load saved views');
 expect(mocks.command.mock.calls.some(c=>c[0]==='settings_set')).toBe(false);
});
it('retains the backend focus anchor even when a saved type/confidence filter excludes its fields',async()=>{
 mocks.command.mockImplementation(async(action:string)=>action==='graph'?graph:action==='settings_get'?[{...saved,type:'organization',confidence:100}]:{enabled:false});
 await render();const select=[...container.querySelectorAll('label')].find(l=>l.textContent?.startsWith('Saved views'))!.querySelector('select')!;
 await act(async()=>{select.value=saved.name;select.dispatchEvent(new Event('change',{bubbles:true}));});
 expect(mocks.canvas.nodes).toEqual(graph.nodes);
});
it('reloads an already selected saved view and clamps legacy zoom to supported bounds',async()=>{
 mocks.command.mockImplementation(async(action:string)=>action==='graph'?graph:action==='settings_get'?[{...saved,view:{x:5,y:6,scale:3}}]:{enabled:false});
 await render();const select=[...container.querySelectorAll('label')].find(l=>l.textContent?.startsWith('Saved views'))!.querySelector('select')!;
 const restore=async()=>act(async()=>{select.value=saved.name;select.dispatchEvent(new Event('change',{bubbles:true}));});
 await restore();const count=mocks.command.mock.calls.filter(c=>c[0]==='graph').length;await restore();
 expect(mocks.command.mock.calls.filter(c=>c[0]==='graph')).toHaveLength(count+1);
 expect(mocks.canvas.view).toEqual({x:5,y:6,scale:2.5});
});
it('ignores an older settings response after Reload views completes',async()=>{
 const pending:((v:unknown)=>void)[]=[];
 mocks.command.mockImplementation(async(action:string)=>action==='graph'?graph:action==='settings_get'?new Promise(r=>pending.push(r)):{enabled:false});
 await render();await act(async()=>button('Reload views').click());
 await act(async()=>pending[1]([saved]));await act(async()=>pending[0]([]));
 const select=[...container.querySelectorAll('label')].find(l=>l.textContent?.startsWith('Saved views'))!.querySelector('select')!;
 expect(select.textContent).toContain(saved.name);
});
it('validates a draft before persisting saved settings',async()=>{
 mocks.command.mockImplementation(async(action:string)=>action==='graph'?graph:action==='settings_get'?[]:{enabled:false});
 await render();await nameView('Invalid draft');
 const input=container.querySelector('input[type=number]')!;
 await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'101');input.dispatchEvent(new Event('input',{bubbles:true}));});
 await act(async()=>button('Save view').click());
 expect(container.textContent).toContain('View not saved');expect(mocks.command.mock.calls.some(c=>c[0]==='settings_set')).toBe(false);
});
it('restores a saved path query and can return explicitly to neighborhood exploration',async()=>{
 mocks.command.mockImplementation(async(action:string)=>action==='graph'?{...graph,path:null}:action==='settings_get'?[{...saved,target:'draft',path_target:'destination'}]:{enabled:false});
 await render();const select=[...container.querySelectorAll('label')].find(l=>l.textContent?.startsWith('Saved views'))!.querySelector('select')!;
 await act(async()=>{select.value=saved.name;select.dispatchEvent(new Event('change',{bubbles:true}));});
 expect(mocks.command).toHaveBeenCalledWith('graph',expect.objectContaining({target:'destination'}));
 expect(container.textContent).toContain('No path to destination found within the current filters and hop limit');
 await nameView('Path copy');await act(async()=>button('Save view').click());
 expect(mocks.command.mock.calls.find(c=>c[0]==='settings_set')![1].value.find((v:any)=>v.name==='Path copy').path_target).toBe('destination');
 await act(async()=>button('Show neighborhood').click());
 const calls=mocks.command.mock.calls.filter(c=>c[0]==='graph');expect(calls.at(-1)![1]).not.toHaveProperty('target');
 expect(container.textContent).not.toContain('No path to destination');
});

it('blocks saving until the canvas is ready and after layout failure',async()=>{
 mocks.autoReady=false;
 mocks.command.mockImplementation(async(action:string)=>action==='graph'?graph:action==='settings_get'?[]:{enabled:false});
 await render();await nameView('Ready view');expect(button('Save view').disabled).toBe(true);
 await act(async()=>button('Save view').click());expect(mocks.command.mock.calls.some(c=>c[0]==='settings_set')).toBe(false);
 await act(async()=>mocks.canvas.onReady(true));expect(button('Save view').disabled).toBe(false);
 await act(async()=>mocks.canvas.onReady(false));expect(button('Save view').disabled).toBe(true);
});
