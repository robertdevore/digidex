export function graphLayout(ids: string[], focus: string) {
  const center = ids.includes(focus) ? focus : ids[0];
  const others = ids.filter(id => id !== center);
  const radius = Math.max(200, others.length * 28);
  const positions = new Map<string, {x:number;y:number}>();
  if (center) positions.set(center, {x:450,y:300});
  others.forEach((id,i) => {
    const angle=i/others.length*Math.PI*2;
    positions.set(id,{x:450+Math.cos(angle)*radius,y:300+Math.sin(angle)*radius});
  });
  const scale=others.length ? Math.min(1,850/(2*(radius+70)),550/(2*(radius+24))) : 1;
  return {positions, fit:{x:450*(1-scale),y:300*(1-scale),scale}};
}


type Connection = {id:string;source:string;target:string};
type Point = {x:number;y:number};
export function edgeRoutes(edges:Connection[], positions:Map<string,Point>) {
  const groups=new Map<string,Connection[]>();
  for(const edge of edges) {
    const key=JSON.stringify([edge.source,edge.target].sort());
    const group=groups.get(key) ?? [];group.push(edge);groups.set(key,group);
  }
  const routes=new Map<string,{d:string;label:Point}>();
  for(const group of groups.values()) {
    group.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    const [source,target]=[group[0].source,group[0].target].sort();
    const a=positions.get(source),b=positions.get(target);if(!a||!b)continue;
    const length=Math.hypot(b.x-a.x,b.y-a.y)||1;
    group.forEach((edge,index)=>{
      const offset=(index-(group.length-1)/2)*64;
      const dx=-(b.y-a.y)/length*offset,dy=(b.x-a.x)/length*offset;
      const cx=(a.x+b.x)/2+dx,cy=(a.y+b.y)/2+dy;
      routes.set(edge.id,{d:`M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`,label:{x:(a.x+b.x)/2+dx/2,y:(a.y+b.y)/2+dy/2}});
    });
  }
  return routes;
}
export function isPathEdge(path:string[]|null|undefined, source:string,target:string,directed=false) {
  if(!path)return false;
  const a=path.indexOf(source),b=path.indexOf(target);
  return a>=0 && b>=0 && (directed ? b===a+1 : Math.abs(a-b)===1);
}
