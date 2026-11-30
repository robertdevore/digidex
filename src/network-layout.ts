import { forceSimulation, forceLink, forceManyBody, forceCollide, forceX, forceY, type SimulationNodeDatum } from 'd3-force';
type Point={x:number;y:number};
type Link={id:string;source:string;target:string};
export function networkLayout(ids:string[],edges:Link[],focus:string):Map<string,Point> {
  if(!ids.length)return new Map();
  const nodes=ids.map((id,i)=>({id,x:Math.cos(i*2.399)*Math.sqrt(i)*100,y:Math.sin(i*2.399)*Math.sqrt(i)*100, ...(id===focus?{fx:0,fy:0}:{})}));
  const known=new Set(ids);
  const links=edges.filter(e=>known.has(e.source)&&known.has(e.target)&&e.source!==e.target).map(e=>({...e}));
  const simulation=forceSimulation(nodes).stop()
    .force('link',forceLink<SimulationNodeDatum & {id:string},Link>(links).id(n=>n.id).distance(260).strength(.12))
    .force('charge',forceManyBody().strength(-500))
    .force('collision',forceCollide(118).iterations(3))
    .force('x',forceX(0).strength(.035)).force('y',forceY(0).strength(.035));
  simulation.tick(200);simulation.stop();
  return new Map(nodes.map(n=>[n.id,{x:n.x-100,y:n.y-34}]));
}
// Clip the line to the visible card, so connections terminate at its border.
export function cardBoundary(center:Point,toward:Point,width=200,height=68):Point {
  const dx=toward.x-center.x,dy=toward.y-center.y;
  if(!dx&&!dy)return center;
  const t=1/Math.max(Math.abs(dx)/(width/2),Math.abs(dy)/(height/2));
  return {x:center.x+dx*t,y:center.y+dy*t};
}
