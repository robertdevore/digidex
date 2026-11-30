// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {NetworkCanvas} from './NetworkCanvas';
import type {RecordData,Edge} from './contracts';
const flow=vi.hoisted(()=>({props:{} as Record<string,any>}));
vi.mock('@xyflow/react',()=>({ReactFlow:(props:Record<string,any>)=>{flow.props=props;return null;},MarkerType:{ArrowClosed:'arrow'},Background:()=>null,MiniMap:()=>null,BaseEdge:()=>null,Handle:()=>null,Position:{Left:0,Right:1},useInternalNode:vi.fn()}));
let container:HTMLDivElement,root:Root;
beforeEach(()=>{Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});container=document.createElement('div');document.body.append(container);root=createRoot(container);});
afterEach(()=>{act(()=>root.unmount());container.remove();vi.unstubAllGlobals();});
const record={id:'a',name:'Record A',kind:'person',classification:'hypothesis',confidence:0} as RecordData;
function render(edges:Edge[]=[],onEdge:(e:Edge|null)=>void=()=>{},selectedEdgeId?:string|null){act(()=>root.render(<NetworkCanvas nodes={[record,{...record,id:"b",name:"Record B"}]} edges={edges} focus="a" view={{x:0,y:0,scale:1}} onView={()=>{}} onFocus={()=>{}} onOpen={()=>{}} onEdge={onEdge} preserveViewport={false} selectedEdgeId={selectedEdgeId}/>));}
it('shows a recoverable alert when worker creation fails',()=>{
 vi.stubGlobal('Worker',class {constructor(){throw new Error('blocked');}});render();
 expect(container.querySelector('[role=alert]')?.textContent).toContain('Could not arrange');expect(container.querySelector('[role=status]')).toBeNull();
});
it('clears the node inspector on keyboard deselection',()=>{
 vi.stubGlobal('Worker',class {onmessage=null;onerror=null;onmessageerror=null;postMessage(){} terminate(){}});render();
 act(()=>flow.props.onNodesChange([{type:'select',id:'a',selected:true}]));expect(container.querySelector('.node-inspector')).not.toBeNull();
 act(()=>flow.props.onNodesChange([{type:'select',id:'a',selected:false}]));expect(container.querySelector('.node-inspector')).toBeNull();
});

it('does not imply direction for an undirected relationship',()=>{
 let worker:any;
 vi.stubGlobal('Worker',class {onmessage:any=null;onerror=null;onmessageerror=null;constructor(){worker=this;}postMessage(){}terminate(){}});
 render([{id:'edge',source:'a',target:'b',direction:'undirected',relationship:'associated_with',verified:false} as Edge]);
 act(()=>worker.onmessage({data:[['a',{x:0,y:0}],['b',{x:300,y:0}]]}));
 expect(flow.props.edges[0].markerEnd).toBeUndefined();
 expect(flow.props.edges[0].ariaLabel).toContain('undirected');
});

it('preserves a new edge selection when the old deselection arrives later in the same batch',()=>{
 let worker:any;vi.stubGlobal('Worker',class {onmessage:any=null;onerror=null;onmessageerror=null;constructor(){worker=this;}postMessage(){}terminate(){}});
 const edges=['old','new'].map(id=>({id,source:'a',target:'b',direction:'directed',relationship:'supports'} as Edge)),inspect=vi.fn();render(edges,inspect);
 act(()=>worker.onmessage({data:[['a',{x:0,y:0}],['b',{x:300,y:0}]]}));
 act(()=>flow.props.onEdgesChange([{type:'select',id:'old',selected:true}]));
 act(()=>flow.props.onEdgesChange([{type:'select',id:'new',selected:true},{type:'select',id:'old',selected:false}]));
 expect(inspect).toHaveBeenLastCalledWith(edges[1]);expect(flow.props.edges.find((e:any)=>e.id==='new').selected).toBe(true);
 act(()=>flow.props.onEdgesChange([{type:'select',id:'new',selected:false}]));expect(inspect).toHaveBeenLastCalledWith(null);
});

it('clears edge highlighting when its owning detail panel is closed',()=>{
 let worker:any;vi.stubGlobal('Worker',class {onmessage:any=null;onerror=null;onmessageerror=null;constructor(){worker=this;}postMessage(){}terminate(){}});
 const edges=[{id:'edge',source:'a',target:'b',direction:'directed',relationship:'supports'} as Edge];
 render(edges,()=>{},'edge');act(()=>worker.onmessage({data:[['a',{x:0,y:0}],['b',{x:300,y:0}]]}));
 expect(flow.props.edges[0].selected).toBe(true);
 render(edges,()=>{},null);act(()=>worker.onmessage({data:[['a',{x:0,y:0}],['b',{x:300,y:0}]]}));
 expect(flow.props.edges[0].selected).toBe(false);
});

