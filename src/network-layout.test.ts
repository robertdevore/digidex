import {describe,it,expect} from 'vitest';
import {networkLayout,cardBoundary} from './network-layout';
describe('compact network geometry',()=>{
 it('keeps a 48-record star compact, deterministic and nonoverlapping',()=>{
  const ids=Array.from({length:48},(_,i)=>String(i));
  const edges=ids.slice(1).map(id=>({id,source:'0',target:id}));
  const positions=networkLayout(ids,edges,'0');
  expect(positions).toEqual(networkLayout(ids,edges,'0'));
  const points=[...positions.values()];
  expect(Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x))).toBeLessThan(2300);
  for(let i=0;i<points.length;i++)for(const b of points.slice(i+1)) {
   const a=points[i];expect(Math.abs(a.x-b.x)>=200 || Math.abs(a.y-b.y)>=68).toBe(true);
  }
 });
 it('clips edges to card borders on every side',()=>{
  expect(cardBoundary({x:0,y:0},{x:300,y:0})).toEqual({x:100,y:0});
  expect(cardBoundary({x:0,y:0},{x:0,y:-200})).toEqual({x:0,y:-34});
  expect(cardBoundary({x:0,y:0},{x:-400,y:40})).toEqual({x:-100,y:10});
 });
 it('handles empty graphs and filtered endpoints',()=>{
  expect(networkLayout([],[],'missing').size).toBe(0);
  expect(networkLayout(['a'],[{id:'edge',source:'a',target:'gone'}],'a').get('a')).toEqual({x:-100,y:-34});
 });
});

import {savedViewsSchema} from './contracts';
it('accepts legacy saved filters and preserves the new canvas version',()=>{
 const old={name:'Legacy',workspace:'default',start:'root',target:'',depth:2,verified:false,directed:false,type:'',confidence:0,relation:'',date:'',exclude:'',view:{x:300,y:200,scale:.1}};
 expect(savedViewsSchema.parse([old])[0].layout_version).toBeUndefined();
 expect(savedViewsSchema.parse([{...old,layout_version:2}])[0].layout_version).toBe(2);
});

import {connectionOffsets,connectionGeometry} from './network-edges';
it('separates multiple self-connections and puts labels on their curves',()=>{
 const edges=['c','a','b'].map(id=>({id,source:'node',target:'node'}));
 const offsets=connectionOffsets(edges);
 const curves=edges.map(e=>connectionGeometry({x:0,y:0},{x:0,y:0},offsets.get(e.id)!,true));
 expect(new Set(curves.map(c=>c.path)).size).toBe(3);
 for(const curve of curves){expect(curve.path).toMatch(/^M 100 0 C /);expect(curve.path).toMatch(/0 -34$/);expect(curve.label.y).toBeLessThan(-34);}
 expect(connectionOffsets([...edges].reverse())).toEqual(offsets);
});
it('places a curved edge label at the quadratic midpoint rather than the control point',()=>{
 const curve=connectionGeometry({x:0,y:0},{x:400,y:0},100,false);
 expect(curve.label).toEqual({x:200,y:67});
});
