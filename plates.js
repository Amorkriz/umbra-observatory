import {project} from './hips.js';
import {isSky,connected} from './archive.js';
import {Telescope,fieldFrame} from './surveys.js';
import {asset,cycle,clamp,blend,MW,SUN,HOLES,mag} from './atlas.js';
import {plateKey,coords,survey,milkyPlate,position,projectPlate} from './astrometry.js';
import {photos} from './observations.js';
import {thumbs} from './thumbnails.js';

export const variants={
  saturn:[['saturn','卡西尼号'],['saturn-hubble','哈勃'],['saturn-division','环缝近照']],
  pluto:[['pluto','自然色'],['pluto-color','增强色'],['pluto-ice','冰原近照']],
  jupiter:[['jupiter','哈勃'],['jupiter-cassini','卡西尼号']],
  sgr:[['sgr','辐射强度'],['sgr-pol','偏振']],
  m87:[['m87','辐射强度'],['m87-pol','偏振']]
};
export const related={'saturn':'saturn-division','saturn-hubble':'saturn-division','pluto':'pluto-ice','pluto-color':'pluto-ice'};
export const variantOf=Object.fromEntries(Object.entries(variants).flatMap(([id,options])=>options.map(([key])=>[key,id])));
// Normalized coordinates on the original, uncropped frames. No synthetic detail.
const features={
  saturn:[.847,.49,'卡西尼环缝'],
  'saturn-hubble':[.755,.478,'卡西尼环缝'],
  pluto:[.623,.561,'汤博区 · 心形地貌'],
  'pluto-color':[.623,.561,'汤博区 · 心形地貌'],
  'saturn-division':[.561,.486,'惠更斯环缝'],
  'pluto-ice':[.792,.464,'斯普特尼克平原'],
  jupiter:[.594,.571,'大红斑']
};
const center={
  earth:[.474,.466],mercury:[.537,.485],moon:[.533,.501],venus:[.486,.497],
  jupiter:[.493,.515],'saturn-hubble':[.47,.52],neptune:[.478,.492],
  'jupiter-cassini':[.478,.5],m87:[.495,.458],sgr:[.498,.456],'sgr-pol':[.49,.455]
};
const scaleBody={jupiter:1.18,'jupiter-cassini':.97,moon:1.08,sun:.91,venus:1.06,uranus:1.07,mercury:1.02};
const local=globalThis.location?.protocol==='file:';
const inFrame=(p,w,h,pad=0)=>p.x>=pad&&p.x<=w-pad&&p.y>=pad&&p.y<=h-pad;
const shortest=x=>x-Math.round(x);
export function mediaFor(o,key){
  const id=key||plateKey(o);
  if(photos[id])return {key:id,...photos[id]};
  if(o.match&&photos[o.field])return {key:o.field,...photos[o.field],inField:true};
  if(o.kind==='view')return;
  return survey(o);
}

