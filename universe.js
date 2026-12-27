import {Atlas,asset,blend,sub,mag,clamp,view,MW,SUN,HOLES,ORIGIN,unit} from './atlas.js';
import {Camera,innerFor} from './navigation.js';
import {stellarLayer} from './fields.js';
import {Engine,lensFade,globeRadius} from './engine.js';
import {$,message,setButton,pressed,Ruler,Panels,Overlays} from './interface.js';

const app=$('observatory'),port=$('viewport'),motion=matchMedia('(prefers-reduced-motion: reduce)');
let canvas=$('space'),engine,frame,raf=0,previous=0,time=3;
let playing=!motion.matches,orbit=false,immersive=false,activeSound=false,ready=false,dirty=true;
let fallback=false,quietTimer,resolution=1,measures=[],gotUpdate=false;
const atlas=new Atlas(),camera=new Camera(atlas);
const panels=new Panels(atlas,go,copyLink),ruler=new Ruler(camera,atlas),overlay=new Overlays(atlas,go);
const held=new Map();
const request=()=>{
  dirty=true;
  if(!raf&&!document.hidden)raf=requestAnimationFrame(tick);
};
const setHash=(o)=>{
  const url=new URL(location.href);
  url.hash=o===MW?'':encodeURIComponent(o.id);
  if(url.href===location.href)return;
  try{history.replaceState(null,'',url)}catch{}
};
function fromHash(){
  let id;
  try{id=decodeURIComponent(location.hash.slice(1))}catch{return MW}
  if(!id)return MW;
  if(id.startsWith('sim~')){
    const [,name,index]=id.split('~'),host=atlas.get(name),key=Number(index);
    if(host?.kind==='galaxy'&&Number.isInteger(key)){
      if(key===0)return innerFor(host,atlas);
      const l=Math.floor(key/10000)-1;
      if(l>=0&&l<=5)return stellarLayer(host,l).marks.find(o=>o.id===id);
    }
    return;
  }
  return atlas.get(id);
}
async function copyLink(o){
  const url=new URL(location.protocol==='file:'?'https://cogniflux.me/universe/':location.href);
  url.hash=encodeURIComponent(o.id);
  try{await navigator.clipboard.writeText(url.href);return true}
  catch{
    const t=document.createElement('textarea');t.value=url.href;t.style.position='fixed';t.style.left='-200vw';
    $('record').append(t);t.select();
    let ok=false;try{ok=document.execCommand('copy')}catch{}t.remove();return ok;
  }
}
function go(id,options={}) {
  let o=atlas.get(id);
  if(!o){message('未找到这个天体，星表可能还在载入');return}
  panels.close();hideCursor();
  if(!gotUpdate)gotUpdate=true;
  camera.go(o,{snap:motion.matches,...options});
  if(options.hash!==false)setHash(o);
  request();
}
function resetView(){
  const o=frame?.current??camera.target;
  let target=o;
  if(o.kind==='view'&&o.id==='nearby'&&camera.target.kind==='star'&&camera.target!==SUN)target=camera.target;
  go(target,{save:false});message('视角已复位',1350);
}
function back(){
  panels.close();camera.back(motion.matches);setHash(camera.target);request();
}
function zoom(delta,immediate=false) {
  hideCursor();
  camera.interrupt();
  const inner=innerFor(camera.target,atlas);
  const logSize=Math.log10(inner.size);
  if(delta<0) {
    const zone=camera.goal-logSize;
    if(zone>1.67&&zone<6.83&&camera.goal<.25)delta*=1.56;
    if(zone<.86)delta*=.55;
  }
  camera.zoomTo(camera.goal+delta,immediate||motion.matches);
  request();
}
function dimensions(){
  const w=app.clientWidth,h=app.clientHeight;
  camera.size(w,h);overlay.size(w,h);
  if(ready){
    const r=Math.min(devicePixelRatio,2.15,Math.sqrt(2550000/(w*h)))*resolution;
    engine.resize(Math.round(w*r),Math.round(h*r));
  }
  request();
}
function fps(dt){
  if(fallback||!playing||held.size||dt<.002||dt>.3||resolution<.72)return;
  measures.push(dt);
  if(measures.length>=45){
    const sorted=measures.sort((a,b)=>a-b);
    if(sorted[22]>.045&&resolution>.7){resolution*=.84;dimensions()}
    measures=[];
  }
}
function tick(ms) {
  raf=0;
  if(!ready)return;
  const dt=previous?clamp((ms-previous)/1000,.001,.1):1/60;
  const mid=!!camera.flight||camera.offset||Math.abs(camera.logSpan-camera.goal)>.00005||
    Math.abs(camera.az-camera.angles[0])+Math.abs(camera.el-camera.angles[1])+Math.abs(camera.roll-camera.angles[2])>.00005;
  const animate=(playing||orbit)&&!document.querySelector('dialog[open]');
  if(!dirty&&!animate&&!mid)return;
  if(!dirty&&!mid&&!orbit&&dt<(fallback?1/24:1/50)){
    raf=requestAnimationFrame(tick);return;
  }
  dirty=false;previous=ms;
  if(playing&&animate)time+=dt;
  frame=camera.update(dt,time,orbit&&animate,motion.matches);
  if(app.hasAttribute('data-flying')!==frame.flying)app.toggleAttribute('data-flying',frame.flying);
  if(frame.current?.simulated&&ruler.last?.id===frame.current.id)frame.current=ruler.last;
  engine.draw(frame);
  overlay.update(frame,immersive);
  ruler.update(frame);
  if(!app.classList.contains('live'))app.classList.add('live');
  if(!mid)fps(dt);
  if(animate||mid||dirty)raf=requestAnimationFrame(tick);
}
function play(value){
  playing=value;const action=value?'暂停':'播放';
  setButton($('play'),action,value?'pause':'play');$('play').dataset.tip=action+' · 空格';
  if(!value&&orbit)toggleOrbit();
  request();
}
function toggleOrbit() {
  orbit=!orbit;
  pressed($('orbit'),orbit);
  if(orbit&&!playing)play(true);
  request();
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
    if(pinch>1&&next>1)zoom(clamp(Math.log10(pinch/next)*2.05,-.33,.33),true);
    pinch=next;return;
  }
  if(!dragged&&Math.hypot(x-startX,y-startY)>4)dragged=true;
  if(dragged) {
    if(orbit)toggleOrbit();
    camera.move(x-prev.x,y-prev.y,frame&&lensFade(frame)>.12);request();
  }
});
function pointerEnd(e) {
  if(!held.has(e.pointerId))return;
  held.delete(e.pointerId);
  if(held.size===0&&!dragged&&e.type==='pointerup'&&frame) {
    const picked=overlay.pick(frame,e.clientX,e.clientY,e.pointerType==='touch'?18:11);
    if(picked)go(picked);
    else if(e.pointerType==='touch') {
      const now=performance.now();
      if(now-lastTouch<315)zoom(-.47);
      lastTouch=now;
    }
  }
  pinch=gap();
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])port.addEventListener(event,pointerEnd);
port.addEventListener('pointerleave',hideCursor);
port.addEventListener('dblclick',e=>{
  if(!e.target.closest('button')&&!camera.flight){if(immersive)leaveFull();else zoom(-.64)}
});
window.addEventListener('blur',()=>{held.clear();hideCursor()});
app.addEventListener('wheel',e=>{
  if(document.querySelector('dialog[open]'))return;
  e.preventDefault();wake();
  let delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);
  zoom(clamp(delta*(e.ctrlKey?.013:.00182),-.37,.37));
},{passive:false});
ruler.onScale=L=>{hideCursor();camera.zoomTo(L,true);request()};
ruler.onDelta=delta=>zoom(delta);
$('back').onclick=back;
$('home').onclick=()=>go(MW);
$('reset').onclick=resetView;
$('play').onclick=()=>play(!playing);
$('orbit').onclick=toggleOrbit;
$('tags').onclick=toggleLabels;
$('details').onclick=()=>panels.archive(frame?.current??MW);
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
  const img=document.createElement('canvas');
  img.width=canvas.width;img.height=canvas.height;
  const ctx=img.getContext('2d');
  engine.draw(frame);
  ctx.drawImage(canvas,0,0);
  if(!immersive)ctx.drawImage($('orbits'),0,0,img.width,img.height);
  img.toBlob(blob=>{
    if(!blob){message('保存失败，请重试');return}
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.download='UMBRA-'+frame.current.id+'.png';a.href=url;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    message('已生成观测图',1600);
  },'image/png');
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
    ' ':()=>play(!playing), 'o':toggleOrbit, 'r':resetView, 'l':toggleLabels,
    's':save,'m':toggleSound,'i':()=>$('details').click(),'h':()=>go(MW),
    'f':()=>immersive?leaveFull():enterFull(),
    'escape':()=>{if(immersive)leaveFull();else hideCursor()},
    'backspace':back,'1':()=>go(HOLES[0]),'2':()=>go(HOLES[1]),'3':()=>go(HOLES[2]),
    '+':()=>zoom(-.245), '=':()=>zoom(-.245), '-':()=>zoom(.245),
  };
  if(k.startsWith('arrow')){
    e.preventDefault();const d=Math.min(camera.w,camera.h)*.043;
    camera.move(k==='arrowleft'?-d:k==='arrowright'?d:0,k==='arrowup'?d:k==='arrowdown'?-d:0,frame&&lensFade(frame)>.14);
    request();
  }else if(keys[k]){e.preventDefault();keys[k]()}
});
window.addEventListener('resize',dimensions);
window.addEventListener('hashchange',()=>go(fromHash()??MW));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    cancelAnimationFrame(raf);raf=0;
    if(audioContext)audioContext.suspend().catch(()=>{});
  }else{
    previous=0;request();
    if(audioContext&&activeSound)audioContext.resume().catch(()=>{});
  }
});
motion.addEventListener?.('change',()=>play(!motion.matches));

