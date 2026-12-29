import {useEffect,useRef} from 'react';
import {publicAsset} from '../../publicAsset';
import {useReducedMotion} from '../story/useReducedMotion';

const STRIPS=52;
const smooth=(x:number)=>{const v=Math.max(0,Math.min(1,x));return v*v*(3-2*v);};
// Free edge begins turning first; a moving bend reaches the spine later.
// Integrating unit tangents keeps the paper's arc length constant.
export function paperCurve(progress:number,width:number,steps=STRIPS) {
 const angle=(u:number)=>Math.PI*smooth((progress-(1-u)*.36)/.64);
 const points=[{x:0,z:0,angle:angle(0)}];
 for(let i=1;i<=steps;i++){
  const a=angle((i-.5)/steps),previous=points[i-1];
  points.push({x:previous.x+width/steps*Math.cos(a),z:previous.z+width/steps*Math.sin(a),angle:angle(i/steps)});
 }
 return points;
}
type Point={x:number;y:number};
type Rib={top:Point;bottom:Point;z:number;angle:number};
function path(ctx:CanvasRenderingContext2D,points:Point[]){ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();}

// A small curved, texture-mapped sheet, not a rotated rigid DOM rectangle.
// Project each strip toward the viewer based on its height above the spine.
function render(ctx:CanvasRenderingContext2D,w:number,h:number,t:number,texture:HTMLImageElement|null){
 ctx.clearRect(0,0,w,h);
 const width=w*.427,height=h*.641,spine=w/2,center=h/2,d=width*4.25;
 const progress=Math.max(0,Math.min(1,t));
 const bend=Math.sin(progress*Math.PI);
 const curve=paperCurve(progress,width);
 const ribs:Rib[]=curve.map((p,i)=>{
  const u=i/STRIPS,k=d/(d-p.z),x=spine+p.x*k;
  // Slight diagonal lift gives a natural advancing corner, not a straight hinge.
  const skew=width*.038*bend*u, drift=-height*.022*bend*Math.sin(u*Math.PI);
  return {top:{x:x+skew,y:center-height*.5*k+drift+height*.018*bend*u*u},bottom:{x:x-skew,y:center+height*.5*k+drift},z:p.z,angle:p.angle};
 });
 // The shadow lies on the underlying spread and softens as the leaf rises.
 if(bend>.01){ctx.save();ctx.globalAlpha=.19*bend;ctx.fillStyle='#211507';ctx.filter=`blur(${Math.max(3,width*.045)}px)`;
 const upper=curve.map(p=>({x:spine+p.x+width*.045*bend,y:center-height*.49+height*.022*bend}));
 const lower=[...curve].reverse().map(p=>({x:spine+p.x+width*.045*bend,y:center+height*.49+height*.022*bend}));path(ctx,[...upper,...lower]);ctx.fill();ctx.restore();}
 // Paint the farther strips first when the moving fold overlaps itself.
 const order=Array.from({length:STRIPS},(_,i)=>i).sort((a,b)=>(ribs[a].z+ribs[a+1].z)-(ribs[b].z+ribs[b+1].z));
 for(const i of order){
  const a=ribs[i],b=ribs[i+1];const angle=(a.angle+b.angle)/2;
  const dx=b.top.x-a.top.x,dy=b.top.y-a.top.y,vx=a.bottom.x-a.top.x,vy=a.bottom.y-a.top.y;
  // Opaque, slightly overlapping strips avoid antialias seams. Do not clip
  // each sliver or stack translucent shading over its neighbors.
  const extent=i===STRIPS-1?1:1.45;
  ctx.save();ctx.transform(dx,dy,vx,vy,a.top.x,a.top.y);
  const lighting=.99-.20*(1-Math.abs(Math.cos(angle-.30)))-.07*(Math.cos(angle)<0?1:0);
  if(texture?.naturalWidth){
   const srcX=texture.naturalWidth*(.52+i/STRIPS*.387),srcY=texture.naturalHeight*.082;
   const sw=texture.naturalWidth*.387/STRIPS,sh=texture.naturalHeight*.806;
   ctx.filter=`brightness(${lighting.toFixed(3)})`;
   ctx.drawImage(texture,srcX,srcY,sw*extent,sh,0,0,extent,1);
  }else{ctx.fillStyle=`rgb(${Math.round(220*lighting)},${Math.round(196*lighting)},${Math.round(155*lighting)})`;ctx.fillRect(0,0,extent,1);}
  ctx.restore();
 }
 const edge=ribs[STRIPS];ctx.strokeStyle='rgba(99,69,37,.55)';ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(edge.top.x,edge.top.y);ctx.lineTo(edge.bottom.x,edge.bottom.y);ctx.stroke();
}

export function PaperCurl({animate}:{animate:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null),reduced=useReducedMotion();
 useEffect(()=>{
  const el=canvas.current;if(!el||!animate||reduced)return;
  const ctx=el.getContext('2d');if(!ctx)return;
  const texture=new Image();texture.src=publicAsset('assets/ui/lumi-antique-book.webp');
  const started=performance.now();let frame=0,last=-Infinity,w=0,h=0;
  function tick(now:number){
   frame=requestAnimationFrame(tick);if(now-last<25)return;last=now;
   const rect=el!.getBoundingClientRect();const width=el!.clientWidth,height=el!.clientHeight;if(!width||!height||!rect.width)return;
   if(width!==w||height!==h){w=width;h=height;const dpr=Math.min(window.devicePixelRatio||1,2);el!.width=Math.round(w*dpr);el!.height=Math.round(h*dpr);ctx!.setTransform(dpr,0,0,dpr,0,0);}
   const elapsed=now-started-580;
   if(elapsed<0){ctx!.clearRect(0,0,w,h);return;}
   const cycle=elapsed%1860,turn=cycle/1550;
   if(turn>=1){ctx!.clearRect(0,0,w,h);return;}
   el!.style.opacity=String(smooth(turn/.075)*smooth((1-turn)/.105));
   ctx!.globalAlpha=1;render(ctx!,w,h,turn,texture);
  }
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[animate,reduced]);
 return <canvas ref={canvas} className="lumi-book-opening__leaf" aria-hidden="true" data-paper-curl="true"/>;
}
