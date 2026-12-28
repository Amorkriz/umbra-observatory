// A 7 x 7 address window follows the eye. All coordinates used for cache
// keys are canonical. The rendering window is continuous across the dateline.
import {blend,clamp,mix} from './atlas.js';
import {D,wrap} from './planet-math.js';
import {SurveyDetail} from './survey-detail.js';
import {elevation} from './terrain.js';
import {overview,liveGrid,etopoGrid,pixel,spacing,loadDEM,VOID,supported} from './ground-sources.js';
const mod=(x,n)=>((x%n)+n)%n;
export const GRID=7;
const half=3;
const tag=(g,x,y)=>g.key+'/'+x+'/'+y;
export function windowAt(g,lon,lat){
 const [px,py]=pixel(g,lon,lat),tx=Math.floor(px/g.edge),ty=Math.floor(py/g.edge);
 return {g,tx,ty,px,py,ox:tx-half,oy:ty-half,cells:new Array(GRID*GRID),key:tag(g,tx,ty)};
}
export function earthCoverage(win,tile,failed){
 if(win?.g.id!=='terrain')return 'normal';
 if(failed)return 'etopo';
 if(!tile)return 'probe';
 const n=win.g.edge;
 const i=Math.floor(win.py)%n*n+Math.floor(win.px)%n;
 return tile.data[i]===VOID?'etopo':'normal';
}
export function jobsFor(win,def,lat,range,roll,moving,low=false){
 const {g,px,py,ox,oy}=win,seen=new Map();
 const north=spacing(g,def,lat),east=north*(g.merc||g.proj?.polar?1:Math.max(.025,Math.cos(lat*D)));
 const aheadX=-Math.sin(roll),aheadY=-Math.cos(roll);
 const radius=Math.max(range*(moving?2.45:.92),north*14);
 for(let i=0;i<GRID*GRID;i++){
    const u=ox+i%GRID,v=oy+Math.floor(i/GRID);
    if(g.proj&&(u<0||u>=g.nx))continue;
    const x=mod(u,g.nx),y=v;
    if(y<0||y>=g.ny)continue;
    const k=tag(g,x,y);
    const left=g.edge*x+Math.round((u-x)/g.nx)*g.w;
    const right=left+Math.min(g.edge,g.w-x*g.edge);
    const top=y*g.edge,bottom=Math.min(top+g.edge,g.h);
    const dx=(clamp(px,left,right)-px)*east,dy=(clamp(py,top,bottom)-py)*north;
    const ahead=(dx*aheadX+dy*aheadY);
    const dist=Math.hypot(dx,dy)-(moving?(g.photo?.73:.62):0)*ahead;
    const center=k===win.key;
    if(!center&&dist>radius+g.edge*Math.min(east,north)*(moving?.17:.075))continue;
    if(seen.has(k)&&seen.get(k).dist<=dist)continue;
    seen.set(k,{g,x,y,k,dist,center});
 }
 // Centre before ring; very oblique approaches favour the next visible ridge.
 return [...seen.values()].sort((a,b)=>Number(b.center)-Number(a.center)||a.dist-b.dist)
    .slice(0,g.photo?g.merc?16:9:g.proj?8:low?4:g.id==='etopo'?6:g.edge===128?17:moving?12:8);
}
function readyCell(win,xx,yy){
 const {g}=win;
 if(g.proj&&(xx<0||xx>=g.nx))return;
 const dx=g.proj?xx-win.ox:mod(xx-win.ox,g.nx),dy=yy-win.oy;
 if(dx>=GRID||dy<0||dy>=GRID)return;
 return win.cells[dy*GRID+dx];
}
function valueAt(win,x,y){
 const g=win.g,n=g.edge;
 if(g.proj&&(x<0||x>=g.w||y<0||y>=g.h))return;
 x=mod(x,g.w);y=clamp(y,0,g.h-1);
 const cell=readyCell(win,Math.floor(x/n),Math.floor(y/n));
 if(!cell)return;
 const tile=cell.tile;
 const v=tile.data[(y%n)*n+x%n];
 if(v!==VOID)return v*tile.factor;
}
const linear=(a,b,c,d,u,v)=>mix(mix(a,b,u),mix(c,d,u),v);
export function sampleLayer(win,lon,lat){
 const {g}=win;
 if(Math.abs(lat)>g.north+.0000001)return;
 const [x,y]=pixel(g,lon,lat);
 if(g.proj&&(x<0||x>=g.w||y<0||y>=g.h))return;
 const n=g.edge,tx=Math.floor(x/n),ty=Math.floor(y/n);
 const cell=readyCell(win,tx,ty);
 if(!cell)return;
 const i=Math.floor(x-.5),j=Math.floor(y-.5);
 const vs=[valueAt(win,i,j),valueAt(win,i+1,j),valueAt(win,i,j+1),valueAt(win,i+1,j+1)];
 const near=vs[(x-i>=1?1:0)+(y-j>=1?2:0)]??vs.find(Number.isFinite);
 if(near==null)return;
 const v=linear(...vs.map(h=>h??near),x-.5-i,y-.5-j);
 let a=cell.a;
 const r=x-tx*n,t=y-ty*n,sw=Math.min(g.w-tx*n,n),sh=Math.min(g.h-ty*n,n);
 const edge=(xx,yy,d)=>{
   if(d>=n*.081)return;
   const next=readyCell(win,xx,yy)?.a||0;
   a=Math.min(a,mix(next,1,blend(0,n*.08,d)));
 };
 edge(tx-1,ty,r);edge(tx+1,ty,sw-r);
 if(g.proj||ty>0||g.north<89.99)edge(tx,ty-1,t);
 if(g.proj||ty+1<g.ny||g.north<89.99)edge(tx,ty+1,sh-t);
 if(cell.tile.mask)a*=cell.tile.mask[Math.floor(t)*n+Math.floor(r)]/255;
 return {v,a,g};
}
function baseHeight(tile,lon,lat){
 const x=2*(wrap(lon)+180)-.5,y=clamp(2*(90-lat)-.5,0,359);
 const i=Math.floor(x),j=Math.floor(y);
 const get=(a,b)=>tile.data[mod(a,720)+Math.min(359,b)*720];
 return linear(get(i,j),get(i+1,j),get(i,j+1),get(i+1,j+1),x-i,y-j);
}
export function sampleField(field,lon,lat){
 let g=field.base?.g,v=field.base?baseHeight(field.base,lon,lat):undefined;
 for(const win of field.layers){
   const sample=sampleLayer(win,lon,lat);
   if(!sample)continue;
   const weight=sample.a*(win.weight??1);
   if(weight>.5||!g)g=sample.g;
   v=v==null?sample.v:mix(v,sample.v,weight);
 }
 if(field.close){
   const {z,map,a}=field.close;
   const x=.5+wrap(lon-z.lon)/z.sx,y=.5+(z.lat-lat)/z.sy;
   const h=elevation(map,z,x,y);
   if(h!=null){
     const alpha=a*blend(.013,.14,Math.min(x,1-x,y,1-y));
     if(alpha>.5||!g)g=z;
     v=v==null?h:mix(v,h,alpha);
   }
 }
 return v==null?null:{v,g};
}
function fill(win,store,now,reduced,request){
 const {g,ox,oy}=win;
 for(let i=0;i<GRID*GRID;i++){
   if(g.proj&&(ox+i%GRID<0||ox+i%GRID>=g.nx))continue;
   const x=mod(ox+i%GRID,g.nx),y=oy+Math.floor(i/GRID);
   const tile=store.get(tag(g,x,y));
   if(!tile)continue;
   const a=reduced?1:blend(0,680,now-tile.at);
   if(a<1)request();
   win.cells[i]={tile,a};
 }
 return win;
}
export class GroundStream{
 constructor(request){
   this.request=request;
   this.survey=new SurveyDetail(request,({g,x,y,tile})=>{
     const k=tag(g,x,y);
     if(!this.saved.has(k))this.put(k,g,tile);
   });
   this.pending=new Map();this.failed=new Map();this.saved=new Map();this.queue=[];
 }
 put(k,g,tile){
   tile.at=performance.now();tile.k=k;tile.g=g;
   this.saved.set(k,tile);
   let total=0;
   for(const [id,t] of [...this.saved.entries()].reverse()){
     total+=t.data.byteLength+(t.mask?.byteLength||0);
     if(total>29e6&&!this.keep?.has(id))this.saved.delete(id);
   }
 }
 clear(){
   this.survey.clear();
   this.active=null;this.prior=null;this.near=null;this.body=null;this.queue=[];this.keys=null;
   for(const item of this.pending.values())item.abort();
   clearTimeout(this.timer);this.timer=0;
   this.pending.clear();
 }
 retry(){this.survey.clear();this.failed.clear();this.keys=null;this.request()}
 pump(){
   while(this.queue.length&&this.pending.size<4){
     const job=this.queue.shift(),k=job.k;
     if(this.saved.has(k)||this.pending.has(k)||!this.keep.has(k)||this.failed.get(k)>performance.now())continue;
     const ctrl=new AbortController();
     this.pending.set(k,ctrl);
     const timer=setTimeout(()=>{ctrl.expired=true;ctrl.abort()},job.g.id==='etopo'?26500:15500);
     loadDEM(job,ctrl.signal).then(tile=>{
       if(ctrl.signal.aborted||this.pending.get(k)!==ctrl)return;
       this.put(k,job.g,tile);
     }).catch(e=>{
       if(!ctrl.expired&&ctrl.signal.aborted)return;
       if(this.pending.get(k)!==ctrl)return;
       if(!job.retried&&this.keep.has(k)&&(ctrl.expired||e?.name==='TypeError'||/50[0234]/.test(e?.message))){
         this.queue.push({...job,retried:true});return;
       }
       const gap=job.g.id==='terrain'&&e?.message==='DEM 404';
       this.failed.set(k,performance.now()+(gap?900000:54000));
       if(this.failed.size>120)this.failed.delete(this.failed.keys().next().value);
     }).finally(()=>{
       clearTimeout(timer);
       if(this.pending.get(k)===ctrl)this.pending.delete(k);
       this.request();this.pump();
     });
   }
 }
 update(p,now,online,reduced){
   const id=p.def.id,s=p.state,f=s.flight,r=p.height*p.def.radius*1000;
   if(!supported(id)||p.zoom<6&&!f){
     if(this.body)this.clear();
     return;
   }
   if(this.body!==id){this.clear();this.body=id}
   const [lon,lat]=p.center;
   const active=!!(s.pitch||s.angle||f);
   const quick=overview(id,true),baseKey=tag(quick,0,0),base=this.saved.get(baseKey);
   const local=online||globalThis.location?.protocol==='file:';
   const jobs=local?[{g:quick,k:baseKey,x:0,y:0,center:true}]:[];
   const low=windowAt(overview(id),lon,lat);
   const extent=f?Math.min(r,Math.max(f.alt*2.5,1200)):r;
   const detail=online&&(active||p.zoom>=23);
   // While disconnected retain decoded rasters, including orthophotos.
   // Never reuse them at unrelated coordinates or start remote requests.
   const cached=!online&&active&&this.active;
   let top=detail?liveGrid(id,lat,extent):cached||null;
   let win=top&&windowAt(top,lon,lat);
   // Missing offshore tiles are an expected gap in a land archive. Probe
   // the centre before requesting the surrounding ring or its finer levels.
   const coverage=detail&&win?earthCoverage(win,this.saved.get(win.key),this.failed.get(win.key)>now):'normal';
   const probe=coverage==='probe';
   if(coverage==='etopo'){
     top=etopoGrid();win=windowAt(top,lon,lat);
   }
   if(win&&online){
     if(this.active?.key!==top.key){
       if(this.active&&this.saved.has(windowAt(this.active,lon,lat).key))this.prior=this.active;
       this.active=top;
     }
     const need=jobsFor(win,p.def,lat,extent,p.roll,active);
     // Fetch the centre on close approach even before the gesture ends.
     jobs.push(...need.slice(0,probe?1:active?need.length:4));
   }
   // A second real DEM spans the distant peaks: fading the last detailed
   // tile directly into a 14 km world preview can flatten a mountain range.
   let wide;
   if(active&&!probe&&top?.id==='terrain'&&top.z>=7){
     const far=liveGrid(id,lat,Math.max(23000,extent*10));
     if(far.z<top.z){
       wide=windowAt(far,lon,lat);
       if(online)jobs.push(...jobsFor(wide,p.def,lat,Math.max(9800,extent*3),p.roll,true,true));
     }
   }
   const survey=online&&coverage!=='etopo'&&(!probe||this.survey.body===id);
   const found=this.survey.update(p,now,survey,r,(g,x,y)=>{
     const [u,v]=pixel(g,x,y),n=g.edge,k=tag(g,Math.floor(u/n),Math.floor(v/n));
     const tile=this.saved.get(k);
     return this.failed.has(k)||tile?.data[(Math.floor(v)%n)*n+Math.floor(u)%n]===VOID;
   });
   if(online)this.near=found;
   const supplemental=online?found:cached&&this.near;
   const extra=supplemental?.dem&&windowAt(supplemental.dem,lon,lat);
   const image=supplemental?.image&&windowAt(supplemental.image,lon,lat);
   if(online&&extra)jobs.push(...jobsFor(extra,p.def,lat,extent,p.roll,active));
   if(online&&image)jobs.push(...jobsFor(image,p.def,lat,extent,p.roll,active));
   const midJobs=jobsFor(low,p.def,lat,extent,p.roll,active,true);
   if(local&&(!win||this.failed.has(win.key)||active&&!wide&&!probe))jobs.push(...midJobs);
   const keep=new Set(jobs.map(j=>j.k));
   const key=Array.from(keep).join('|');
   const dirty=this.keys!==key;
   this.keep=keep;
   const busy=jobs.some(j=>!this.saved.has(j.k)&&!(this.failed.get(j.k)>now));
   if(dirty||busy&&!this.queue.length&&!this.pending.size&&!this.timer){
     this.keys=key;
     for(const k of keep){
       const data=this.saved.get(k);
       if(data){this.saved.delete(k);this.saved.set(k,data)}
     }
     for(const [k,c] of this.pending)if(!keep.has(k))c.abort();
     this.queue=jobs.slice();
     clearTimeout(this.timer);this.timer=0;
     if(!active&&p.moving){
       // Avoid making one expensive request for every intermediate scale.
       this.queue=jobs.slice(0,1);this.pump();
       this.timer=setTimeout(()=>{this.timer=0;this.queue=jobs;this.pump()},145);
     }else this.pump();
   }
   const layer=w=>fill(w,this.saved,now,reduced,this.request);
   const layers=[layer(low)];
   let ready=false;
   if(wide&&this.saved.has(wide.key))layers[0]=layer(wide);
   if(win){
     const prev=this.prior&&this.prior.key!==top.key?windowAt(this.prior,lon,lat):null;
     const full=this.saved.get(win.key);
     if(prev&&this.saved.has(prev.key)&&(!full||now-full.at<680))layers[0]=layer(prev);
     if(full&&now-full.at>=680)this.prior=null;
     layers.push(layer(win));ready=!!full;
   }
   if(extra)layers.push(layer(extra));
   const field=p.field={base,layers,online,cached:!!(cached&&ready),requested:top,ready,busy:busy||!!this.survey.busy,
      searching:this.survey.busy,ortho:image?layer(image):null,
      partial:jobs.some(j=>this.failed.get(j.k)>now),error:online&&this.failed.get((win||low).key)>now};
   if(p.zone&&!p.zone.dynamic&&p.zone.body===id){
     const row=this.local;
     if(row?.map&&row.zone===p.zone){
       const a=reduced?1:blend(0,540,now-row.at);
       if(a<1)this.request();
       const localStep=p.zone.sy*D*p.def.radius*1000/row.map.n;
       const here=extra&&sampleLayer(extra,lon,lat);
       const use=here&&spacing(here.g,p.def,lat)<localStep?1-here.a:1;
       if(a*use>0)field.close={z:row.zone,map:row.map,a:a*use};
     }
   }
   const target=sampleField(field,lon,lat);
   if(target){
     field.value=target.v;field.source=target.g;
     field.step=target.g.edge?spacing(target.g,p.def,lat):target.g.sy*D*p.def.radius*1000/field.close.map.n;
   }
   return field;
 }
}
