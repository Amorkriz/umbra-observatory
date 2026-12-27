import {isSky,connected,roundRA,roundDec} from './archive.js';
import {layers} from './surveys.js';
import {Atlas,asset,clamp,MW,SUN,HOLES,unit} from './atlas.js';
import {Camera,innerFor} from './navigation.js';
import {Plates,related,variantOf} from './plates.js';
import {Engine} from './engine.js';
import {$,message,setButton,pressed,Ruler,Panels,Overlays,holesOnly} from './interface.js';

const app=$('observatory'),port=$('viewport'),motion=matchMedia('(prefers-reduced-motion: reduce)');
let canvas=$('space'),engine,frame,raf=0,previous=0,time=0;
let playing=false,orbit=false,immersive=false,activeSound=false,ready=false,dirty=true;
let fallback=false,quietTimer,gotUpdate=false,slideTimer,initialReady=false,toolMode='';
const atlas=new Atlas(),camera=new Camera(atlas);
const held=new Map();
const request=()=>{
  dirty=true;
  if(!raf&&!document.hidden)raf=requestAnimationFrame(tick);
};
const plates=new Plates($('plates'),atlas,request);
const panels=new Panels(atlas,go,copyLink,plates),ruler=new Ruler(camera,atlas),overlay=new Overlays(atlas,go,info,detail);
const home=holesOnly?HOLES[0]:MW;
camera.holesOnly=holesOnly;
const route=o=>plates.variants[o.id]||o.id;
plates.onSelect=(o,key)=>{
  if(playing)play(false);
  camera.go(o,{snap:true,save:false});setHash(o);
};
plates.onBand=(scope,band)=>{
  const p=plates.last;
  if(!p||p.scope!==scope)return;
  gotUpdate=true;play(false);
  const o=scope.o;
  let z=Math.max(p.zoom,1);
  const sky=scope.status();
  if(band==='original'){
    z=1;plates.dx=plates.dy=0;plates.pendingZoom=null;
  }else if(!p.dynamic&&(band==='webb'&&sky.webb||band==='hst'&&sky.hub)){
    const ratio=o.id==='m31'?.42:band==='webb'?.042:.087;
    z=Math.max(z,clamp(scope.geometry.fovX/ratio,1.45,36));
  }
  scope.select(band);
  camera.zoomTo(camera.fit(o)-Math.log10(z),true);
  setHash(o,band,10**(camera.fit(o)-camera.goal),band==='original'?null:focusOf(p));
  request();
};
function detail(o){
  const key=related[plates.last?.key];
  if(key)plates.select(o,key);else info(o);
}
function viewOptions(){
  let suffix;
  try{suffix=decodeURIComponent(location.hash.slice(1)).split('@')[1]}catch{}
  if(!suffix||!connected())return {};
  const [band,z,a,b]=suffix.split(',');
  if(!['auto','webb','hst','survey','original','hstPhoto',...Object.keys(layers)].includes(band))return {};
  const focus=a&&b&&+a>=0&&+a<360&&Math.abs(+b)<=90?{ra:+a,dec:+b}:null;
  return {band,magnify:Number.isFinite(+z)?clamp(+z,1,4000):1,focus};
}
function targetOptions(o,options){
  if(!isSky(o)||!connected())return {};
  const {band,magnify}=options;
  if(band&&!plates.telescope)plates.preset={id:o.id,choice:band,focus:options.focus};
  return magnify?{L:camera.fit(o)-Math.log10(Math.max(1,magnify))}:{};
}
function focusOf(p){
  return p?.view&&(Math.abs(plates.dx)>1e-9||Math.abs(plates.dy)>1e-9)?p.view.eye:null;
}
function address(o,band,mag,focus){
  const id=encodeURIComponent(route(o));
  const pos=focus?','+roundRA(focus.ra)+','+roundDec(focus.dec):'';
  return id+(isSky(o)&&band?'@'+band+','+Number(Math.max(1,mag||1).toFixed(4))+pos:'');
}
const setHash=(o,band,mag,focus)=>{
  const url=new URL(location.href);
  url.hash=o===MW?'':address(o,band,mag,focus);
  if(url.href===location.href)return;
  try{history.replaceState(null,'',url)}catch{}
};
function fromHash(){
  let id;
  try{id=decodeURIComponent(location.hash.slice(1))}catch{return home}
  id=id.split('@')[0];
  if(!id)return home;
  // Old generated star links resolve only to their real catalogued host.
  if(id.startsWith('sim~'))return atlas.get(id.split('~')[1]);
  if(Object.hasOwn(variantOf,id)){
    const root=variantOf[id];
    plates.variants[root]=id;
    return atlas.get(root);
  }
  return atlas.get(id);
}
async function copyLink(o){
  const url=new URL(location.protocol==='file:'?'https://cogniflux.me/universe/':location.href);
  const p=plates.last?.o===o?plates.last:null;
  url.hash=address(o,p?.view?p.scope.choice:null,p?.zoom,focusOf(p));
  try{await navigator.clipboard.writeText(url.href);return true}
  catch{
    const t=document.createElement('textarea');t.value=url.href;t.style.position='fixed';t.style.left='-200vw';
    $('record').append(t);t.select();
    let ok=false;try{ok=document.execCommand('copy')}catch{}t.remove();return ok;
  }
}