it('reports readiness only after layout and asynchronous centering finish',async()=>{
 let worker:any,resolve!:(v:boolean)=>void;
 vi.stubGlobal('Worker',class {onmessage:any=null;onerror=null;onmessageerror=null;constructor(){worker=this;}postMessage(){}terminate(){}});
 const ready=vi.fn(),center=vi.fn(()=>new Promise<boolean>(r=>resolve=r));
 const nodes=[record],edges:Edge[]=[];
 await act(async()=>root.render(<NetworkCanvas nodes={nodes} edges={edges} focus="a" view={{x:0,y:0,scale:1}} onView={()=>{}} onFocus={()=>{}} onOpen={()=>{}} onEdge={()=>{}} preserveViewport={false} onReady={ready}/>));
 await act(async()=>flow.props.onInit({setCenter:center}));expect(ready).not.toHaveBeenCalledWith(true);
 await act(async()=>worker.onmessage({data:[['a',{x:20,y:30}]]}));expect(center).toHaveBeenCalledWith(120,64,{zoom:.85});expect(ready).not.toHaveBeenCalledWith(true);
 await act(async()=>resolve(true));expect(ready).toHaveBeenLastCalledWith(true);
});
it('keeps saving unavailable and reports a rejected viewport operation',async()=>{
 let worker:any;
 vi.stubGlobal('Worker',class {onmessage:any=null;onerror=null;onmessageerror=null;constructor(){worker=this;}postMessage(){}terminate(){}});
 const ready=vi.fn();
 await act(async()=>root.render(<NetworkCanvas nodes={[record]} edges={[]} focus="a" view={{x:0,y:0,scale:1}} onView={()=>{}} onFocus={()=>{}} onOpen={()=>{}} onEdge={()=>{}} preserveViewport={false} onReady={ready}/>));
 await act(async()=>flow.props.onInit({setCenter:()=>Promise.reject(new Error('unavailable'))}));
 await act(async()=>worker.onmessage({data:[['a',{x:20,y:30}]]}));
 expect(ready).not.toHaveBeenCalledWith(true);expect(container.querySelector('[role=alert]')?.textContent).toContain('Could not position');
});
it('does not signal ready when an obsolete viewport operation completes after unmount',async()=>{
 let worker:any,resolve!:(v:boolean)=>void;
 vi.stubGlobal('Worker',class {onmessage:any=null;onerror=null;onmessageerror=null;constructor(){worker=this;}postMessage(){}terminate(){}});
 const ready=vi.fn();
 await act(async()=>root.render(<NetworkCanvas nodes={[record]} edges={[]} focus="a" view={{x:0,y:0,scale:1}} onView={()=>{}} onFocus={()=>{}} onOpen={()=>{}} onEdge={()=>{}} preserveViewport={false} onReady={ready}/>));
 await act(async()=>flow.props.onInit({setCenter:()=>new Promise<boolean>(r=>resolve=r)}));
 await act(async()=>worker.onmessage({data:[['a',{x:0,y:0}]]}));
 await act(async()=>root.render(null));await act(async()=>resolve(true));expect(ready).not.toHaveBeenCalledWith(true);
});
it('waits for layout but does not recenter a restored viewport',async()=>{
 let worker:any;
 vi.stubGlobal('Worker',class {onmessage:any=null;onerror=null;onmessageerror=null;constructor(){worker=this;}postMessage(){}terminate(){}});
 const ready=vi.fn(),center=vi.fn();
 await act(async()=>root.render(<NetworkCanvas nodes={[record]} edges={[]} focus="a" view={{x:123,y:456,scale:.7}} onView={()=>{}} onFocus={()=>{}} onOpen={()=>{}} onEdge={()=>{}} preserveViewport={true} onReady={ready}/>));
 await act(async()=>flow.props.onInit({setCenter:center}));expect(ready).not.toHaveBeenCalledWith(true);
 await act(async()=>worker.onmessage({data:[['a',{x:0,y:0}]]}));
 expect(ready).toHaveBeenLastCalledWith(true);expect(center).not.toHaveBeenCalled();
 expect(flow.props.viewport).toEqual({x:123,y:456,zoom:.7});
});
