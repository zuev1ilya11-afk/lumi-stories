import {describe,expect,it} from 'vitest';
import {paperCurve} from './PaperCurl';
describe('paper curl',()=>{
 it('starts on the right, ends on the left, preserves the paper arc length',()=>{
 const a=paperCurve(0,100),b=paperCurve(1,100);expect(a.at(-1)?.x).toBeCloseTo(100);expect(b.at(-1)?.x).toBeCloseTo(-100);
 for(const p of [.05,.25,.5,.75,.95]){const ribs=paperCurve(p,100);const len=ribs.slice(1).reduce((sum,r,i)=>sum+Math.hypot(r.x-ribs[i].x,r.z-ribs[i].z),0);expect(len).toBeCloseTo(100,6);expect(ribs.every(r=>r.z>=-1e-6)).toBe(true);}
 });
 it('lifts the free edge before the spine and has a graded bend rather than a single hinge',()=>{const early=paperCurve(.2,100),mid=paperCurve(.5,100);expect(early[0].angle).toBe(0);expect(early.at(-1)!.angle).toBeGreaterThan(.1);expect(mid.at(-1)!.angle-mid[0].angle).toBeGreaterThan(1.5);expect(new Set(mid.map(p=>p.angle.toFixed(2))).size).toBeGreaterThan(10);});
});