function onCatalog(){
  engine?.catalogChanged();
  if($('search').open)panels.results();
  if(!gotUpdate&&location.hash){
    const obj=fromHash();
    if(obj)camera.go(obj,{snap:true,save:false});
  }
  request();
}
async function simple(){
  ready=false;fallback=true;
  const copy=canvas.cloneNode(false);
  canvas.replaceWith(copy);canvas=copy;
  const {SkyChart}=await import('./sky-chart.js');
  engine=new SkyChart(canvas,atlas);
  engine.onChange=request;
  await engine.prepare();
  message('当前浏览器使用轻量星图',3200);
}
async function main(){
  if(matchMedia('(pointer: coarse)').matches){
    $('zoomHint').textContent='双指缩放';
    $('zoomHint').parentNode.querySelector('use').setAttribute('href','#i-pinch');
  }
  dimensions();
  camera.go(fromHash()||MW,{snap:true,save:false});
  play(playing);
  const loads=Promise.allSettled([
    atlas.loadGalaxies().then(onCatalog),atlas.loadStars().then(onCatalog)
  ]);
  try{
    engine=new Engine(canvas,atlas);engine.onChange=request;engine.onError=message;
    await engine.prepare();
    canvas.addEventListener('webglcontextlost',async e=>{
      e.preventDefault();await simple();ready=true;dimensions();
    },{once:true});
  }catch(e){
    console.warn('WebGL',e);await simple();
  }
  ready=true;dimensions();request();
  const results=await loads;
  if(results.some(t=>t.status==='rejected'))message('部分星表载入失败，可刷新重试',4500);
  else if(location.hash&&!fromHash())message('未找到该天体，显示银河系');
  app.dataset.catalog=atlas.n+':'+atlas.galaxies.length;
  app.dataset.renderer=fallback?'light':'webgl2';request();
}
main().catch(e=>{console.error(e);message('观测站未能载入，请刷新页面',9000)});
