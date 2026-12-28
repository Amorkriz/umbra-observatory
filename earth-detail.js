// Resolve the next measured zoom within the geographic footprint of an
// optional archive. The outer archive bounds do not imply full coverage.
import {D,wrap} from './planet-math.js';
import {terrainLimit,imageryLimit} from './earth-index.js';
import {grid,earthTile,VOID,pixel} from './ground-sources.js';
const link='https://mapterhorn.com/attribution/';
const imageSource={instrument:'Mapterhorn',mode:'航拍与卫星影像',page:link,url:link,rights:link,
 credit:'© Mapterhorn · swisstopo · Copernicus',
 fullCredit:'© Mapterhorn · SWISSIMAGE © Federal Office of Topography swisstopo · Contains modified Copernicus Sentinel data · NASA Blue Marble',
 note:'在有更高分辨率的区域使用航拍正射图。瓦片可包含瑞士联邦地形局 SWISSIMAGE 与哨兵 2 号镶嵌影像。拍摄日期与高程测绘时间可能不同。'};
export function archiveLevel(lon,lat,image=false){
 if(Math.abs(lat)>84.5)return 0;
 const n=image?128:64;
 const x=Math.floor((wrap(lon)+180)*n/360);
 const y=Math.floor((.5-.5*Math.asinh(Math.tan(lat*D))/Math.PI)*n);
 return (image?imageryLimit:terrainLimit)[y*n+x]||0;
}
function requestLevel(lon,lat,span,photo){
 const limit=archiveLevel(lon,lat,photo);
 if(!limit)return;
 const m=40075017*Math.cos(lat*D);
 const z=Math.min(limit,Math.round(Math.log2(m/(span*(photo?.93:1.32)))));
 if(z<=(photo?13:12))return;
 const n=2**z;
 const x=Math.floor((wrap(lon)+180)*n/360);
 const y=Math.floor((.5-.5*Math.asinh(Math.tan(lat*D))/Math.PI)*n);
 return {z,x,y,k:[z,x,y].join('/'),photo};
}
export class EarthDetail{
 constructor(request,remember){
   this.request=request;this.remember=remember;this.absent=new Set();
 }
 clear(){
   for(const q of [this.heights,this.images])if(q){
     clearTimeout(q.timer);q.ctrl?.abort();
   }
   this.heights=this.images=null;
 }
 get busy(){return this.heights?.busy||this.images?.busy}
 async fetch(q,job,lon,lat){
   const ctrl=q.ctrl=new AbortController();
   const timeout=setTimeout(()=>ctrl.abort(),15500);
   const photo=job.photo;
   try{
     for(let z=job.z;z>(photo?13:12)&&!ctrl.signal.aborted;z--){
       const div=2**(job.z-z),x=Math.floor(job.x/div),y=Math.floor(job.y/div);
       const key=[photo,z,x,y].join('/');
       if(this.absent.has(key))continue;
       const n=512*2**z;
       const g=grid('earth','terrain',z,n,n,512,85.0511287798,true);
       if(photo){
         g.photo=true;g.id='aerial';g.key='aerial/'+z;
         g.group={id:g.id,source:imageSource};
       }
       let tile;
       try{tile=await earthTile({g,x,y},ctrl.signal)}catch(e){
         if(ctrl.signal.aborted||!e.message.includes('404'))return;
         this.absent.add(key);
         if(this.absent.size>240)this.absent.delete(this.absent.values().next().value);
         continue;
       }
       if(ctrl.signal.aborted)return;
       const [u,v]=pixel(g,lon,lat),i=(Math.floor(v)%512)*512+Math.floor(u)%512;
       if(photo?!tile.data[4*i+3]:tile.data[i]===VOID)continue;
       this.remember({g,x,y,tile});
       q.g=g;
       return;
     }
   }finally{
     clearTimeout(timeout);q.busy=false;this.request();
   }
 }
 resolve(name,job,lon,lat,p){
   const old=this[name];
   if(old?.key===job?.k)return old?.g;
   clearTimeout(old?.timer);old?.ctrl?.abort();
   if(!job){this[name]=null;return}
   // Retain the previous level during an approach. Once the new centre
   // arrives, the same tile transition as the other DEMs takes over.
   const q=this[name]={key:job.k,busy:true,g:old?.g?.z===job.z?old.g:null};
   q.timer=setTimeout(()=>this.fetch(q,job,lon,lat),p.moving&&!p.state.flight?320:110);
   return q.g;
 }
 update(p,range){
   const [lon,lat]=p.center;
   const r=p.state.flight?.alt??range;
   return {dem:this.resolve('heights',requestLevel(lon,lat,r,false),lon,lat,p),
     image:this.resolve('images',requestLevel(lon,lat,r,true),lon,lat,p)};
 }
}
