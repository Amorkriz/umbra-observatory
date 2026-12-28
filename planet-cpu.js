// A software ray caster for browsers without WebGL 2. The same ellipsoid,
// body-fixed coordinates, observed images and tile grid drive both paths.
import {COLS,ROWS,SLOTS} from './planet-tiles.js';
import {clamp,blend} from './atlas.js';
const pi=Math.PI,inv=1/pi;
const make=()=>document.createElement('canvas');
function sample(m,u,v,c,w=1,wrap=false){
  if(!m||w<=0)return;
  const x=wrap?(u-Math.floor(u))*m.w-.5:clamp(u*m.w-.5,0,m.w-1);
  const y=clamp(v*m.h-.5,0,m.h-1);
  const l=Math.floor(x),b=Math.floor(y),dx=x-l,dy=y-b;
  const a=4*(b*m.w+(l<0?m.w-1:l)),h=a+4*(l===m.w-1?1-m.w:1);
  const r=b===m.h-1?0:4*m.w,t=m.data;
  w*=t[a+3]/255;
  for(let k=0;k<3;k++){
    const c0=t[a+k]*(1-dx)+t[h+k]*dx;
    const c1=t[a+r+k]*(1-dx)+t[h+r+k]*dx;
    c[k]+=(c0+(c1-c0)*dy-c[k])*w;
  }
}
function patch(grid,u,v,c){
  const freq=grid.n;
  let x=u*freq-grid.ox,y=v*freq-grid.oy;
  x-=2*freq*Math.floor(x/(2*freq));
  if(x>=COLS||y<0||y>=ROWS)return;
  const tx=Math.floor(x),ty=Math.floor(y),i=tx+COLS*ty,s=grid.cells[i];
  if(!s)return;
  const X=x-tx,Y=y-ty,dx=X<.5?-1:1,dy=Y<.5?-COLS:COLS;
  const wx=blend(.465,.5,Math.abs(X-.5)),wy=blend(.465,.5,Math.abs(Y-.5));
  const valid=tx+dx>=0&&tx+dx<COLS;
  const alpha=Math.min(s.alpha,1-wx*(1-(valid&&grid.cells[i+dx]?.alpha||0)),
    1-wy*(1-(grid.cells[i+dy]?.alpha||0)),1-wx*wy*(1-(valid&&grid.cells[i+dx+dy]?.alpha||0)));
  sample(s.map,X,Y,c,alpha);
}
function region(a,dx,db,rgb){
  dx-=2*Math.round(dx/2);
  const u=dx*a.sx+a.x,v=db*a.sy+a.y;
  const edge=Math.max(Math.abs(u-.5),Math.abs(v-.5));
  if(edge<.5)sample(a.map,u,v,rgb,a.alpha*blend(.5,.38,edge));
}
export class PlanetCPU{
 constructor(){
   this.temp=make();this.output=make();this.cache=new WeakMap();
 }
 read(image){
   if(!image)return;
   const hit=this.cache.get(image);if(hit)return hit;
   const cv=this.temp,w=cv.width=Math.min(image.width,4096),h=cv.height=Math.round(w*image.height/image.width);
   const c=cv.getContext('2d',{willReadFrequently:true});
   c.drawImage(image,0,0,w,h);
   const raster={w,h,data:c.getImageData(0,0,w,h).data};
   this.cache.set(image,raster);return raster;
 }
 draw(p,ctx,overlay=false){
   const {def,maps,n,r,u,eye,q,R,height,focal}=p;
   const ring=def.rings&&maps.ring,earth=def.id==='earth';
   const base=this.read(maps.full||maps.small),other=this.read(maps.extra);
   const cuts=(p.patches||[]).map(a=>({...a,map:this.read(a.img)}));
   const low=cuts.filter(a=>!a.priority),high=cuts.filter(a=>a.priority);
   const levels=(p.layers||[]).map(g=>{
     const cells=Array(SLOTS);
     for(const {job,tile,alpha} of g.loaded)cells[job.index]={map:this.read(tile.img),alpha};
     return {...g,cells};
   });
   const pad=p.radius*(ring?3.45:1.1)+3;
   const x0=Math.max(0,p.cx-pad),y0=Math.max(0,p.cy-pad);
   const W=Math.min(p.w,p.cx+pad)-x0,H=Math.min(p.h,p.cy+pad)-y0;
   if(W<=0||H<=0)return;
   const moving=p.moving||p.auto||p.loading;
   const scale=Math.min(1.15,Math.sqrt((moving?101000:895000)/(W*H)));
   const sheet=this.output,w=Math.max(1,Math.round(W*scale)),h=Math.max(1,Math.round(H*scale));
   if(sheet.width!==w||sheet.height!==h){sheet.width=w;sheet.height=h;this.frame=null}
   const target=sheet.getContext('2d'),frame=this.frame??=target.createImageData(w,h);
   const bytes=frame.data,rgb=[0,0,0],cloud=[0,0,0];
   const C=height*(2*R+height)/(R*R),Q=1+q;
   const sun=n.map((v,i)=>(v*.79-r[i]*.54+u[i]*.35)/1.019);
   const close=blend(.21,3.1,height),ambient=p.fullLight?0:close;
   const lo=def.clip?.[0]??-90,hi=def.clip?.[1]??90;
   const phase=def.first/360;
   for(let row=0,k=0;row<h;row++){
     const sy=(p.cy-y0-(row+.5)*H/h)/focal;
     const ax=u[0]*sy-n[0],ay=u[1]*sy-n[1],az=u[2]*sy-n[2];
     for(let col=0;col<w;col++,k+=4){
       const sx=(x0+(col+.5)*W/w-p.cx)/focal;
       const dx=ax+sx*r[0],dy=ay+sx*r[1],dz=az+sx*r[2];
       const b=eye*(-1+q*dz*n[2]),A=1+sx*sx+sy*sy+q*dz*dz;
       const d=b*b-A*C,solid=d>=0&&b<0;
       const z=solid?C/(Math.sqrt(d)-b):Infinity;
       let a=0;
       rgb[0]=rgb[1]=rgb[2]=0;
       if(solid){
         const X=n[0]*eye+dx*z,Y=n[1]*eye+dy*z,Z=n[2]*eye+dz*z;
         const lon=Math.atan2(Y,X)*inv,lat=Math.atan2(def.graphic?Z*Q:Z,Math.sqrt(X*X+Y*Y))*inv;
         const x=lon*.5-phase,y=.5-lat;
         sample(base,x,y,rgb,1,true);
         if(def.rings&&other)sample(other,x,y,rgb,blend(445,459,y*900),true);
         for(let i=0;i<low.length;i++)region(low[i],lon-p.center[0]/180,p.center[1]/180-lat,rgb);
         for(let i=0;i<levels.length;i++)patch(levels[i],1+lon,y,rgb);
         for(let i=0;i<high.length;i++)region(high[i],lon-p.center[0]/180,p.center[1]/180-lat,rgb);
         const missing=lat*180<lo||lat*180>hi||((p.mask||def.id==='pluto'&&lat<-.149)&&Math.max(...rgb)<5.6);
         const lit=sun[0]*X+sun[1]*Y+sun[2]*Z*Q;
         const light=1-ambient*(.865-.885*Math.pow(clamp((lit+.092)/1.092),.64));
         const edge=1-clamp(-(dx*X+dy*Y+dz*Z*Q)/Math.sqrt(1+sx*sx+sy*sy));
         const haze=close*clamp(.3+lit)*Math.pow(edge,3)*228;
         const air=earth?close*clamp(.3+(rgb[2]-rgb[0])*.04):0;
         const vapor=earth&&other&&p.cloud>0;
         if(vapor)sample(other,x,y,cloud,1,true);
         const opacity=vapor?clamp(cloud[0]*p.cloud*1.09/255):0;
         for(let j=0;j<3;j++){
           let val=rgb[j]*p.gain;
           if(p.gamma!==1)val=255*Math.pow(val/255,p.gamma);
           if(earth)val+=air*(j===2?43:j?20:2);
           if(missing)val=17+j*5+(((col-row)%11+11)%11>=9?12:0);
           rgb[j]=(val+(255-val)*opacity)*light+def.sky[j]*haze;
         }
         a=1;
       }
       if(ring&&Math.abs(dz)>1e-8){
         const rd=-eye*n[2]/dz;
         if(rd>0&&rd<z){
           const X=n[0]*eye+dx*rd,Y=n[1]*eye+dy*rd;
           const j=Math.floor((Math.sqrt(X*X+Y*Y)*60268-74000)*4096/64700);
           if(j>=0&&j<4096){
             const v=ring[j*2]/255,opt=1-Math.pow(1-ring[j*2+1]/255,1/Math.max(.058,Math.abs(dz)));
             const amount=clamp(.75*opt+.36*blend(.005,.38,v));
             const t=Math.max(0,-X*sun[0]-Y*sun[1]);
             const shadow=blend(.95,1.045,Math.hypot(X+sun[0]*t,Y+sun[1]*t,sun[2]*t/def.k));
             const I=255*Math.sqrt(clamp(v*1.32))*(.4+.6*shadow);
             a+=amount*(1-a);
             if(a)for(let k=0;k<3;k++)rgb[k]=(rgb[k]*(1-amount)+I*(k===0?1:k===1?.888:.749)*amount)/a;
           }
         }
       }
       bytes[k]=rgb[0];bytes[k+1]=rgb[1];bytes[k+2]=rgb[2];bytes[k+3]=255*a;
     }
   }
   target.putImageData(frame,0,0);
   ctx.save();
   if(overlay){
     const cv=ctx.canvas;cv.hidden=false;cv.style.opacity=p.alpha;
     ctx.setTransform(cv.width/p.w,0,0,cv.height/p.h,0,0);
     ctx.clearRect(0,0,p.w,p.h);ctx.globalAlpha=1;
   }else ctx.globalAlpha=p.alpha;
   ctx.globalCompositeOperation='source-over';
   ctx.drawImage(sheet,x0,y0,W,H);ctx.restore();
 }
}