function info(o){play(false);hideCursor();panels.archive(o)}
function go(id,options={}) {
  const o=atlas.get(id);
  if(o&&!options.preserveVariant)delete plates.variants[o.id];
  if(!o){message('未找到这个天体，星表可能还在载入');return}
  if(holesOnly&&o.kind!=='hole'){location.href='./index.html#'+encodeURIComponent(route(o));return}
  panels.close();hideCursor();
  if(!options.slide&&playing)play(false);
  if(orbit)toggleOrbit();
  const last=plates.last,historyTip=camera.history.at(-1);
  const saved=last?.view&&last.o===camera.target?{id:last.o.id,choice:last.scope.choice,focus:focusOf(last)}:null;
  gotUpdate=true;plates.reset();plates.preload(o);
  plates.preset=null;
  const opts=targetOptions(o,options);
  camera.go(o,{snap:motion.matches||holesOnly,...opts,...options});
  const entry=camera.history.at(-1);
  if(entry&&entry!==historyTip&&saved&&entry.o===last.o)entry.sky=saved;
  if(options.hash!==false)setHash(o,options.band,options.magnify,options.focus);
  request();
}
function resetView(){
  const o=frame?.current??camera.target;
  if(frame?.plate?.alpha>.49){go(frame.plate.o,{save:false,snap:true,preserveVariant:true})}
  else go(o,{save:false});
  message('视角已复位',1200);
}
function back(){
  panels.close();play(false);plates.reset();hideCursor();gotUpdate=true;
  if(orbit)toggleOrbit();
  if(holesOnly&&!camera.history.length){location.href='./index.html#'+camera.target.id;return}
  const saved=camera.history.at(-1)?.sky;
  plates.preset=saved||null;
  camera.back(motion.matches||holesOnly);
  setHash(camera.target,saved?.choice,10**(camera.fit(camera.target)-camera.goal),saved?.focus);request();
}
let locationTimer;
function recordView(){
  if(!plates.last?.scope)return;
  clearTimeout(locationTimer);
  const previous=plates.last.scope;
  locationTimer=setTimeout(()=>{
    const p=plates.last;
    if(!p||p.scope!==previous||p.o!==camera.target||camera.flight||held.size)return;
    const mag=10**(camera.fit(p.o)-camera.goal);
    setHash(p.o,p.view&&mag>=1?previous.choice:undefined,mag,focusOf(p));
  },590);
}
function zoom(delta,immediate=false,x,y,precise=false) {
  hideCursor();gotUpdate=true;
  if(playing)play(false);
  camera.interrupt();
  if(plates.last){
    if(!precise)delta*=plates.last.sky?.85:.56;
    plates.zoomPoint(x,y);
  }else if(camera.goal<.25&&camera.goal-camera.min>2.8)delta*=1.38;
  camera.zoomTo(camera.goal+delta,immediate||motion.matches);
  recordView();request();
}
function move(dx,dy){
  gotUpdate=true;if(playing)play(false);
  if(!plates.move(dx,dy))camera.move(dx,dy);else recordView();
  request();
}
function dimensions(){
  const w=app.clientWidth,h=app.clientHeight;
  camera.size(w,h);overlay.size(w,h);
  if(ready){
    const r=Math.min(devicePixelRatio,2.1,Math.sqrt(3500000/(w*h)));
    const dims=[Math.round(w*r),Math.round(h*r)];
    engine.resize(...dims);plates.resize(...dims);
  }
  request();
}
function tick(ms) {
  raf=0;
  if(!ready)return;
  const dt=previous?clamp((ms-previous)/1000,.001,.1):1/60;
  const mid=!!camera.flight||camera.offset||Math.abs(camera.logSpan-camera.goal)>.00005||
    Math.abs(camera.az-camera.angles[0])+Math.abs(camera.el-camera.angles[1])+Math.abs(camera.roll-camera.angles[2])>.00005;
  const animate=orbit&&!document.querySelector('dialog[open]');
  if(!dirty&&!animate&&!mid)return;
  dirty=false;previous=ms;time+=dt;
  if(animate&&plates.last?.sky)plates.move(-dt*18,0);
  frame=camera.update(dt,time,animate&&!plates.last,motion.matches);
  frame.plate=plates.frame(frame);
  if(app.hasAttribute('data-flying')!==frame.flying)app.toggleAttribute('data-flying',frame.flying);
  const mode=plates.last?.sky&&plates.last.o===MW?'pan':plates.last?'info':'orbit';
  if(toolMode!==mode){
    toolMode=mode;
    if(mode==='info'&&orbit)toggleOrbit();
    const label=mode==='pan'?'沿银河漫游':mode==='info'?'观测档案':'自动环绕';
    setButton($('orbit'),label,mode==='info'?'info':'orbit');
    $('orbit').dataset.tip=label+' · O';
  }
  const covered=plates.draw(frame);
  if(!covered)engine.draw(frame);
  ruler.update(frame);panels.update(frame);overlay.update(frame,immersive);
  if(!app.classList.contains('live'))app.classList.add('live');
  if((animate||mid||dirty)&&!raf)raf=requestAnimationFrame(tick);
}
const tour=holesOnly?['sgr','m87','cyg']:['milky-way','saturn','pluto','earth','moon','jupiter','mars','sun','sirius','betelgeuse','m31','hubble-v1','m51','m104','m87-galaxy','m87','sgr'];
function play(value){
  clearInterval(slideTimer);playing=value;
  const action=value?'暂停影像轮播':'播放精选影像';
  setButton($('play'),action,value?'pause':'play');$('play').dataset.tip=action+' · 空格';pressed($('play'),value);
  if(value){
    if(orbit)toggleOrbit();
    message('精选观测影像 · 每 9 秒切换');
    slideTimer=setInterval(()=>{
      if(document.hidden||held.size||document.querySelector('dialog[open]'))return;
      const target=tour[(tour.indexOf(camera.target.id)+1)%tour.length];
      go(target,{save:false,slide:true,snap:true});
    },9000);
  }
  request();
}
function toggleOrbit(){
  orbit=!orbit;pressed($('orbit'),orbit);
  if(orbit&&playing)play(false);
  request();
}
function orbitTool(){
  if(toolMode==='info')info(frame.current);
  else toggleOrbit();
}