export class Plates {
  constructor(canvas,atlas,request){
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});
    this.atlas=atlas;this.request=request;this.cache=new Map();
    this.variants={};this.reset();
  }
  reset(){
    this.telescope?.destroy();this.telescope=null;
    this.dx=this.dy=0;this.last=null;this.pendingZoom=null;
  }
  select(o,key){
    if(variants[o.id]?.some(v=>v[0]===key)){this.variants[o.id]=key;this.reset();this.onSelect?.(o,key);this.request()}
  }
  selected(o){return mediaFor(o,this.variants[o.id])}
  load(m,quick=false){
    const k=m.key;
    if(this.cache.has(k)){
      const b=this.cache.get(k);this.cache.delete(k);this.cache.set(k,b);
      return b;
    }
    if(m.remote&&(local||!navigator.onLine))return {status:'offline'};
    const img=new Image(),item={status:'loading',img};
    this.cache.set(k,item);
    img.decoding='async';
    let timer;
    const end=state=>{
      if(item.status!=='loading')return;
      clearTimeout(timer);item.status=state;
      if(state==='error')img.removeAttribute('src');
      if(this.cache.get(k)===item)this.request();
    };
    img.onerror=()=>end('error');
    img.onload=()=>{
      const good=m.remote?img.naturalWidth===900&&img.naturalHeight===900:img.naturalWidth===m.w&&img.naturalHeight===m.h;
      end(good?'ready':'error');
    };
    if(m.remote){
      img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';
      timer=setTimeout(()=>end('error'),19000);
    }
    img.src=m.remote?m.url:asset('photos/'+k+'.webp');
    if(!m.remote&&!quick){
      const prev=item.preview=new Image();
      prev.onload=this.request;
      prev.src=k===MW.id?asset('galaxy-cover.jpg'):thumbs[k];
    }
    let area=0;
    for(const [key,e] of [...this.cache.entries()].reverse()){
      area+=(e.img.naturalWidth||900)*(e.img.naturalHeight||900);
      if((this.cache.size>12||area>44000000)&&key!==k)this.cache.delete(key);
    }
    return item;
  }
  retry(m){if(this.telescope?.state==='error')this.telescope.retry();this.cache.delete(m.key);this.delayed=null;this.request()}
  preload(o){
    const m=this.selected(o);if(m&&!m.remote)this.load(m);
  }
  move(dx,dy){
    const p=this.last;
    if(!p)return false;
    this.dx+=(dx*p.c+dy*p.s)/p.width;
    this.dy+=(-dx*p.s+dy*p.c)/p.height;
    this.pendingZoom=null;
    return true;
  }
  zoomPoint(x,y){
    const p=this.last;
    if(p&&Number.isFinite(x)&&Number.isFinite(y)){
      const dx=x-p.cx,dy=y-p.cy;
      this.pendingZoom={key:p.anchor||p.key,x:dx*p.c+dy*p.s,y:-dx*p.s+dy*p.c};
    }
  }
  subject(f){
    const o=f.active;
    if(o===MW||o.kind==='view'||(f.host===MW&&mag(f.pos)<38000&&f.scope>3.65)){
      const delta=f.L-f.fit(MW);
      if(delta<.61&&delta>-1.33)return {o:MW,delta,alpha:blend(.61,.18,delta)*blend(-1.33,-.59,delta)};
    }
    if(o.sourceId&&o.host&&f.L>f.fit(o)+.68){
      const delta=f.L-f.fit(o.host);
      if(delta<.52)return {o:o.host,delta:Math.max(-.99,delta),alpha:blend(.52,.14,delta)*blend(.68,.91,f.L-f.fit(o))};
    }
    const subject=o===MW||o.kind==='view'?SUN:o,delta=f.L-f.fit(subject);
    const threshold=subject.kind==='galaxy'||subject.kind==='quasar'?.55:1.12;
    if(delta<threshold)return {o:subject,delta,alpha:blend(threshold,.12,delta)};
  }
  frame(f){
    const view=this.subject(f);
    if(!view||view.alpha<.004){
      this.reset();return;
    }
    const {o,delta,alpha}=view;
    const m=this.selected(o);
    if(this.telescope&&(this.telescope.o!==o||!connected()||f.flying)){
      this.telescope.destroy();this.telescope=null;
    }
    if(!this.telescope&&!f.flying&&alpha>.6&&isSky(o)&&connected()){
      const preset=this.preset?.id===o.id?this.preset:null;
      if(preset)this.preset=null;
      this.telescope=new Telescope(o,m,this.request,preset?.choice);
      this.telescope.restore=preset?.focus;
      this.telescope.onchange=()=>this.onSkyUpdate?.(this.telescope);
    }
    const scope=this.telescope;
    const zoomLevel=10**(-delta);
    if(scope?.wants(zoomLevel))return this.liveFrame(f,view,scope,zoomLevel);
    scope?.pause();
    const entry=m.remote?{status:connected()?'loading':'offline'}:this.load(m);
    const state=entry.status;
    let source=m,locating=false,bitmap=entry.img;
    if(state!=='ready'){
      if(!m.remote&&state==='loading'){
        bitmap=entry.preview;
      }else{
        if(o.kind==='planet'||o===SUN||o===MW)return {o,source:m,m,key:m.key,state,alpha:0,zoom:1,marks:[],dots:[]};
        source=mediaFor(MW);
        const sky=this.load(source);locating=true;
        bitmap=sky.status==='ready'?sky.img:sky.preview;
      }
    }
    const key=source.key,sky=key===MW.id;
    const {w,h,cx,narrow}=f;
    const cy=h*(narrow?.421:h<510?.452:.446);
    let width,angle=0,[tx,ty]=center[key]||[.5,.5];
    const ar=source.w/source.h;
    let zoom=Math.pow(10,-delta);
    if(sky){
      if(locating){
        const pos=o.sourceId||o.kind==='field'?position(o.ra,o.dec):o.pos;
        ({x:tx,y:ty}=milkyPlate(pos));
        zoom=clamp(zoom,.66,2);
        width=Math.max(w*2,h*3.4)*zoom;
      }else{
        zoom=Math.pow(10,-delta*.61);
        const centre=milkyPlate(HOLES[0].pos);
        tx=centre.x;ty=centre.y;
        angle=narrow?-.4:-.245;
        width=Math.max(w*2.3,h*(narrow?3.15:4.12))*zoom;
      }
    }else if(key==='saturn-division'){
      width=Math.min(h*(narrow?.495:.783),w*(narrow?.98:.82))*zoom;
    }else if(key==='pluto-ice'){
      width=(narrow?Math.max(1.84*w,h*1.35):Math.min(w*.89,h*2.4))*zoom;
      tx=narrow?.704:.5;
    }else if(o.kind==='planet'||o===SUN){
      const ring=o.id==='saturn';
      width=(ring?Math.min(w*(narrow?1.1:1.01),h*1.42)*(key==='saturn-hubble'?1.17:1)
        :Math.min(w*(narrow?.936:.84),h*(narrow?.488:.706))*(scaleBody[key]||1))*zoom;
    }else if(o.kind==='hole'){
      width=Math.min(w*(narrow?1:.8),h*(narrow?.54:.73)*ar)*(key==='m87'?1.4:1)*zoom;
    }else if(o.kind==='galaxy'&&!m.remote||m.inField){
      const basis=Math.min(h*(narrow?.7:1.03)*ar,w*(narrow?1.45:1.04));
      width=basis*zoom;
      if(m.inField){tx=o.match.x;ty=o.match.y;width*=4.65}
    }else{
      width=Math.min(h*(narrow?.55:.815)*ar,w*(narrow?1:.93))*zoom;
      if(o.id==='hubble-v1'){
        const match=projectPlate(source.wcs,o.ra,o.dec);
        const k=blend(1,2.27,zoom);
        tx+=k*(match.x-.5);ty+=k*(match.y-.5);
      }
    }
    const height=width/ar,c=Math.cos(angle),s=Math.sin(angle);
    const p=this.last;
    if(!p||(p.anchor||p.key)!==key||p.o!==o){this.dx=this.dy=0;this.pendingZoom=null}
    const z=this.pendingZoom;
    if(z&&z.key===key&&p){
      this.dx+=z.x*(1/width-1/p.width);this.dy+=z.y*(1/height-1/p.height);
    }
    if(sky)this.dx=shortest(this.dx);
    else this.dx=clamp(this.dx,tx-1,tx);
    this.dy=clamp(this.dy,ty-1,ty);
    const x0=tx-this.dx,y0=ty-this.dy;
    const map=(x,y)=>{
      const u=(sky?shortest(x-x0):x-x0)*width,v=(y-y0)*height;
      return {x:cx+c*u-s*v,y:cy+s*u+c*v};
    };
    const plate={o,source,m,key,state,bitmap,locating,sky,alpha,scope,width,height,x0,y0,cx,cy,angle,c,s,map,zoom,marks:[],dots:[]};
    if(alpha>.49){
      this.last=plate;f.current=o;
      if(!f.flying)this.mark(plate,w,h);
    }else this.last=null;
    return plate;
  }
  liveFrame(f,{o,alpha},scope,zoom){
    const {w,h,cx,narrow}=f,cy=h*(narrow?.421:h<510?.452:.446);
    const m=scope.m,g=scope.geometry,ar=g.fovX/g.fovY;
    let tx=g.x,ty=g.y;
    let basis=Math.min(h*(narrow?.55:.88),w*(narrow?1:1.05));
    if(g.registered){
      tx=.5;ty=.5;
      if(o.kind==='galaxy')basis=Math.min(h*(narrow?.7:1.03)*m.w/m.h,w*(narrow?1.45:1.04));
      else{
        basis=Math.min(h*(narrow?.55:.815)*m.w/m.h,w*(narrow?1:.93));
        const match=projectPlate(m.wcs,o.ra,o.dec);
        if(match){const k=blend(1,2.27,zoom);tx+=k*(match.x-.5);ty+=k*(match.y-.5)}
      }
    }
    const width=basis*zoom,height=width/ar;
    const anchor=g.registered?m.key:'icrs-'+o.id;
    const prev=this.last;
    if(!prev||prev.o!==o||(prev.anchor||prev.key)!==anchor){
      this.dx=this.dy=0;this.pendingZoom=null;
    }
    if(scope.restore){
      const q=project(g.t,scope.restore.ra,scope.restore.dec);
      if(q&&Math.abs(q.u)<14&&Math.abs(q.v)<14){
        this.dx=tx-g.x-q.u/g.fovX;this.dy=ty-g.y-q.v/g.fovY;
      }
      scope.restore=null;
    }
    const z=this.pendingZoom;
    if(z&&z.key===anchor&&prev){
      this.dx+=z.x*(1/width-1/prev.width);this.dy+=z.y*(1/height-1/prev.height);
    }
    this.dx=clamp(this.dx,-Math.min(4,13/g.fovX),Math.min(4,13/g.fovX));
    this.dy=clamp(this.dy,-Math.min(4,13/g.fovY),Math.min(4,13/g.fovY));
    const x0=tx-this.dx,y0=ty-this.dy;
    const p={o,m,key:m.key,state:'loading',anchor,scope,alpha,zoom,width,height,x0,y0,cx,cy,c:1,s:0,angle:0,
      marks:[],dots:[],sky:false,map:(x,y)=>({x:cx+(x-x0)*width,y:cy+(y-y0)*height})};
    p.view=fieldFrame(g,p,f,this.canvas.width/w);
    scope.aim(p.view);
    const active=scope.source(p);
    if(active){
      p.key=active.key;p.state=scope.state==='error'?'error':scope.working?'loading':'ready';
      p.source=active;p.dynamic=true;
    }else if(!m.remote){
      const b=this.load(m);
      p.bitmap=b.status==='ready'?b.img:b.preview;
      p.source=m;
      p.pendingPhoto=true;
      p.state=scope.state;
    }else{
      const source=mediaFor(MW),b=this.load(source);
      p.source=source;p.bitmap=b.status==='ready'?b.img:b.preview;p.locating=true;
      p.pendingField=true;p.state=scope.state;
      p.key=source.key;
    }
    this.last=p;f.current=o;
    if(p.dynamic){this.markLive(p,w,h);scope.sources.markers(p)}
    else if(p.locating)p.marks.push({o,p:{x:cx,y:cy},role:'info',label:'星表方向',prime:true});
    return p;
  }
  markLive(p,w,h){
    const {o,view,marks,dots}=p;
    const spot=obj=>{
      const c=coords(obj),q=view.projectICRS(c.ra,c.dec);
      return q&&inFrame(q,w,h,2)?q:null;
    };
    const add=(obj,label,role='go',prime=true)=>{
      if(!obj)return;
      const q=spot(obj);
      if(q)marks.push({o:obj,p:q,label,role,prime});
    };
    const field=o.field||o.id;
    if(o.kind==='galaxy'&&o.m===87)add(HOLES[1],'核心 · M87*');
    else add(o,o.id==='hubble-v1'?'哈勃变星 V1':o.gaia?'Gaia · 2016.0':o.kind==='field'?'检索坐标':o.sourceId?'Gaia · '+cycle(o):'星表坐标','info');
    if(field==='m31'){
      add(this.atlas.get('m32'),'M32');add(this.atlas.get('m110'),'M110');
    }
    const list=this.atlas.regions[field];
    if(list){
      for(const t of list){
        if(t.id===o.id)continue;
        const q=spot(t);if(!q)continue;
        dots.push({o:t,p:q});
        if(t.id==='hubble-v1')add(t,'哈勃变星 V1');
        else if(marks.length<7&&p.zoom>2)add(t,'造父变星 · '+cycle(t),'go',false);
      }
    }
  }
  mark(p,w,h){
    const {atlas}=this;
    const {map,o,key,source,marks,dots}=p;
    const add=(obj,xy,label,role='go',prime=true)=>{
      if(!obj||!xy)return;
      const pos=map(xy.x,xy.y);
      if(inFrame(pos,w,h,5))marks.push({p:pos,o:obj,label:label||obj.name,role,prime});
    };
    if(p.locating||source.remote){
      const xy=p.locating?milkyPlate(o.sourceId||o.kind==='field'?position(o.ra,o.dec):o.pos):{x:.5,y:.5};
      add(o,xy,p.locating?'星表方向':'目标坐标','info');return;
    }
    if(key===MW.id){
      for(const id of ['sgr','antares','altair','rigilkentaurus','cyg','vega','sirius','betelgeuse','lmc','smc','m31','deneb','polaris','fomalhaut','arcturus','aldebaran','procyon','canopus','spica','capella','regulus','achernar','rigel']){
        const t=atlas.get(id);
        if(t)add(t,milkyPlate(t.pos),t===HOLES[0]?'银心 · 人马座 A*':t.name);
      }
      if(atlas.n&&!this.skyPoints){
        this.skyPoints=[];
        for(let i=0;i<atlas.n;i++)if(atlas.shorts[i*14+12]<580){
          const t=atlas.star(i);
          this.skyPoints.push({o:t,...milkyPlate(t.pos)});
        }
      }
      if(this.skyPoints)for(const r of this.skyPoints){
        const pos=map(r.x,r.y);
        if(inFrame(pos,w,h))dots.push({p:pos,o:r.o,passive:true});
      }
      return;
    }
    if(o.sourceId){
      const xy=o.id==='hubble-v1'?projectPlate(source.wcs,o.ra,o.dec):o.match;
      add(o,xy,o.id==='hubble-v1'?'哈勃变星 V1':w<680?'造父变星':'Gaia · '+cycle(o),'info');
    }else if(atlas.regions[key]){
      const list=atlas.regions[key];
      for(const t of list){
        const pos=map(t.match.x,t.match.y);
        if(!inFrame(pos,w,h))continue;
        dots.push({p:pos,o:t});
        if(t.id==='hubble-v1')add(t,t.match,'哈勃变星 V1');
        if(marks.length<8&&p.zoom>1.76&&t.id!=='hubble-v1')add(t,t.match,'造父变星 · '+cycle(t),'go',false);
      }
      if(key!=='m31'&&dots.length&&!marks.length){
        const t=dots.reduce((a,b)=>Math.hypot(a.p.x-p.cx,a.p.y-p.cy)<Math.hypot(b.p.x-p.cx,b.p.y-p.cy)?a:b).o;
        add(t,t.match,'造父变星 · '+cycle(t));
      }
      if(key==='m31')for(const id of ['m32','m110']){
        const t=atlas.get(id);
        if(t){const xy=projectPlate(source.wcs,...Object.values(coords(t)));add(t,xy,t.name)}
      }
    }
    if(key==='m87-galaxy')add(HOLES[1],{x:.559,y:.5},'核心 · M87*');
    if(features[key]){
      const [x,y,title]=features[key];add(o,{x,y},title,related[key]?'detail':'info');
    }
  }
  resize(w,h){
    this.canvas.width=w;this.canvas.height=h;
  }
  draw(f){
    const {canvas,ctx}=this,p=f.plate;
    if(!p||!p.alpha||!p.dynamic&&(!p.bitmap?.naturalWidth||!p.bitmap.complete)){
      canvas.hidden=true;return false;
    }
    const {width,height,x0,y0,bitmap}=p;
    canvas.hidden=false;
    canvas.style.opacity=p.alpha;
    ctx.setTransform(canvas.width/f.w,0,0,canvas.height/f.h,0,0);
    ctx.fillStyle='#000';ctx.fillRect(0,0,f.w+1,f.h+1);
    if(p.dynamic){
      p.scope.paint(ctx,p);
      return p.alpha>=.999;
    }
    ctx.translate(p.cx,p.cy);ctx.rotate(p.angle);
    if(p.pendingField){
      const skyPos=milkyPlate(position(p.view.eye.ra,p.view.eye.dec));
      const sw=Math.max(f.w*2,f.h*3.4),sh=sw/2;
      for(let i=-1;i<=1;i++)ctx.drawImage(bitmap,sw*(i-skyPos.x),-sh*skyPos.y,sw+.45,sh);
      return p.alpha>=.999;
    }
    if(p.pendingPhoto&&!p.scope.geometry.registered){
      const ratio=p.m.w/p.m.h,side=Math.min(f.w,f.h*.87*ratio)*Math.min(1.55,p.zoom);
      const u=p.m.inField?p.o.match.x:.5,v=p.m.inField?p.o.match.y:.5;
      ctx.drawImage(bitmap,-side*u,-side*v/ratio,side,side/ratio);
      return p.alpha>=.999;
    }
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality=f.flying?'low':'high';
    const x=-width*x0,y=-height*y0;
    ctx.drawImage(bitmap,x,y,width,height);
    if(p.sky){
      const visible=Math.hypot(f.w,f.h)*.67;
      if(x>-visible)ctx.drawImage(bitmap,x-width,y,width+.35,height);
      if(x+width<visible)ctx.drawImage(bitmap,x+width-.35,y,width,height);
    }
    return p.alpha>=.999;
  }
}
