import {cardBoundary} from "./network-layout";
type Link = {id:string;source:string;target:string};
/** Group/sort once per graph, never once per edge or viewport frame. */
export function connectionOffsets(edges:Link[]):Map<string,number> {
  const groups=new Map<string,Link[]>();
  for(const edge of edges) {
    const key=JSON.stringify([edge.source,edge.target].sort());
    let group=groups.get(key);
    if(!group){group=[];groups.set(key,group);}
    group.push(edge);
  }
  const offsets=new Map<string,number>();
  for(const group of groups.values()) {
    group.sort((a,b)=>a.id.localeCompare(b.id));
    group.forEach((edge,index)=>offsets.set(edge.id,edge.source===edge.target ? index*65 : (index-(group.length-1)/2)*65*(edge.source<edge.target?1:-1)));
  }
  return offsets;
}

type Point={x:number;y:number};
export function connectionGeometry(a:Point,b:Point,offset:number,self:boolean) {
 if(self){
  const reach=120+offset;
  const c1={x:a.x+100+reach,y:a.y-reach},c2={x:a.x-60,y:a.y-34-reach};
  const start={x:a.x+100,y:a.y},end={x:a.x,y:a.y-34};
  return {path:`M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`,
   label:{x:(start.x+3*c1.x+3*c2.x+end.x)/8,y:(start.y+3*c1.y+3*c2.y+end.y)/8}};
 }
 const distance=Math.hypot(b.x-a.x,b.y-a.y)||1;
 const control={x:(a.x+b.x)/2-(b.y-a.y)/distance*offset,y:(a.y+b.y)/2+(b.x-a.x)/distance*offset};
 const start=cardBoundary(a,control),end=cardBoundary(b,control);
 return {path:`M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`,
  label:{x:(start.x+2*control.x+end.x)/4,y:(start.y+2*control.y+end.y)/4}};
}