function toggleLabels() {
  overlay.visible=!overlay.visible;
  pressed($('tags'),overlay.visible);request();
}
function hideCursor(){
  $('cursor').hidden=true;port.style.cursor='';
}
function hover(x,y){
  if(!frame||held.size||immersive||camera.flight||document.querySelector('dialog[open]'))return hideCursor();
  const o=overlay.pick(frame,x,y,10);
  const ui=$('cursor');
  if(!o)return hideCursor();
  ui.textContent=o.name;ui.hidden=false;port.style.cursor='pointer';
  ui.style.left=clamp(x+14,5,frame.w-ui.offsetWidth-12)+'px';
  ui.style.top=Math.max(y-36,8)+'px';
}
let pinch=0,dragged=false,startX,startY,hoverToken=0,lastTouch=0;
function gap(){const [a,b]=[...held.values()];return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0}
port.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.target.closest('.pin'))return;
  hideCursor();wake();
  port.setPointerCapture(e.pointerId);
  if(!held.size){startX=e.clientX;startY=e.clientY;dragged=false}
  held.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(held.size>1){pinch=gap();dragged=true}
});
port.addEventListener('pointermove',e=>{
  const prev=held.get(e.pointerId);
  if(!prev) {
    if(e.pointerType==='mouse'&&e.target===port&&!held.size){
      cancelAnimationFrame(hoverToken);hoverToken=requestAnimationFrame(()=>hover(e.clientX,e.clientY));
    }else hideCursor();
    return;
  }
  const x=e.clientX,y=e.clientY;
  held.set(e.pointerId,{x,y});
  if(held.size>=2){
    const next=gap();
    if(pinch>1&&next>1){
      const [a,b]=[...held.values()];
      zoom(clamp(Math.log10(pinch/next)*(plates.last?1:2.05),-.33,.33),true,(a.x+b.x)/2,(a.y+b.y)/2,true);
    }
    pinch=next;return;
  }
  if(!dragged&&Math.hypot(x-startX,y-startY)>4)dragged=true;
  if(dragged) {
    if(orbit)toggleOrbit();
    move(x-prev.x,y-prev.y);
  }
});
function pointerEnd(e) {
  if(!held.has(e.pointerId))return;
  held.delete(e.pointerId);
  if(!held.size&&dragged)recordView();
  if(held.size===0&&!dragged&&e.type==='pointerup'&&frame) {
    const picked=overlay.pick(frame,e.clientX,e.clientY,e.pointerType==='touch'?18:11);
    if(picked?.detail)detail(picked.detail);
    else if(picked?.info)info(picked.info);
    else if(picked)go(picked);
    else if(e.pointerType==='touch') {
      const now=performance.now();
      if(now-lastTouch<315)zoom(-.47,false,e.clientX,e.clientY);
      lastTouch=now;
    }
  }
  pinch=gap();
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])port.addEventListener(event,pointerEnd);
port.addEventListener('pointerleave',hideCursor);
port.addEventListener('dblclick',e=>{
  if(!e.target.closest('button')&&!camera.flight){zoom(-.51,false,e.clientX,e.clientY)}
});
window.addEventListener('blur',()=>{held.clear();hideCursor()});
app.addEventListener('wheel',e=>{
  if(document.querySelector('dialog[open]'))return;
  e.preventDefault();wake();
  if(e.deltaY<0&&!camera.flight){
    const mark=e.target.closest('.pin');
    // Zoom straight to an explicitly hovered catalogue target. Empty sky
    // and the current object keep continuous, cursor-anchored zoom.
    const near=mark?.skyTarget||(!$('cursor').hidden&&port.contains(e.target)&&!e.ctrlKey?
      overlay.pick(frame,e.clientX,e.clientY,7):null);
    if(near&&isSky(near)&&near.id!==camera.target.id&&
       (mark||$('cursor').textContent===near.name)){
      go(near,{band:'auto',magnify:near.kind==='field'?1:1.55});return;
    }
  }
  let delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);
  zoom(clamp(delta*(e.ctrlKey?.013:.00182),-.37,.37),false,e.clientX,e.clientY);
},{passive:false});
ruler.onScale=L=>{gotUpdate=true;if(playing)play(false);plates.pendingZoom=null;hideCursor();camera.zoomTo(L,true);recordView();request()};
ruler.onDelta=delta=>zoom(delta);
$('back').onclick=back;
$('home').onclick=()=>go(MW,{snap:camera.target===MW});
$('reset').onclick=resetView;
$('play').onclick=()=>play(!playing);
$('orbit').onclick=orbitTool;
$('tags').onclick=toggleLabels;
$('details').onclick=()=>info(frame?.current??home);
app.addEventListener('click',e=>{
  const item=e.target.closest('[data-go]');
  if(!item)return;
  const id=item.dataset.go;
  if(id==='sun'&&item.parentElement.id==='levels')go(innerFor(camera.target,atlas));
  else go(id);
});
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('close',()=>{previous=0;request()}));

