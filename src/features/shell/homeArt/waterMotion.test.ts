import {describe, expect, it} from 'vitest';
import {waterOffsetAt} from './waterMotion';
describe('water motion',()=>{
  it('moves the original reflection continuously and increases wave amplitude toward the viewer',()=>{
    const samples=(y:number)=>Array.from({length:121},(_,i)=>waterOffsetAt(y,i/20));
    const range=(nums:number[])=>Math.max(...nums)-Math.min(...nums);
    const near=samples(1240),far=samples(785);
    expect(range(near.map(p=>p.x))).toBeGreaterThan(24);
    expect(range(far.map(p=>p.x))).toBeLessThan(12);
    expect(range(near.map(p=>p.y))).toBeGreaterThan(4);
    expect(near.every((p,i)=>i===0||Math.abs(p.x-near[i-1].x)<5)).toBe(true);
  });
  it('creates independent travelling ripples across the canal instead of shifting one whole row',()=>{
    const left=Array.from({length:48},(_,i)=>waterOffsetAt(1100,i/12,300).x);
    const right=Array.from({length:48},(_,i)=>waterOffsetAt(1100,i/12,680).x);
    const differences=left.map((v,i)=>Math.abs(v-right[i]));
    expect(Math.max(...differences)).toBeGreaterThan(12);
    expect(differences.filter(v=>v>4).length).toBeGreaterThan(24);
    for(const t of [0,0.5,2,4]) {
      const differences=Array.from({length:20},(_,i)=>Math.abs(waterOffsetAt(1180,t,300+i*4).x-waterOffsetAt(1180,t,304+i*4).x));
      expect(Math.max(...differences)).toBeLessThan(3);
    }
  });
  it('never reads non-finite offsets beyond the water range',()=>{
    for(const y of [0,760,1400,1672]){const p=waterOffsetAt(y,123);expect(Number.isFinite(p.x)&&Number.isFinite(p.y)).toBe(true)}
  });
});
