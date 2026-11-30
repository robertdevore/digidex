import { useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, MarkerType, Background, MiniMap, BaseEdge, Handle, Position, useInternalNode, type EdgeProps, type NodeProps, type ReactFlowInstance } from '@xyflow/react';
import { IconFocus2, IconZoomIn, IconZoomOut, IconArrowUpRight } from '@tabler/icons-react';
import { connectionOffsets, connectionGeometry } from './network-edges';
import { layoutJob } from './layout-job';
import { isPathEdge } from './graph-layout';
import type { RecordData, Edge } from './contracts';
import '@xyflow/react/dist/style.css';

type View={x:number;y:number;scale:number};
function Card({data}:NodeProps) {return <><Handle type="target" position={Position.Left}/><strong>{String(data.name)}</strong><small>{String(data.kind)}</small><Handle type="source" position={Position.Right}/></>;}
function Connection(props:EdgeProps) {
 const source=useInternalNode(props.source),target=useInternalNode(props.target);
 if(!source||!target)return null;
 const a={x:source.internals.positionAbsolute.x+100,y:source.internals.positionAbsolute.y+34};
 const b={x:target.internals.positionAbsolute.x+100,y:target.internals.positionAbsolute.y+34};
 const {path,label}=connectionGeometry(a,b,Number(props.data?.offset??0),props.source===props.target);
 return <BaseEdge id={props.id} path={path} style={props.style} markerEnd={props.markerEnd} interactionWidth={20} label={props.selected?props.label:undefined} labelX={label.x} labelY={label.y}/>;
}
const nodeTypes={record:Card};const edgeTypes={connection:Connection};
export function NetworkCanvas({nodes,edges,focus,path,view,onView,onFocus,onOpen,onEdge,preserveViewport,directed=false,selectedEdgeId,onReady}:{nodes:RecordData[];edges:Edge[];focus:string;path?:string[]|null;view:View;onView:(v:View)=>void;onFocus:(id:string)=>void;onOpen:(n:RecordData)=>void;onEdge:(e:Edge|null)=>void;preserveViewport:boolean;directed?:boolean;selectedEdgeId?:string|null;onReady?:(ready:boolean)=>void}) {
 const [instance,setInstance]=useState<ReactFlowInstance|null>(null);
 const [selected,setSelected]=useState<string|null>(null);
 const [localSelectedEdge,setSelectedEdge]=useState<string|null>(null);
 const selectedEdge=selectedEdgeId===undefined?localSelectedEdge:selectedEdgeId;
 const centered=useRef<string|null>(null);
 const [positions,setPositions]=useState<Map<string,{x:number;y:number}>>(new Map());
 const [layout,setLayout]=useState<Map<string,{x:number;y:number}>>(new Map());
 const [layoutFocus,setLayoutFocus]=useState<string|null>(null);
 const [layingOut,setLayingOut]=useState(false);
 const [layoutError,setLayoutError]=useState("");
 useEffect(()=>{
   setLayingOut(true);setLayoutError("");setLayout(new Map());setPositions(new Map());setLayoutFocus(null);
   if(!nodes.length){setLayingOut(false);return;}
   return layoutJob<[string,{x:number;y:number}][]>(
     ()=>new Worker(new URL('./network-layout.worker.ts',import.meta.url),{type:'module'}),
     {ids:nodes.map(n=>n.id),edges:edges.map(e=>({id:e.id,source:e.source,target:e.target})),focus},
     data=>{const next=new Map(data);setLayout(next);setLayoutFocus(focus);setPositions(next);setLayingOut(false);},
     ()=>{setLayoutError("Could not arrange this network. Change focus or reopen Network to retry.");setLayingOut(false);},
   );
 },[nodes,edges,focus]);
 useEffect(()=>{
  onReady?.(false);
  if(!instance||layoutFocus!==focus||!layout.size)return;
  let cancelled=false;
  if(preserveViewport||centered.current===focus){centered.current=focus;onReady?.(true);return;}
  const p=layout.get(focus)??layout.values().next().value;
  if(p)void Promise.resolve().then(()=>{
   if(cancelled)return false;
   return instance.setCenter(p.x+100,p.y+34,{zoom:.85});
  }).then(applied=>{
   if(cancelled)return;
   if(applied===false)throw new Error('Viewport not initialized');
   centered.current=focus;onReady?.(true);
  }).catch(()=>{if(!cancelled)setLayoutError("Could not position this network. Change focus or reopen Network to retry.");});
  return ()=>{cancelled=true;};
 },[instance,focus,layout,layoutFocus,preserveViewport,onReady]);
 const active=nodes.find(n=>n.id===selected);
 const flowNodes=nodes.filter(n=>layout.has(n.id)).map(n=>({id:n.id,ariaLabel:n.name,type:'record',position:positions.get(n.id)??layout.get(n.id)!,data:{name:n.name,kind:n.kind},className:n.id===focus?'network-focus':'',selected:n.id===selected,width:200,height:68}));
 const visible=new Set(flowNodes.map(n=>n.id));
 const readyEdges=edges.filter(e=>visible.has(e.source)&&visible.has(e.target));
 const offsets=useMemo(()=>connectionOffsets(edges),[edges]);
 const flowEdges=readyEdges.map(e=>{return {id:e.id,source:e.source,target:e.target,type:'connection',selected:e.id===selectedEdge,markerEnd:e.direction==='undirected'?undefined:{type:MarkerType.ArrowClosed,color:'var(--muted)',width:14,height:14},label:e.relationship,data:{offset:offsets.get(e.id)??0},style:{stroke:isPathEdge(path,e.source,e.target,directed&&e.direction==='directed')?'#ad803e':'var(--muted)',strokeWidth:isPathEdge(path,e.source,e.target,directed&&e.direction==='directed')?3:1.5,strokeDasharray:e.verified?undefined:'5 5'},ariaLabel:`${e.relationship}, ${e.direction}, ${e.verified?'verified':'unverified'}`};});
 return <div className="network-canvas">
  {layingOut&&<div className="layout-status" role="status">Arranging network…</div>}{layoutError&&<div className="layout-status" role="alert">{layoutError}</div>}
  <ReactFlow nodes={flowNodes} edges={flowEdges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onInit={setInstance} minZoom={.1} maxZoom={2.5} viewport={{x:view.x,y:view.y,zoom:view.scale}} onViewportChange={v=>onView({x:v.x,y:v.y,scale:v.zoom})}
   nodesConnectable={false} deleteKeyCode={null}
   ariaLabelConfig={{'node.a11yDescription.default':'Press enter or space to inspect a record; arrow keys move its card. Records cannot be deleted from the canvas.','edge.a11yDescription.default':'Press enter or space to inspect this connection. Connections cannot be deleted from the canvas.'}}
   onEdgesChange={changes=>{const next=changes.reduce((current,change)=>change.type==='select'?(change.selected?change.id:current===change.id?null:current):current,selectedEdge);setSelectedEdge(next);if(next!==selectedEdge)onEdge(edges.find(e=>e.id===next)??null);}} onNodesChange={changes=>{
    const moved=changes.filter(c=>c.type==='position');
    if(moved.length)setPositions(previous=>{const next=new Map(previous);for(const c of moved)if(c.position)next.set(c.id,c.position);return next;});
    for(const change of changes)if(change.type==='select')setSelected(current=>change.selected?change.id:current===change.id?null:current);
   }} onNodeDrag={(_,n)=>setPositions(p=>new Map(p).set(n.id,n.position))} onNodeClick={(_,n)=>setSelected(n.id)} onNodeDoubleClick={(_,n)=>onFocus(n.id)} onEdgeClick={(_,e)=>{setSelectedEdge(e.id);const match=edges.find(v=>v.id===e.id);if(match)onEdge(match);}} onPaneClick={()=>{setSelected(null);setSelectedEdge(null);onEdge(null);}} zoomOnDoubleClick={false} onlyRenderVisibleElements>
   <Background gap={24} size={1} color="var(--line)"/><MiniMap pannable zoomable nodeColor="var(--line)" maskColor="transparent"/>
  </ReactFlow>
  <div className="graph-controls"><button title="Zoom in" aria-label="Zoom in" onClick={()=>void instance?.zoomIn()}><IconZoomIn size={18}/></button><button title="Zoom out" aria-label="Zoom out" onClick={()=>void instance?.zoomOut()}><IconZoomOut size={18}/></button><button onClick={()=>void instance?.fitView({padding:.15,maxZoom:1})}><IconFocus2 size={18}/> Fit all</button><button onClick={()=>{const p=positions.get(focus);if(p)void instance?.setCenter(p.x+100,p.y+34,{zoom:1});}}>Focus</button><span>{Math.round(view.scale*100)}%</span></div>
  {active&&<div className="node-inspector"><strong>{active.name}</strong><small>{active.kind} · {active.classification} · {active.confidence}% confidence</small><div className="actions"><button onClick={()=>onOpen(active)}><IconArrowUpRight size={16}/> Open dossier</button><button onClick={()=>onFocus(active.id)}>Explore from here</button></div></div>}
 </div>;
}
