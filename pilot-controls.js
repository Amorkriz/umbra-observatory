import {D} from './planet-math.js';

const byId=id=>document.getElementById(id);
const set=(el,v)=>{if(el.textContent!==v)el.textContent=v};
const show=(el,on)=>{if(el.hidden===on)el.hidden=!on};
const icon=id=>'<svg aria-hidden="true"><use href="#i-'+id+'"/></svg>';
const glyph='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 19 12 3l10 16-10-4Z"/><path d="M12 15v6"/></svg>';
const compass=['北','东北','东','东南','南','西南','西','西北'];
const steps=[.25,.5,1,2,4,8];
const format=v=>Math.round(v).toLocaleString('zh-CN');
export const metres=v=>!Number.isFinite(v)?'—':(v<0?'−':'')+format(Math.abs(v))+' 米';
export const gridSize=m=>m>=1000?Number((m/1000).toPrecision(2))+' 公里':m>=10?Math.round(m)+' 米':+m.toPrecision(2)+' 米';
const button=(content,label,id)=>{
 const b=document.createElement('button');
 if(id)b.id=id;
 b.type='button';b.title=label;b.setAttribute('aria-label',label);b.innerHTML=content;
 return b;
};
export class FlightControls{
 constructor(parent,bar){
   const {scene,events}=parent;
   this.scene=scene;this.app=byId('observatory');
   const start=this.start=button(glyph+'<span>贴地飞行</span>','从当前中心贴地飞行 · V','flyMode');
   start.onclick=()=>{parent.close();events.fly()};
   start.hidden=true;bar.insertBefore(start,parent.glow);
   const root=this.root=document.createElement('section');
   root.className='chrome';root.id='pilot';root.hidden=true;
   root.setAttribute('aria-label','贴地飞行');
   root.innerHTML='<div id="flyHints"><span>拖动转向</span><span>滚轮升降</span><span>W A S D 移动</span><span>空格巡航</span></div>'+
    '<div id="instruments" class="glass"><div class="telemetry"><span>离地</span><strong id="agl"></strong></div>'+
    '<div class="telemetry"><span>速度</span><strong id="airspeed"></strong></div>'+
    '<div class="telemetry"><span>航向</span><strong id="azimuth"></strong></div></div>';
   const dock=root.lastElementChild;
   const play=this.play=button('', '开始巡航 · 空格','groundCruise');
   play.onclick=()=>scene.cruise();
   const rate=this.rate=button('1×','切换飞行速度','throttle');
   rate.onclick=()=>{
      const f=scene.pilot;
      if(f){f.speed=steps[(steps.indexOf(f.speed)+1)%steps.length];scene.request()}
   };
   const stop=button(icon('close'),'返回俯视 · Esc','disembark');stop.onclick=()=>scene.leave();
   dock.prepend(play,rate);dock.append(stop);
   const pad=this.pad=document.createElement('div');
   pad.id='controlPad';pad.className='chrome glass';pad.hidden=true;
   pad.setAttribute('role','group');pad.setAttribute('aria-label','按住移动或升降');
   for(const [key,name,rotation] of [['a','向左平移',90],['w','向前飞行',180],['d','向右平移',-90],['s','向后飞行',0],['e','升高',-1],['q','降低',-1]]){
     const b=button(icon(rotation===-1?key==='e'?'plus':'minus':'chevron'),name+' · '+key.toUpperCase());
     b.dataset.key=key;
     if(rotation>0||rotation===-90)b.firstElementChild.style.transform='rotate('+rotation+'deg)';
     b.oncontextmenu=e=>e.preventDefault();
     b.onpointerdown=e=>{
       if(e.button!==0||!scene.pilot)return;
       e.preventDefault();b.setPointerCapture(e.pointerId);
       this.press(key,true);
     };
     const off=()=>this.press(key,false);
     b.onlostpointercapture=b.onpointerup=b.onpointercancel=off;
     b.onclick=e=>{
       if(e.detail===0){this.press(key,true);setTimeout(off,180)}
     };
     pad.append(b);
   }
   const cross=this.cross=document.createElement('div');
   cross.id='flightAim';cross.className='chrome';cross.hidden=true;
   cross.innerHTML='<i></i>';
   cross.setAttribute('aria-hidden','true');
   this.app.append(root,pad,cross);
 }
 press(k,on){
   const f=this.scene.pilot;
   if(!f||f.leaving)return;
   if(on){
     if(k==='s'||k==='arrowdown')f.cruise=false;
     f.keys.add(k);
   }else if(f.keys.delete(k)&&['q','e','+','-'].includes(k))this.scene.changed?.();
   this.scene.request();
 }
 update(p,f){
   const flight=p?.state.flight;
   const active=!!flight;
   if(this.app.hasAttribute('data-pilot')!==active)this.app.toggleAttribute('data-pilot',active);
   const can=!!(p?.canFly&&!f.flying&&!this.scene.arc&&p.zoom>.6);
   show(this.start,can);
   if(active!==this.active){
     this.active=active;
     set(this.start.lastElementChild,active?'返回俯视':'贴地飞行');
     const title=active?'返回俯视 · Esc':'从当前中心贴地飞行 · V';
     this.start.title=title;this.start.setAttribute('aria-label',title);
     this.start.setAttribute('aria-pressed',String(active));
   }
   for(const node of [this.root,this.pad,this.cross])show(node,active);
   if(!active)return;
   const fwd=flight.cruise;
   if(this.cruising!==fwd){
     this.cruising=fwd;this.play.innerHTML=icon(fwd?'pause':'play')+'<span>'+(fwd?'暂停':'巡航')+'</span>';
     const text=(fwd?'暂停':'开始')+'巡航 · 空格';
     this.play.title=text;this.play.setAttribute('aria-label',text);
     this.play.setAttribute('aria-pressed',String(fwd));
   }
   set(this.rate,flight.speed+'×');
   const az=Math.round(360-p.roll/D)%360;
   set(byId('azimuth'),compass[Math.round(az/45)%8]+' '+String(az).padStart(3,'0')+'°');
   set(byId('agl'),metres(p.terrain?.agl??flight.alt));
   set(byId('airspeed'),format(flight.rate)+' m/s');
   for(const b of this.pad.children){
     const active=flight.keys.has(b.dataset.key);
     if(active!==b.hasAttribute('data-down'))b.toggleAttribute('data-down',active);
   }
 }
}