function wake(){
  clearTimeout(quietTimer);app.classList.remove('quiet');
  if(immersive)quietTimer=setTimeout(()=>app.classList.add('quiet'),2450);
}
function fullMode(v){
  immersive=v;app.classList.toggle('immersive',v);$('leave').hidden=!v;
  document.activeElement?.blur();wake();dimensions();
}
async function enterFull(){
  fullMode(true);
  try{
    if(app.requestFullscreen)await app.requestFullscreen({navigationUI:'hide'});
    else if(app.webkitRequestFullscreen)app.webkitRequestFullscreen();
  }catch{}
}
function leaveFull(){
  fullMode(false);
  if(document.fullscreenElement)document.exitFullscreen()?.catch(()=>{});
  else if(document.webkitFullscreenElement)document.webkitExitFullscreen();
}
$('full').onclick=enterFull;$('leave').onclick=leaveFull;
for(let e of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(e,()=>{
  if(immersive&&!document.fullscreenElement&&!document.webkitFullscreenElement)fullMode(false);
});
for(let e of ['pointerdown','pointermove'])window.addEventListener(e,wake,{passive:true});
function save(){
  if(!ready||!frame)return;
  const img=document.createElement('canvas'),p=frame.plate,subject=frame.current;
  img.width=canvas.width;img.height=canvas.height;
  const ctx=img.getContext('2d');
  engine.draw(frame);
  ctx.drawImage(canvas,0,0);
  if(p?.alpha&&!$('plates').hidden){
    ctx.globalAlpha=p.alpha;ctx.drawImage($('plates'),0,0);ctx.globalAlpha=1;
  }
  if(!immersive)ctx.drawImage($('orbits'),0,0,img.width,img.height);
  const scale=img.width/frame.w;
  ctx.scale(scale,scale);
  const {w,h}=frame;
  const width=w-38;
  if((p?.locating||p?.source.remote)&&p.marks.length){
    const pos=p.marks[0].p;
    ctx.beginPath();ctx.arc(pos.x,pos.y,11,0,2*Math.PI);ctx.strokeStyle='#ffe1ab';ctx.lineWidth=1.2;ctx.stroke();
  }
  const caption=p?.alpha>.49?[p.source.instrument,p.source.mode,p.source.date,p.source.fullCredit||p.source.credit].filter(Boolean).join(' · '):'HYG · OpenNGC · LVDB · Gaia DR3 · JPL Horizons · 2MRS · SDSS DR16Q';
  const text=caption+'   /   github.com/Amorkriz/umbra-observatory';
  const lines=[''];ctx.font='12px sans-serif';
  for(const word of text.split(' ')){
    const i=lines.length-1,next=lines[i]+' '+word;
    if(ctx.measureText(next).width>width)lines.push(word);else lines[i]=next.trimStart();
  }
  const top=h-20-lines.length*17,gr=ctx.createLinearGradient(0,top-68,0,h);
  gr.addColorStop(0,'#0000');gr.addColorStop(.6,'#000c');gr.addColorStop(1,'#000e');
  ctx.fillStyle=gr;ctx.fillRect(0,top-68,w,h);
  ctx.fillStyle='#fff';ctx.font='500 16px sans-serif';
  ctx.fillText('UMBRA  /  '+subject.name+(p?.locating?' · 全天图定位':''),19,top-5,width);
  ctx.font='12px sans-serif';ctx.fillStyle='#d4dbe8';
  lines.forEach((line,i)=>ctx.fillText(line,19,top+17*(i+1),width));
  try{img.toBlob(blob=>{
    if(!blob){message('保存失败，请重试');return}
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.download='UMBRA-'+subject.id+'.png';a.href=url;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    message('观测图已保存，含资料署名',1600);
  },'image/png')}catch{message('请从观测来源打开原图')}
}
$('capture').onclick=save;
/* Sound is opt-in. Decode once for a gapless loop and short gain ramps. */
let audioContext,player,volume,soundLoading=false,silentTimer;
async function toggleSound(){
  if(soundLoading)return;
  const next=!activeSound;
  soundLoading=true;
  clearTimeout(silentTimer);
  try{
    if(!audioContext)audioContext=new (window.AudioContext||window.webkitAudioContext)();
    if(next)await audioContext.resume();
    if(!player){
      $('sound').setAttribute('aria-busy','true');
      const result=await fetch(asset('atmosphere.mp3'));
      if(!result.ok)throw new Error('ambient track unavailable');
      const buffer=await audioContext.decodeAudioData(await result.arrayBuffer());
      volume=audioContext.createGain();volume.gain.value=0;
      player=audioContext.createBufferSource();player.loop=true;player.buffer=buffer;
      player.connect(volume);volume.connect(audioContext.destination);player.start(0);
    }
    volume.gain.cancelScheduledValues(audioContext.currentTime);
    volume.gain.setTargetAtTime(next?.82:0,audioContext.currentTime,next?.32:.065);
    if(!next)silentTimer=setTimeout(()=>audioContext.suspend().catch(()=>{}),420);
    activeSound=next;
    pressed($('sound'),next);setButton($('sound'),next?'关闭环境音':'开启环境音');
    if(document.hidden)audioContext.suspend().catch(()=>{});
  }catch{message('环境音加载失败，请稍后重试')}
  finally{soundLoading=false;$('sound').removeAttribute('aria-busy')}
}
$('sound').onclick=toggleSound;


window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]'))return;
  const k=e.key.toLowerCase();
  if(e.target===$('ruler')&&k.startsWith('arrow'))return;
  const keys={
    '/':()=>panels.search(), '?':()=>$('guide').showModal(),
    ' ':()=>play(!playing), 'o':orbitTool, 'r':resetView, 'l':toggleLabels,
    's':save,'m':toggleSound,'i':()=>$('details').click(),'h':()=>go(MW),
    'f':()=>immersive?leaveFull():enterFull(),
    'escape':()=>{if(immersive)leaveFull();else hideCursor()},
    'backspace':back,'1':()=>go(HOLES[0]),'2':()=>go(HOLES[1]),'3':()=>go(HOLES[2]),
    '+':()=>zoom(-.245), '=':()=>zoom(-.245), '-':()=>zoom(.245),
  };
  if(k.startsWith('arrow')){
    e.preventDefault();const d=Math.min(camera.w,camera.h)*.043;
    move(k==='arrowleft'?-d:k==='arrowright'?d:0,k==='arrowup'?d:k==='arrowdown'?-d:0);
    request();
  }else if(keys[k]){e.preventDefault();keys[k]()}
});
window.addEventListener('resize',dimensions);
window.addEventListener('hashchange',()=>{
  const o=fromHash();
  if(o)go(o,{preserveVariant:true,...viewOptions()});else if(initialReady)message('星表里没有这个编号');
  else gotUpdate=false;
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    cancelAnimationFrame(raf);raf=0;
    if(audioContext)audioContext.suspend().catch(()=>{});
  }else{
    previous=0;request();
    if(audioContext&&activeSound)audioContext.resume().catch(()=>{});
  }
});
motion.addEventListener?.('change',()=>play(false));
window.addEventListener('online',()=>{plates.reset();panels.last=null;request()});
window.addEventListener('offline',()=>{plates.reset();panels.last=null;request()});

