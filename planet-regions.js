// These are bounded groups of original tiles around bookmarks. They provide
// real close-ups in file:// mode and cover the first few seconds on a slow link.
import {asset,blend,clamp} from './atlas.js';
import {wrap} from './planet-math.js';
import {closeups} from './planet-data.js';
import {sets} from './planet-tiles.js';
import {regions} from './region-index.js';
import {smallRegion} from './first-pass-index.js';
const list=regions.map(([body,id,key,z,x,y,w,h])=>{
 const n=2**z,d=180/n;
 return {body,group:sets[id],key,z,n,w,h,d,lon:(x+w/2)*d-180,lat:90-(y+h/2)*d,file:'planets/regions/'+key+'-'+z+'.webp'};
});
// A single snow-preserving Sentinel-2A pass over Everest. Its footprint
// is expressed directly in geographic degrees, independently of the WMTS.
list.push({body:'earth',key:'everest',group:{id:'summit',size:256,source:closeups.summit},
  z:14,n:180/.305*12,w:12,h:12,d:.305/12,dy:.270/12,lon:86.925,lat:27.9881,
  file:'planets/regions/everest-s2.webp',priority:true});
const overlap=(r,lon,lat)=>Math.max(Math.abs(wrap(lon-r.lon)/(r.d*r.w)),Math.abs((lat-r.lat)/((r.dy||r.d)*r.h)));
export function maxAt(def,lon,lat,online=true){
 if(!def)return 0;
 lon=wrap(lon);
 let max=def.offline;
 const weight=(a,b,f)=>a*(b/a)**f;
 if(online){
   const id=def.id;
   max=id==='moon'?1750:id==='mars'?5700:def.limit;
   const edge=k=>{
     const [w,s,e,n]=sets[k].bounds;
     return Math.min(w===-180&&e===180?360:Math.min(lon-w,e-lon),lat-s,n-lat);
   };
   if(id==='moon'||id==='mars'){
     const keys=id==='moon'?['apollo','tycho','change4']:['hirise','curiosity'];
     const gap=Math.max(...keys.map(edge));
     max=weight(max,def.limit,blend(.002,.021,gap));
     if(id==='moon')max=weight(160,max,blend(83.28,82.6,lat));
     else max=weight(58,max,blend(0,1,edge('ctx')));
   }else if(id==='earth')max=weight(315,max,blend(0,.35,edge(id)));
   else if(id==='venus')max=weight(def.offline,max,blend(0,.35,edge(id)));
   if(id==='pluto')max=weight(def.offline,max,blend(-57,-49,lat));
   return Math.round(max*10)/10;
 }
 for(const r of list){
   if(r.body!==def.id)continue;
   const margin=overlap(r,lon,lat);
   if(margin>=.49)continue;
   max=Math.max(max,weight(def.offline,Math.min(def.limit,Math.max(10,r.n*(r.group.size/256)*1.5)),blend(.49,.265,margin)));
 }
 return Math.round(max*10)/10;
}
export class RegionCache{
 constructor(request){
   this.request=request;this.images=new Map();
 }
 get(r,priority='auto'){
   let entry=this.images.get(r);
   if(entry){this.images.delete(r);this.images.set(r,entry);return entry}
   const img=new Image();entry={};
   this.images.set(r,entry);
   const key=smallRegion[r.file];
   if(key&&location.protocol!=='file:'){
     const first=new Image();first.decoding='async';first.fetchPriority='high';
     first.onload=()=>{
       if(entry.img||first.width!==576||first.height!==576)return;
       entry.first=first;entry.since=performance.now();this.request();
     };
     first.src=asset('planets/fast/'+key+'.webp');
   }
   img.decoding='async';img.fetchPriority=priority;
   entry.done=new Promise(resolve=>{
     img.onload=()=>{
       if(img.width===r.group.size*r.w&&img.height===r.group.size*r.h){
         entry.img=img;entry.at=performance.now();
       }else entry.error=true;
       resolve();this.request();
     };
     img.onerror=()=>{entry.error=true;resolve();this.request()};
     img.src=asset(r.file);
   });
   if(this.images.size>7)this.images.delete(this.images.keys().next().value);
   return entry;
 }
 prefetch(def,lon,lat,zoom=0){
   const matches=list.filter(r=>r.body===def.id&&overlap(r,lon,lat)<.5);
   if(!zoom){for(const r of matches)this.get(r);return}
   // On a shared deep link put the requested scale first. During a flight
   // the wider maps are also needed while descending from orbit.
   const target=matches.filter(r=>zoom*1140/(r.group.size*r.n)>=(r.priority?.034:.19))
     .sort((a,b)=>b.z-a.z)[0];
   return target&&this.get(target,'high').done;
 }
 apply(p,now){
   const [lon,lat]=p.center;
   const nearby=[];
   for(const r of list){
     if(r.body!==p.def.id)continue;
     const dist=overlap(r,lon,lat);
     if(dist>.93)continue;
     const k=Math.PI*p.ppm/(r.group.size*r.n);
     if(k<(r.priority?.025:.13)||p.zoom<2.5)continue;
     const row=this.get(r,k>4?'low':'auto');
     const intensity=(r.priority?blend(.033,.175,k):blend(.19,.71,k))*blend(.93,.53,dist);
     if(intensity<=0)continue;
     const patch={group:r.group,z:r.z,dist,priority:r.priority,
       x:.5+wrap(lon-r.lon)/(r.d*r.w),y:.5+(r.lat-lat)/((r.dy||r.d)*r.h),sx:r.n/r.w,sy:180/((r.dy||r.d)*r.h)};
     if(!row.img){
       if(row.error){p.regionalError=true;if(row.first)p.partial=true}
       else p.reading=true;
     }
     const fade=row.img?blend(0,330,now-row.at):0;
     if(r.priority&&!row.error&&fade<1)p.incoming={...patch,alpha:intensity};
     if(row.first&&fade<1){
       const weight=blend(0,145,now-row.since);
       if(weight<1)this.request();
       nearby.push({...patch,img:row.first,alpha:weight*intensity,first:true});
     }
     if(!row.img)continue;
     if(fade<1)this.request();else row.first=null;
     nearby.push({...patch,img:row.img,alpha:fade*intensity});
   }
   const patches=p.patches=nearby.sort((a,b)=>a.z-b.z||b.dist-a.dist).slice(-3);
   for(const cut of patches)if(cut.dist<.49){p.live=cut.group;p.previewRegion=!!cut.first}
 }
 retry(){for(const [r,item] of this.images)if(item.error)this.images.delete(r)}
}
