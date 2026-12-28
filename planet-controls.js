import {FlightControls,gridSize,metres} from './pilot-controls.js';
import {terrainSites} from './terrain.js';
import {bodies} from './planet-data.js';
import {connected} from './archive.js';
import {attitude,labelLocation,labelKm} from './planet-math.js';
const $=s=>document.getElementById(s);
const el=(type,cls,t)=>{
 const n=document.createElement(type);n.className=cls||'';
 if(t)n.textContent=t;
 return n;
};
const anchor=(text,url)=>{
 const a=el('a','',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
};
const btn=(title,action,id)=>{
 const b=el('button','',title);b.type='button';b.onclick=action;if(id)b.id=id;return b;
};
const status=(n,bool)=>{if(n.getAttribute('aria-pressed')!==String(bool))n.setAttribute('aria-pressed',String(bool))};
const set=(n,t)=>{if(n.textContent!==t)n.textContent=t};
export class PlanetTools{
 constructor(scene,events){
   this.scene=scene;this.events=events;
   const byId=(name,cls,text)=>{const node=el('div',cls,text);node.id=name;return node};
   const info=this.info=byId('geo');
   this.coord=el('span');this.scale=el('i');this.size=el('span');
   info.append(this.coord,this.scale,this.size);info.hidden=true;
   $('readout').append(info);
   const holder=this.holder=byId('globeTools');
   holder.hidden=true;
   const bar=byId('globeModes','glass');
   bar.setAttribute('role','group');bar.setAttribute('aria-label','选择星球视角');
   const menu=this.menu=byId('landMenu','glass');
   menu.setAttribute('role','group');menu.setAttribute('aria-label','选择近景');menu.hidden=true;
   this.sphere=btn('球面',()=>this.choose('surface'),'sphereMode');
   this.sphere.title='在星球上拖动环绕';
   this.photo=btn('实拍',()=>this.choose('photo'),'photoMode');
   this.photo.title='查看探测器拍摄的原图';
   this.more=btn('地标',()=>this.toggle(),'landmarks');this.more.setAttribute('aria-controls','landMenu');
   this.more.setAttribute('aria-expanded','false');
   this.glow=btn('光照',()=>this.light(),'lightMode');this.glow.title='切换立体光照与均匀照明';
   this.glow.setAttribute('aria-label','切换球面光照');
   this.glow.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><path fill="currentColor" stroke="none" d="M12 4.5a7.5 7.5 0 1 1 0 15Z"/><path d="M12 1v1m0 20v1M1 12h1m20 0h1M4 4l1 1m14 14 1 1M4 20l1-1M19 5l1-1"/></svg>';
   this.slope=btn('斜看地形',()=>{this.close();this.events.tilt()},'reliefMode');
   this.slope.title='斜看当前位置的实测高程 · T';this.slope.hidden=true;
   this.elevation=byId('elevation');this.elevation.hidden=true;
   this.place=el('span');this.pitch=el('span');this.survey=el('a');
   this.survey.target='_blank';this.survey.rel='noopener noreferrer';
   this.elevation.append(this.place,this.pitch,this.survey);
   bar.append(this.sphere,this.photo,this.more,this.slope,this.glow);
   this.flight=new FlightControls(this,bar);
   this.line=byId('landingLine');this.hint=el('span');
   this.again=btn('重试',()=>{this.scene.tiles.retry();this.scene.stream.retry();this.scene.regions.retry();if(this.scene.current?.demError||this.scene.current?.demPartial&&!this.scene.current?.field?.error){const g=this.scene.current;this.scene.relief.maps.delete(g.zone);if(!g.zone?.dynamic){if(g.state.pitch)this.scene.relief.load(g.zone);else this.events.tilt()}}this.scene.preload(this.body)});
   this.line.append(this.hint,this.again);
   holder.append(bar,this.elevation,this.line,menu);
   $('origin').insertBefore(holder,$('variants'));
   this.credit=byId('mapCredit');this.credit.hidden=true;
   this.credit.append(anchor('Sentinel-2 cloudless','https://s2maps.eu'),' by ',anchor('EOX IT Services GmbH','https://maps.eox.at/'),
     ' · Contains modified Copernicus Sentinel data 2016 & 2017 · ',anchor('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/'));
   $('origin').append(this.credit);
   document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!holder.contains(e.target))this.close()},true);
   document.addEventListener('keydown',e=>{if(!menu.hidden&&e.key==='Escape'){e.stopImmediatePropagation();this.close();this.more.focus()}},true);
 }
 close(){this.menu.hidden=true;this.more.setAttribute('aria-expanded','false')}
 choose(mode){
   this.close();
   if((mode==='photo')===!this.scene.enabled(this.body))return;
   this.events.change(this.body,mode);
 }
 light(){
   this.close();
   const p=this.scene.current;if(!p)return;
   p.state.full=!p.state.full;this.scene.request();
   this.events.message(p.state.full?'均匀照明 · 关闭轮廓与地形光照':'立体光照 · 用于显示球面形状');
 }
 toggle(){
   if(!this.menu.hidden){this.close();return}
   const o=this.body,b=bodies[o.id];
   const menu=this.menu;
   menu.replaceChildren();
   const row=(name,hint,action,spot)=>{
     const group=el('div','placeRow'),n=btn(name,()=>{this.close();action()});
     n.append(el('span','',hint));group.append(n);
     if(spot&&terrainSites.has(spot.id)&&this.scene.relief.enabled){
       const oblique=btn('斜看',()=>{this.close();this.events.visit(spot,true)});
       oblique.className='oblique';oblique.setAttribute('aria-label','斜看'+name);oblique.dataset.model=spot.id;
       group.append(oblique);
     }
     menu.append(group);
   };
   row('全球视角','复位',this.events.reset);
   if(['earth','moon','mars'].includes(o.id))row('自选坐标','经度，纬度',()=>this.events.coordinates(o));
   for(const s of b.spots){
     const scale=Math.min(this.scene.limit(o,s),s.zoom);
     row(s.name,Number(scale.toFixed(1))+'×',()=>this.events.visit(s),s);
   }
   if(o.id==='earth')row('云层叠加',this.scene.state(o).showCloud?'开':'关',()=>{
     const t=this.scene.state(o);t.showCloud=!t.showCloud;this.scene.request();
     if(t.showCloud&&this.scene.current?.zoom>3)this.events.message('拉远至全球视角显示云层');
   });
   if(o.id==='pluto'||o.id==='saturn')row(o.id==='pluto'?'冰原边缘':'卡西尼环缝','实拍',()=>this.events.closeup(o));
   row('影像与署名','资料',()=>this.events.info(o));
   menu.hidden=false;this.more.setAttribute('aria-expanded','true');
 }
 update(f){
   const p=f.plate,display=p&&p.o.kind==='planet'&&p.alpha>.49&&(!f.flying||f.travelling);
   const g=display?p.surface:null;
   if(!display&&!this.body)return;
   if(!display||this.body!==p.o){this.close();this.body=display?p.o:null}
   const active=!!g;
   this.flight.update(g,f);
   if(this.holder.hidden===!!display)this.holder.hidden=!display;
   if(this.info.hidden===active)this.info.hidden=!active;
   const app=$('observatory');
   if(app.hasAttribute('data-globe')!==active)app.toggleAttribute('data-globe',active);
   if(this.credit.hidden===!!g?.hasEOX)this.credit.hidden=!g?.hasEOX;
   const terrain=!!(g?.state.pitch||g?.state.flight);
   if(app.hasAttribute('data-relief')!==terrain)app.toggleAttribute('data-relief',terrain);
   if(app.hasAttribute('data-ground')!==(g?.zoom>1.61))app.toggleAttribute('data-ground',g?.zoom>1.61);
   const turn=!!(g&&(this.scene.isDown||this.scene.rotor));
   if(app.hasAttribute('data-turning')!==turn)app.toggleAttribute('data-turning',turn);
   if(!active){
     if(this.layer)delete app.dataset.surfaceLayer;
     this.layer='';this.close();this.slope.hidden=this.elevation.hidden=true;
   }
   if(!display)return;
   status(this.sphere,active);status(this.photo,!active);
   if(this.more.hidden===active)this.more.hidden=this.glow.hidden=this.line.hidden=!active;
   if(!active)return;
   const def=g.def;
   const body=def.id;
   const available=!!g.zone&&!f.flying&&!this.scene.arc&&!g.state.flight;
   if(this.slope.hidden===available)this.slope.hidden=!available;
   const showDEM=!!(g.field&&g.field.source||terrain&&available);
   if(this.elevation.hidden===showDEM)this.elevation.hidden=!showDEM;
   if(available){
     const z=g.zone;
     status(this.slope,terrain);set(this.slope,terrain?'回到俯视':'斜看地形');
     if(!g.field&&this.activeZone!==z){
       this.activeZone=z;
       set(this.place,def.spots.find(s=>s.id===z.id)?.name||'局部地形');
       set(this.survey,z.source);this.survey.href=z.link;this.survey.title='查看高程来源 · '+z.credit;
     }
     if(!g.field)set(this.pitch,g.terrain?'倾角 '+Math.round(g.terrain.angle*180/Math.PI)+'°':'');
   }
   if(g.field?.source){
     const h=g.field,z=h.source;
     this.activeZone=null;
     set(this.place,'高程 '+metres(h.value));
     set(this.pitch,(g.terrain&&!g.state.flight?'倾角 '+Math.round(g.terrain.angle*180/Math.PI)+'° · ':'')+'网格约 '+gridSize(h.step));
     if(this.sourceURL!==z.link||this.survey.textContent!==z.source){
       this.sourceURL=z.link;set(this.survey,z.source);this.survey.href=z.link;
       this.survey.title=(z.datum?z.datum+' · ':'')+z.credit;
     }
   }
   set($('dragHint'),terrain?'左右环绕':'拖动环绕');
   set($('clickHint'),terrain?'上下调角度':g.canFly&&g.zoom>.6?'右键飞到此处':'双击放大');
   const where=g.live?.id||'base';
   if(this.layer!==where||app.dataset.surfaceLayer!==where){
     this.layer=where;app.dataset.surfaceLayer=where;
   }
   set(this.more,def.graphic&&body!=='earth'?'视角':'地标');
   status(this.glow,g.state.full);
   const scale=g.mpp*(f.narrow?36:72);
   const power=10**Math.floor(Math.log10(scale));
   const size=(scale/power>=5?5:scale/power>=2?2:1)*power;
   set(this.coord,labelLocation(...g.center,g.zoom>=100?4:g.zoom>=8?2:1));
   this.scale.style.width=(size/g.mpp).toFixed(1)+'px';
   set(this.size,labelKm(size/1000));
   const busy=this.scene.tiles.busy||g.reading||g.demReading||g.field?.busy,issue=g.demError||g.demPartial||g.partial||def.rings&&this.scene.ringFailed||this.scene.tiles.issue||g.regionalError&&!g.live,limited=!!def.clip||body==='pluto'||body==='venus'||body==='jupiter';
   const missing=def.clip&&(g.center[1]<def.clip[0]||g.center[1]>def.clip[1])||
      body==='pluto'&&g.center[1]<-56||body==='jupiter'&&Math.abs(g.center[1])>85;
   const offline=!connected();
   const shade=g.state.full?'均匀照明':'展示光照';
   let note=missing?'此处缺少观测 · 网纹标示':issue&&!busy?'部分图块不可用，保留已有影像':
     busy?'正在读取局部影像…':p.state==='loading'?'正在读取全球拼图…':p.state==='error'?'高清底图暂不可用':
     offline?(g.live?'离线近景 · ':'离线拼图 · ')+shade:g.live?g.live.family==='nac'||['change4','tycho','curiosity','hirise'].includes(where)?'局部正射影像':where==='ctx'?'灰度地表 · 轨道拼图':'按位置加载 · '+shade:
     def.rings?'旅行者 2 号环剖面 · '+shade:limited?'网纹为缺测区域 · '+shade:
     body==='earth'&&g.cloud>.1?'多时相云图 · '+shade:body==='moon'||body==='mars'?'放大查看地貌 · '+shade:'观测拼图 · '+shade;
   const cap=this.scene.limit(g.o);
   if(g.zoom>=cap*.999&&!busy&&!missing&&!issue)note=offline?'已到离线影像上限':'已到本图缩放上限';
   if(def.rings&&this.scene.ringFailed)note='星环数据暂不可用';
   else if(g.demPartial||g.partial)note='保留实测预览 · 高清数据暂不可用';
   else if(g.demReading)note='正在读取高程…';
   else if(g.demError)note='高程暂不可用，保留俯视影像';
   else if(g.previewDEM||g.previewRegion)note=terrain?'实测地形 · 正在加载高清细节…':'正在加载高清影像…';
   else if(terrain)note=issue?'部分影像暂不可用':g.terrain?'实测高程 · '+(f.narrow?'左右环绕，上下调角度':g.state.full?'均匀照明':'展示光照'):'正在调整视角…';
   else if(available&&g.zoom>8&&!busy&&!issue)note='可斜看实测地形 · '+shade;
   if(g.field){
     if(g.field.error&&!offline)note='在线高程不可用 · 沿用实测底图';
     else if(g.field.busy&&!g.field.ready)note='正在读取高程…';
     else if(g.state.flight){
       note=offline?g.field.cached?'离线 · 已保留缓存地形':'离线实测地形 · 拖动转向':g.field.busy||this.scene.tiles.busy||g.reading?'沿航向加载影像与高程…':
         issue?'部分图块不可用 · 保留底图':f.narrow?'拖动转向 · 双指升降':'拖动转向 · Q 降低 · E 升高';
     }else if(!terrain&&!busy&&!issue)note=offline?'离线实测地形 · 可贴地飞行':g.zoom>=cap*.999?'继续放大可进入贴地飞行':f.narrow?'双指缩放 · 可贴地飞行':'右键飞往指针位置 · V';
     else if(terrain&&!busy&&!issue)note='实测地形 · 拖动调整视角';
   }else if(g.canFly&&g.zoom>.69&&!g.state.flight&&!busy&&!issue)note=f.narrow?'双指缩放 · 拖动选择飞行起点':'在星球上右键或按 V 飞往指针位置';
   set(this.hint,note);this.again.hidden=!!(busy&&!g.demPartial&&!g.partial||!issue&&p.state!=='error');
   if(!this.menu.hidden&&(f.flying||!active))this.close();
   const bearing=attitude(g,def)[2];
   $('reset').style.setProperty('--north',bearing.toFixed(2)+'deg');
 }
}