function onCatalog(){
  engine?.catalogChanged();
  if($('search').open)panels.results();
  if(!gotUpdate&&location.hash){
    const obj=fromHash();
    if(obj&&(!holesOnly||obj.kind==='hole')&&(!obj.match||obj.host)){
      if(camera.target.id!==obj.id||obj.match&&obj.host&&!camera.target.host){
        plates.reset();camera.go(obj,{snap:true,save:false,...targetOptions(obj,viewOptions())});
      }
    }
  }
  request();
}
async function simple(){
  ready=false;fallback=true;
  const copy=canvas.cloneNode(false);
  canvas.replaceWith(copy);canvas=copy;
  engine=new Engine(canvas,atlas,true);
  await engine.prepare();
  app.dataset.renderer='light';
}
async function main(){
  if(matchMedia('(pointer: coarse)').matches){
    $('zoomHint').textContent='双指缩放';
    $('zoomHint').parentNode.querySelector('use').setAttribute('href','#i-pinch');
  }
  dimensions();
  const chosen=fromHash();
  const start=chosen&&(!holesOnly||chosen.kind==='hole')?chosen:home;
  camera.go(start,{snap:true,save:false,...targetOptions(start,viewOptions())});
  if(!location.hash||chosen)plates.preload(camera.target);
  play(false);
  atlas.galaxyLoad=atlas.loadGalaxies().then(onCatalog);
  const loads=Promise.allSettled([
    atlas.galaxyLoad,atlas.loadStars().then(onCatalog),
    atlas.loadVariables().then(onCatalog),atlas.loadSurvey('twomrs').then(onCatalog),atlas.loadSurvey('qsos').then(onCatalog)
  ]);
  try{
    engine=new Engine(canvas,atlas);fallback=!!engine.light;
    await engine.prepare();
    canvas.addEventListener('webglcontextlost',async e=>{
      e.preventDefault();await simple();ready=true;dimensions();
    },{once:true});
  }catch(e){
    console.warn('WebGL',e);await simple();
  }
  ready=true;dimensions();request();
  const results=await loads;initialReady=true;
  if(results.some(t=>t.status==='rejected'))message('部分星表载入失败，可刷新重试',4500);
  else if(location.hash.startsWith('#sim~')){
    message('旧链接没有对应的星表记录，已返回所属星系',3600);setHash(camera.target);
  }else if(location.hash&&!fromHash())message('未找到该天体，已返回起点');
  app.dataset.catalog=atlas.n+':'+atlas.galaxies.length;
  app.dataset.surveys=[atlas.variables.length,atlas.twomrs?.n,atlas.qsos?.n].join(':');
  app.dataset.renderer=fallback?'light':'webgl2';request();
}
main().catch(e=>{console.error(e);message('观测站未能载入，请刷新页面',9000)});
