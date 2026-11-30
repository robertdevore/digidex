import {describe,it,expect} from 'vitest';
import {graphLayout,edgeRoutes,isPathEdge} from './graph-layout';
describe('bounded graph layout',()=>{
  it('keeps 42-node neighborhoods readable when zoomed and fits their overview',()=>{
    const ids=Array.from({length:42},(_,i)=>String(i));
    const {positions,fit}=graphLayout(ids,'0');
    const points=[...positions.values()];
    for(let i=0;i<points.length;i++) {
      const p=points[i];
      expect((p.x-70)*fit.scale+fit.x).toBeGreaterThanOrEqual(0);
      expect((p.x+70)*fit.scale+fit.x).toBeLessThanOrEqual(900);
      expect((p.y-24)*fit.scale+fit.y).toBeGreaterThanOrEqual(0);
      expect((p.y+24)*fit.scale+fit.y).toBeLessThanOrEqual(600);
      for(const q of points.slice(i+1)) expect(Math.abs(p.x-q.x)>140 || Math.abs(p.y-q.y)>48).toBe(true);
    }
  });
  it('centers a single focus and supports filtered-out roots',()=>{
    expect(graphLayout(['one'],'one').positions.get('one')).toEqual({x:450,y:300});
    expect(graphLayout(['other'],'missing').fit.scale).toBe(1);
  });
});

it('separates parallel and reversed connections deterministically',()=>{
 const points=new Map([['a',{x:0,y:0}],['b',{x:200,y:0}]]);
 const edges=[{id:'one',source:'a',target:'b'},{id:'two',source:'b',target:'a'},{id:'three',source:'a',target:'b'}];
 const routes=edgeRoutes(edges,points);expect(new Set([...routes.values()].map(r=>r.label.y)).size).toBe(3);
 const ys=[...routes.values()].map(r=>r.label.y).sort((a,b)=>a-b);expect(ys[1]-ys[0]).toBe(32);
 expect(edgeRoutes([...edges].reverse(),points)).toEqual(routes);
});
it('highlights path steps without highlighting chords between path nodes',()=>{
 expect(isPathEdge(['a','b','c'],'a','b')).toBe(true);
 expect(isPathEdge(['a','b','c'],'b','a')).toBe(true);
 expect(isPathEdge(['a','b','c'],'a','c')).toBe(false);
 expect(isPathEdge(['a','b','c'],'a','missing')).toBe(false);
});

it('does not highlight reverse directed edges as forward path steps',()=>{
 expect(isPathEdge(['a','b'],'a','b',true)).toBe(true);
 expect(isPathEdge(['a','b'],'b','a',true)).toBe(false);
 expect(isPathEdge(['a','b'],'b','a',false)).toBe(true);
});
