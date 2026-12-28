import {pointOnGround} from './ground-flight.js';
import {sampleField} from './ground-stream.js';
import {metres} from './pilot-controls.js';
import {labelLocation} from './planet-math.js';
import {PlanetView,surfaceLink} from './planet-view.js';
import {PlanetCPU} from './planet-cpu.js';
import {PlanetTools} from './planet-controls.js';
import {bodies,EOXcredit} from './planet-data.js';
import {Exploration} from './exploration.js';
import {panBy} from './focus.js';
import {asAction,canDive,preparePanorama,openField} from './picking.js';
import {EARTH} from './passage.js';
import {isSky,connected,roundRA,roundDec} from './archive.js';
import {layers} from './surveys.js';
import {Atlas,asset,clamp,blend,MW,SUN,HOLES,unit,view} from './atlas.js';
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
let globeCPU;
function softwareGlobe(p){
  globeCPU??=new PlanetCPU();
  globeCPU.draw(p,engine.ctx||plates.ctx,!engine.ctx);
}
const planets=plates.planets=new PlanetView(camera,request);
camera.surfaceLimit=o=>planets.limit(o);
const planetTools=new PlanetTools(planets,{change:choosePlanetMode,visit:visitPlace,reset:resetView,info,message,
  fly:flySurface,
  coordinates:o=>{
    const g=planets.current;if(!g)return;
    if(planets.pilot?.cruise)planets.cruise();
    panels.search('planet');
    const q=$('q'),prefix=o.name+' ';
    q.value=prefix+g.center.map(v=>+v.toFixed(6)).join(', ');
    panels.results();q.setSelectionRange(prefix.length,q.value.length);
    message('先输入经度，再输入纬度。西经和南纬用负数。',3800);
  },
  tilt:()=>{stopRide();if(playing)play(false);if(orbit)toggleOrbit();planets.tilt()},
  closeup:o=>{choosePlanetMode(o,'photo',related[o.id])}});
plates.onImage=(key,image,preview)=>engine?.photos?.warm(key,image,preview);
const panels=new Panels(atlas,go,copyLink,plates),ruler=new Ruler(camera,atlas),overlay=new Overlays(atlas,go,info,detail);
const explore=new Exploration({app,port,camera,plates,overlay,atlas,motion,request,zoom,
  view:()=>frame,renderers:()=>({engine,canvas}),takeControl,address:(o)=>setHash(o),notice:message,
  restoreAddress:hash=>{
    const url=new URL(location.href);url.hash=hash;
    if(url.href!==location.href)try{history.replaceState(null,'',url)}catch{}
  }});
overlay.onEnter=hit=>{
  if(hit?.role==='land'){visitPlace(hit.spot);return}
  if(!holesOnly&&explore.enter(hit))return;
  if(hit?.o)go(hit.o);
};
function takeControl(){
  planets.cancel();
  const home=leg||startingTrip()?'#travel~'+Number(frame.scope.toFixed(6)):location.hash;
  hideCursor();panels.close();gotUpdate=true;clearTimeout(locationTimer);trailPending=false;
  if(playing)play(false);
  if(orbit)toggleOrbit();
  stopRide();followUp=false;camera.interrupt();
  camera.velocity=0;camera.goal=camera.logSpan;previous=0;
  return home;
}
const home=holesOnly?HOLES[0]:MW;
camera.holesOnly=holesOnly;
const route=o=>plates.variants[o.id]||o.id;
plates.onSelect=(o,key)=>{
  if(playing)play(false);
  planets.flat=o.id;camera.go(o,{snap:true,save:false});setHash(o);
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
function choosePlanetMode(o,mode,key){
  planets.cancel();hideCursor();stopRide();if(orbit)toggleOrbit();if(playing)play(false);
  if(mode==='photo')planets.flat=o.id;else planets.flat=null;
  delete plates.variants[o.id];
  if(key&&key!==o.id)plates.variants[o.id]=key;
  plates.reset();panels.last=null;
  camera.go(o,{snap:true,save:false});plates.preload(o);
  setHash(o);request();
}
function visitPlace(spot,terrain=false){
  if(!spot||!planets.current)return;
  stopRide();hideCursor();if(orbit)toggleOrbit();if(playing)play(false);
  explore.burst=explore.rewind=null;clearTimeout(locationTimer);trailPending=false;
  planets.travel(spot,false,terrain);
}
function flySurface(x,y){
  if(!planets.current?.canFly||camera.flight)return;
  stopRide();hideCursor();gotUpdate=true;
  if(playing)play(false);if(orbit)toggleOrbit();
  explore.burst=explore.rewind=null;clearTimeout(locationTimer);trailPending=false;
  if(!planets.fly(x,y))message('请把指针放到可见地表上',1500);
}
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
  if(o===EARTH&&location.hash.startsWith('#travel~')&&options.restorePath){
    const L=Number(location.hash.slice(8));
    if(Number.isFinite(L))return {L:L+Math.log10(Math.max(1,1.12/camera.ratio))};
  }
  if(o.kind==='planet'){
    const suffix=options.restorePath?location.hash.split('@')[1]:'';
    const config=options.restorePath&&plates.variants[o.id]&&plates.variants[o.id]!==o.id?
      {photo:true}:surfaceLink(bodies[o.id],suffix);
    const L=planets.start(o,config);
    return Number.isFinite(L)?{L}:{};
  }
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
  if(planets.flat===o.id&&id===o.id)return id+'@photo';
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
  if(!holesOnly&&/^#travel~-?\d{1,2}(\.\d{1,6})?$/.test(location.hash))return EARTH;
  if(startingTrip())return view('universe');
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
  url.hash=p?.surface?planets.address(o,p.zoom):!camera.plane&&!camera.skyChart&&camera.homePath&&frame?.current===o&&Math.abs(camera.fit(o)-frame.L)>.00015?
    'travel~'+Number(frame.scope.toFixed(6)):address(o,p?.view?p.scope.choice:null,p?.zoom,focusOf(p));
  try{await navigator.clipboard.writeText(url.href);return true}
  catch{
    const t=document.createElement('textarea');t.value=url.href;t.style.position='fixed';t.style.left='-200vw';
    $('record').append(t);t.select();
    let ok=false;try{ok=document.execCommand('copy')}catch{}t.remove();return ok;
  }
}

function info(o){play(false);hideCursor();panels.archive(o)}
// The transport controls the same camera as the wheel and distance ruler.
// No video, slide timer, or list of scene changes is involved.
let leg=null,travelRate=1,tripLabel='',followUp=false;
const travelButton=$('cruise'),pace=$('pace');
const startingTrip=()=>!holesOnly&&/^#(journey|flight)$/.test(location.hash);
const atEarth=()=>!camera.plane&&camera.homePath&&camera.logSpan<camera.fit(EARTH)+.055;
function stopRide(){
  if(!leg)return;
  leg=null;followUp=false;camera.interrupt();previous=0;
  app.removeAttribute('data-journey');
}
function prepareCamera(){
  if(!camera.route||camera.plane)return;
  plates.prepareRoute(innerFor(camera.target),camera.scope(camera.logSpan),camera.scope(camera.goal));
}
function startRide(whole=false,fromStart=false){
  if(holesOnly)return;
  const outward=whole?camera.logSpan<camera.max-.005:!!camera.plane||!camera.homePath||atEarth();
  const through=outward&&(whole||camera.plane||!camera.homePath);
  const o=outward?view('universe'):EARTH;
  go(o,{hash:false,snap:false,auto:true,save:!fromStart});
  leg={outward,through,paused:false,fromStart,wait:!outward&&camera.logSpan>9.4&&!atlas.qsos&&!engine?.hasPreview&&!initialReady};
  if(leg.wait&&camera.flight)camera.flight.paused=true;
  if(fromStart||outward&&through){
    if(!startingTrip())history.replaceState(null,'','#journey');
  }else setHash(o);
  previous=0;refreshTransport();request();
}
function pauseRide(value){
  if(!leg)return;
  leg.paused=value;
  if(camera.flight)camera.flight.paused=!!(leg.paused||leg.wait);
  previous=0;refreshTransport();request();
}
function toggleRide(){
  if(leg)pauseRide(!leg.paused);
  else startRide();
}
function refreshTransport(){
  if(!travelButton)return;
  if(leg?.wait&&(engine?.hasPreview||atlas.qsos||initialReady)){
    leg.wait=false;
    if(camera.flight)camera.flight.paused=leg.paused;
    previous=0;
  }
  const link=leg?null:explore.branch;
  const parent=link?.origin.name;
  const returning=camera.flight?.sign<0||explore.rewind;
  const label=leg?leg.paused?'继续飞行':leg.wait?'星图载入中':'暂停飞行':
    link?returning?'重新飞入':parent?.length<=5?'返回'+parent:'返回上一层':
    !camera.homePath||camera.plane?'宇宙飞行':atEarth()?'飞回宇宙':'地球导览';
  const state=leg?(leg.paused?'paused':leg.outward?'outward':'inward'):'';
  const key=label+state+(parent||'');
  if(key===tripLabel)return;
  tripLabel=key;
  if(leg)app.dataset.journey=state;
  else app.removeAttribute('data-journey');
  pace.hidden=!leg;
  const hint=leg?.wait?'点击暂停，星图就绪后可继续':!leg&&(!camera.homePath||camera.plane)?'从宇宙远景飞至地球':label;
  travelButton.title=link?(returning?'向内滚动，重新飞入':'向外滚动，返回'+parent+' · Backspace'):hint+' · G';
  travelButton.querySelector('span').textContent=label;
  setButton(travelButton,label,leg&&!leg.paused?'pause':link&&!returning?'back':'play');
}
function finishLeg(){
  if(!leg||camera.flight)return;
  if(leg.through){
    leg=null;followUp=true;request();return;
  }
  leg=null;trailPending=false;setHash(camera.target);refreshTransport();
}
if(travelButton){
  travelButton.onclick=()=>{
    if(!explore.branch||leg)toggleRide();
    else if(explore.rewind){explore.rewind=null;request()}
    else if(camera.flight?.sign<0)explore.steer(1,0);
    else explore.back();
  };
  pace.onclick=()=>{
    travelRate=({1:1.5,1.5:2,2:.5,.5:1})[travelRate];
    pace.textContent=travelRate+'×';pace.setAttribute('aria-label','飞行速度 '+travelRate+' 倍，点击切换');
  };
  $('wholeTrip').onclick=()=>startRide(true);
}

function go(id,options={}) {
  const spot=id?.spot,o=atlas.get(spot?id.body:id);
  planets.cancel();clearTimeout(locationTimer);
  if(spot&&o===planets.current?.o&&!camera.flight&&planets.current.zoom>=.95){
    panels.close();visitPlace(spot);return;
  }
  if(o&&!options.preserveVariant)delete plates.variants[o.id];
  if(!o){message('未找到这个天体，星表可能还在载入');return}
  if(holesOnly&&o.kind!=='hole'){location.href='./index.html#'+encodeURIComponent(route(o))+(spot?'@'+spot.id:'');return}
  explore.clear();stopRide();followUp=false;trailPending=false;
  panels.close();hideCursor();
  if(!options.slide&&playing)play(false);
  if(orbit)toggleOrbit();
  const last=plates.last,historyTip=camera.history.at(-1);
  const saved=last?.view&&last.o===camera.target?{id:last.o.id,choice:last.scope.choice,focus:focusOf(last)}:null;
  gotUpdate=true;
  const carry=last&&camera.route&&!options.snap&&(last.sky||last.limb);
  if(carry)plates.recenter();else plates.reset();
  plates.preset=null;
  const opts=targetOptions(o,options);
  if(spot)planets.destination={o,spot};
  plates.preload(o);
  camera.go(o,{snap:motion.matches||holesOnly,...opts,...options});
  explore.trim();prepareCamera();
  const entry=camera.history.at(-1);
  if(entry&&entry!==historyTip&&saved&&entry.o===last.o)entry.sky=saved;
  if(options.hash!==false)setHash(o,options.band,options.magnify,options.focus);
  request();
}
function resetView(){
  const o=frame?.current??camera.target;
  if(frame?.plate?.surface){
    stopRide();if(orbit)toggleOrbit();if(playing)play(false);
    hideCursor();planets.travel(null,true);explore.rewind=null;
    message('视角已复位',1000);return;
  }
  if(frame?.plate?.alpha>.49){go(frame.plate.o,{save:false,snap:true,preserveVariant:true})}
  else go(o,{save:false});
  message('视角已复位',1200);
}
function back(){
  if(planets.pilot){planets.leave();return}
  planets.cancel();
  if(!holesOnly&&explore.back())return;
  explore.clear();
  stopRide();trailPending=false;panels.close();play(false);plates.reset();hideCursor();gotUpdate=true;
  if(orbit)toggleOrbit();
  if(holesOnly&&!camera.history.length){location.href='./index.html#'+camera.target.id;return}
  const saved=camera.history.at(-1)?.sky;
  plates.preset=saved||null;
  camera.back(motion.matches||holesOnly);explore.trim();prepareCamera();
  setHash(camera.target,saved?.choice,10**(camera.fit(camera.target)-camera.goal),saved?.focus);request();
}
let locationTimer,trailPending=false;
planets.changed=()=>{if(!camera.flight&&!planets.arc)recordView()};
function rememberSurface(){
  const p=planets.current;
  if(!p||camera.flight||held.size||leg||orbit||p.zoom<.999)return;
  if(planets.arc||planets.rotor||Math.abs(camera.goal-camera.logSpan)>.00006){
    locationTimer=setTimeout(rememberSurface,190);return;
  }
  const hash='#'+planets.address(p.o,p.zoom);
  if(hash!==location.hash)try{history.replaceState(null,'',hash)}catch{}
}
function rememberScale(){
  if(!trailPending||camera.plane||!camera.homePath||!frame||camera.flight||held.size||leg||
    Math.abs(camera.logSpan-camera.goal)>.00006)return;
  trailPending=false;
  const current=frame.current;
  if(current&&Math.abs(camera.fit(current)-frame.L)<.00015)setHash(current);
  else{
    const value='#travel~'+Number(frame.scope.toFixed(6));
    if(location.hash!==value)history.replaceState(null,'',value);
  }
}
function recordView(){
  if(planets.current&&camera.goal<=camera.fit(planets.current.o)+.0005){
    clearTimeout(locationTimer);trailPending=false;locationTimer=setTimeout(rememberSurface,390);return;
  }
  if(camera.homePath&&!camera.plane&&!camera.skyChart&&!explore.branch){
    clearTimeout(locationTimer);trailPending=true;
    locationTimer=setTimeout(rememberScale,265);
    return;
  }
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
let landingUntil=0;
function zoom(delta,direct=false,x,y,precise=false) {
  if(planets.pilot){planets.changeHeight(delta);return}
  planets.destination=null;
  hideCursor();gotUpdate=true;
  if(playing)play(false);
  stopRide();camera.interrupt();
  if(orbit)toggleOrbit();
  const near=camera.logSpan-camera.fit(innerFor(camera.target));
  if(planets.current&&planets.current.zoom>.42&&!camera.plane){
    planets.anchor(x,y);
    if(!precise)delta*=1.075;
  }else if(camera.route&&!camera.plane){
    // Gradual changes to sensitivity at planetary and panorama scales.
    const galaxy=camera.logSpan-camera.fit(MW);
    const focused=blend(1.32,.04,near);
    const mid=blend(1.28,.14,galaxy)*blend(-1.51,-.3,galaxy);
    const gain=precise?1.97-.97*focused-.89*mid:1.19-.63*focused-.35*mid;
    delta*=gain;
    if(plates.last?.limb&&near<.35||plates.last?.sky&&Math.abs(galaxy)<.8||
       plates.last&&!plates.last.sky&&!plates.last.limb)plates.zoomPoint(x,y);
    else plates.pendingZoom=null;
  }else if(plates.last){
    if(!precise)delta*=plates.last.sky?.85:.56;
    plates.zoomPoint(x,y);
  }else if(precise)delta*=2.05;
  else if(camera.goal<.25&&camera.goal-camera.min>2.8)delta*=1.38;
  if((camera.goal-camera.logSpan)*delta<0)camera.goal=camera.logSpan;
  const limit=precise?.63:1.53;
  let to=clamp(camera.goal+delta,camera.logSpan-limit,camera.logSpan+limit);
  // A burst of wheel input should first reveal the whole planet. A new
  // gesture can keep travelling into the native EPIC image.
  if(!camera.plane&&camera.homePath&&delta<0&&!precise){
    const earth=camera.fit(EARTH),now=performance.now();
    if(to<earth&&camera.goal>earth+.005)landingUntil=now+330;
    if(to<earth&&now<landingUntil)to=earth;
  }else landingUntil=0;
  if(camera.skyChart)to=Math.max(to,camera.fit(MW)-1.35);
  if(explore.branch&&delta>0)to=Math.min(to,explore.branch.to.L);
  camera.zoomTo(to,motion.matches,precise?'pinch':'wheel');
  if(camera.route&&!camera.plane&&!explore.branch)plates.prepareRoute(innerFor(camera.target),camera.scope(camera.logSpan),camera.scope(to)+Math.sign(delta)*1.26);
  recordView();request();
}
function move(dx,dy,pan=false,x,y){
  if(camera.flight?.link)return;
  explore.burst=explore.pending=null;
  stopRide();camera.interrupt();gotUpdate=true;if(playing)play(false);
  if(planets.pan(dx,dy,x,y,Number.isFinite(x+y)))recordView();
  else if(plates.move(dx,dy))recordView();
  else if(pan&&!holesOnly&&frame&&(!explore.branch||explore.branch.subject.kind==='view'))panBy(camera,frame,dx,dy);
  else camera.move(dx,dy);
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
  if(followUp){followUp=false;startRide(false,true)}
  refreshTransport();
  const interval=previous?(ms-previous)/1000:0;
  const dt=interval>0&&interval<.27?clamp(interval,.001,.054):1/60;
  if(leg&&camera.flight)camera.flight.paused=!!(leg.wait||leg.paused||document.querySelector('dialog[open]'));
  const mid=camera.flight?!camera.flight.paused:camera.offset||Math.abs(camera.logSpan-camera.goal)>.00005||
    Math.abs(camera.az-camera.angles[0])+Math.abs(camera.el-camera.angles[1])+Math.abs(camera.roll-camera.angles[2])>.00005;
  const animate=orbit&&!document.querySelector('dialog[open]');
  if(!dirty&&!animate&&!mid){previous=0;return}
  dirty=false;previous=ms;time+=dt;
  if(animate&&plates.last?.sky)plates.move(-dt*18,0);
  if(!document.querySelector('dialog[open]'))planets.before(dt,motion.matches,animate);
  frame=camera.update(leg?dt*travelRate:dt,time,animate&&!plates.last,motion.matches);
  frame.reduced=motion.matches;
  frame.inertia=frame.route&&!frame.flying&&frame.changing&&Math.abs(camera.logSpan-camera.goal)>.006;
  explore.update(frame);
  planets.relief.gpu=!!engine.gl&&!engine.noGlobe;
  frame.plate=plates.frame(frame);
  if(!frame.plate?.surface)planets.inactive();
  else if(planets.destination&&!camera.flight&&planets.destination.o===frame.plate.o){
    const {spot}=planets.destination;planets.destination=null;visitPlace(spot);
  }
  finishLeg();refreshTransport();
  if(app.hasAttribute('data-inertia')!==frame.inertia)app.toggleAttribute('data-inertia',frame.inertia);
  if(app.hasAttribute('data-flying')!==frame.flying)app.toggleAttribute('data-flying',frame.flying);
  const mode=plates.last?.surface?'globe':plates.last?.sky&&plates.last.o===MW?'pan':plates.last?'info':'orbit';
  if(toolMode!==mode){
    toolMode=mode;
    if(mode==='info'&&orbit)toggleOrbit();
    const label=mode==='globe'?'自动环绕星球':mode==='pan'?'沿银河漫游':mode==='info'?'观测档案':'自动环绕';
    setButton($('orbit'),label,mode==='info'?'info':'orbit');
    $('orbit').dataset.tip=label+' · O';
  }
  frame.texture=!frame.plate?.surface&&!!engine.photos?.choose(frame.plate,!!frame.free);
  explore.draw(frame,engine.photos);
  if((frame.texture||frame.plate?.surface)&&!plates.canvas.hidden)plates.hide();
  const covered=!frame.texture&&!frame.plate?.surface&&plates.draw(frame);
  if(!covered){engine.surfaceFallback=softwareGlobe;engine.draw(frame);if(engine.refining)request()}
  overlay.preview=engine.previewData;
  ruler.update(frame);panels.update(frame);planetTools.update(frame);overlay.update(frame,immersive);
  if(trailPending&&!frame.changing)rememberScale();
  if(!app.classList.contains('live'))app.classList.add('live');
  if(document.documentElement.hasAttribute('data-far')&&(engine.hasPreview||initialReady||atlas.qsos)){
    document.documentElement.removeAttribute('data-far');
  }
  if((animate||mid||dirty)&&!raf)raf=requestAnimationFrame(tick);
}
const tour=holesOnly?['sgr','m87','cyg']:['milky-way','saturn','pluto','earth','moon','jupiter','mars','sun','sirius','betelgeuse','m31','hubble-v1','m51','m104','m87-galaxy','m87','sgr'];
function play(value){
  clearInterval(slideTimer);playing=value;
  const action=value?'暂停影像轮播':'播放精选影像';
  setButton($('play'),action,value?'pause':'play');$('play').dataset.tip=action+' · 空格';pressed($('play'),value);
  if(value){
    stopRide();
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
  stopRide();orbit=!orbit;pressed($('orbit'),orbit);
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
  if($('aim'))$('aim').hidden=true;
}
let mouseGround;
function hover(x,y,mark){
  if(!frame||held.size||immersive||camera.flight||document.querySelector('dialog[open]'))return hideCursor();
  const g=planets.current,ui=$('cursor'),aim=$('aim');
  if(planets.pilot)return hideCursor();
  if(g?.canFly&&!mark&&!planets.arc&&g.zoom>.64){
    const point=pointOnGround(g,x,y);
    if(point){
      mouseGround={x,y,id:g.o.id};
      const h=g.field&&sampleField(g.field,...point);
      if(g.zoom>=6){
        if(aim)aim.hidden=true;
        ui.textContent=labelLocation(...point,g.zoom>=120?4:2)+(h?' · '+metres(h.v):'')+' · 右键飞行';
        ui.hidden=false;port.style.cursor='crosshair';
        ui.style.left=clamp(x+14,5,Math.max(5,frame.w-ui.offsetWidth-12))+'px';
        ui.style.top=Math.max(y-40,8)+'px';return;
      }
    }else mouseGround=null;
  }else if(g?.canFly&&mark)mouseGround={x,y,id:g.o.id};
  const hit=mark?.hit||overlay.hit(frame,x,y,8)||openField(frame,x,y),o=hit?.o;
  if(!o&&!hit?.wait)return hideCursor();
  const land=hit?.role==='land';
  const dive=!holesOnly&&(canDive(hit,frame)||hit.wait);
  if(aim){
    aim.hidden=!dive||!!mark;
    if(!aim.hidden)aim.style.transform='translate3d('+hit.p.x+'px,'+hit.p.y+'px,0)';
  }
  ui.textContent=land?'点击查看近景':hit.wait?'正在匹配星表':o.key==='ESO sky'&&dive?'滚轮查看此处巡天图':(mark&&dive?'':o.name)+(dive?(mark?'滚轮飞入':'　·　滚轮飞入'):'');
  ui.hidden=!!mark&&!dive&&!land;port.style.cursor='pointer';
  ui.style.left=clamp(x+14,5,Math.max(5,frame.w-ui.offsetWidth-12))+'px';
  ui.style.top=Math.max(y-(mark?47:39),8)+'px';
}
let limitTime=0;
function pointZoom(delta,x,y,opt){
  if(planets.pilot){planets.changeHeight(delta*(opt.precise?1:.87));return}
  const p=planets.current;
  const atLimit=p?.canFly&&!planets.arc&&!camera.flight&&p.zoom>7&&p.zoom>=planets.limit(p.o)*.999;
  if(atLimit&&delta<0&&pointOnGround(p,x,y)){
    const now=performance.now(),last=limitTime;limitTime=now;
    if(last&&now-last>170||delta<-.05&&!last){flySurface(x,y);return}
  }else limitTime=0;
  if(planets.current&&planets.arc)planets.cancel();
  if(planets.current&&delta<0&&opt.mark?.hit?.role==='land'){
    const point=opt.mark.hit.p;x=point.x;y=point.y;
  }
  if(holesOnly)zoom(delta,false,x,y,opt.precise);
  else explore.wheel(delta,x,y,opt);
}
let downMark=null,multitouch=false,touchAim=null;
let pinch=0,dragged=false,startX,startY,hoverToken=0,lastTouch=0;
function gap(){const [a,b]=[...held.values()];return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0}
port.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.target.closest('.pin')&&e.pointerType!=='touch'&&!planets.current)return;
  planets.destination=null;hideCursor();wake();
  port.setPointerCapture(e.pointerId);
  if(!held.size){
    planets.down();
    startX=e.clientX;startY=e.clientY;dragged=multitouch=false;
    if(e.pointerType==='touch')explore.burst=null;
    downMark=e.target.closest('.pin')?.hit;
  }
  held.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(held.size===2){
    pinch=gap();dragged=multitouch=true;explore.burst=null;
    // Browsers deliver one pointermove per finger. Use their original
    // midpoint for the pick so a close pair (M31 / M32) cannot swap.
    const [a,b]=[...held.values()],x=(a.x+b.x)/2,y=(a.y+b.y)/2;
    touchAim={x,y,mark:document.elementFromPoint(x,y)?.closest('.pin')};
  }
});
port.addEventListener('pointermove',e=>{
  const prev=held.get(e.pointerId);
  if(!prev) {
    if(e.pointerType==='mouse'&&!held.size){
      cancelAnimationFrame(hoverToken);hoverToken=requestAnimationFrame(()=>hover(e.clientX,e.clientY,e.target.closest('.pin')));
    }else hideCursor();
    return;
  }
  const x=e.clientX,y=e.clientY;
  held.set(e.pointerId,{x,y});
  if(held.size>=2){
    const next=gap();
    if(pinch>1&&next>1){
      const {x,y,mark}=touchAim;
      pointZoom(clamp(Math.log10(pinch/next),-.33,.33),x,y,{precise:true,touch:true,mark});
    }
    pinch=next;return;
  }
  if(multitouch)return;
  if(!dragged&&Math.hypot(x-startX,y-startY)>4)dragged=true;
  if(dragged) {
    if(orbit)toggleOrbit();
    move(x-prev.x,y-prev.y,e.shiftKey,x,y);
  }
});
function pointerEnd(e) {
  if(!held.has(e.pointerId))return;
  held.delete(e.pointerId);
  if(!held.size)planets.up(motion.matches);
  if(!held.size&&dragged&&!camera.flight&&!explore.burst?.landed)recordView();
  if(held.size===0&&!dragged&&e.type==='pointerup'&&frame) {
    if(leg){pauseRide(!leg.paused);return}
    if(camera.flight?.link)return;
    const h=downMark||overlay.hit(frame,e.clientX,e.clientY,e.pointerType==='touch'?16:9);
    const picked=asAction(h);
    if(h?.role==='land')visitPlace(h.spot);
    else if(picked?.detail)detail(picked.detail);
    else if(picked?.info)info(picked.info);
    else if(picked||h?.wait)overlay.onEnter(h);
    else if(e.pointerType==='touch') {
      const now=performance.now();
      if(now-lastTouch<315)pointZoom(-.47,e.clientX,e.clientY,{touch:true});
      lastTouch=now;
    }
  }
  pinch=gap();
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])port.addEventListener(event,pointerEnd);
port.addEventListener('pointerleave',()=>{mouseGround=null;hideCursor()});
port.addEventListener('contextmenu',e=>{
  if(!planets.current?.canFly||planets.pilot||camera.flight||e.target.closest('button'))return;
  if(!pointOnGround(planets.current,e.clientX,e.clientY))return;
  e.preventDefault();flySurface(e.clientX,e.clientY);
});
port.addEventListener('dblclick',e=>{
  if(e.shiftKey&&planets.current?.canFly&&!planets.pilot){flySurface(e.clientX,e.clientY);return}
  if(!e.target.closest('button')&&!camera.flight){pointZoom(-.51,e.clientX,e.clientY,{})}
});
function releaseControls(){
  mouseGround=null;held.clear();planets.up(true);hideCursor();
  if(planets.pilot){
    planets.pilot.keys.clear();planets.pilot.cruise=false;
    planets.changed();request();
  }
}
window.addEventListener('blur',releaseControls);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseControls();else request()});
window.addEventListener('keyup',e=>{
  if(planets.pilot)planetTools.flight.press(e.key==='='?'+':e.key.toLowerCase(),false);
});
app.addEventListener('wheel',e=>{
  if(document.querySelector('dialog[open]'))return;
  if(e.target.closest('#landMenu'))return;
  e.preventDefault();wake();
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);
  const amount=clamp(delta*(e.ctrlKey?.0055:.00182),-.33,.33);
  pointZoom(amount,e.clientX,e.clientY,{precise:e.ctrlKey,mark:e.target.closest('.pin'),manual:e.shiftKey,chart:port.contains(e.target)});
},{passive:false});
ruler.onUniverse=()=>go('universe');
ruler.onSystem=()=>go('solar-system');
ruler.onScale=(L,step)=>{
  planets.cancel();
  gotUpdate=true;stopRide();if(playing)play(false);if(orbit)toggleOrbit();
  explore.clear();camera.interrupt();camera.plane=null;camera.skyChart=false;camera.offset=null;
  plates.pendingZoom=null;hideCursor();camera.zoomTo(L,motion.matches,'scrub');
  prepareCamera();recordView();request();
};
ruler.onDelta=delta=>explore.step(delta);
$('back').onclick=back;
$('home').onclick=()=>go(MW);
$('reset').onclick=resetView;
$('play').onclick=()=>play(!playing);
$('orbit').onclick=orbitTool;
$('tags').onclick=toggleLabels;
$('details').onclick=()=>info(frame?.current??home);
app.addEventListener('click',e=>{
  const item=e.target.closest('[data-go]');
  if(!item)return;
  const id=item.dataset.go;
  if(item.dataset.place){
    const spot=bodies[id]?.spots.find(s=>s.id===item.dataset.place);
    if(spot){go({body:atlas.get(id),spot});return}
  }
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
  const terrain=p?.surface?.terrain;
  const attributions=[caption];
  if(p?.surface?.hasEOX&&p.surface.live?.id!=='earth')attributions.push(EOXcredit);
  if(p?.surface?.hasEOX)attributions.push('CC BY 4.0 · https://maps.eox.at/');
  const heightSource=p?.surface?.field?.source||terrain?.z;
  if(heightSource)attributions.push('高程 '+heightSource.source,heightSource.credit);
  const text=attributions.join(' · ')+'   /   github.com/Amorkriz/umbra-observatory';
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
  if(k==='v'&&planets.current?.canFly){
    e.preventDefault();
    if(!e.repeat){
      const m=mouseGround?.id===planets.current.o.id?mouseGround:null;
      flySurface(m?.x,m?.y);
    }
    return;
  }
  if(planets.pilot){
    const cmd=k==='='?'+':k;
    if(['w','a','s','d','e','q','arrowup','arrowleft','arrowdown','arrowright','shift','-','+'].includes(cmd)){
      e.preventDefault();planetTools.flight.press(cmd,true);return;
    }
    if([' ','escape','t','backspace','o'].includes(k)){
      e.preventDefault();
      if(!e.repeat){if(k===' '||k==='o')planets.cruise();else planets.leave()}
      return;
    }
  }
  if(e.target===$('ruler')&&k.startsWith('arrow'))return;
  if(!holesOnly&&(k==='g'||leg&&k===' '&&e.target!==pace)){e.preventDefault();toggleRide();return}
  if(planets.current?.zone&&(k==='t'||k==='escape'&&planets.current.state.pitch)){
    e.preventDefault();planetTools.events.tilt();return;
  }
  if(planets.arc&&k==='escape'){planets.cancel();recordView();request();return}
  if(camera.flight?.link&&k==='escape'){e.preventDefault();explore.back();return}
  if(leg&&k==='escape'){e.preventDefault();stopRide();recordView();request();return}
  const keys={
    '/':()=>panels.search(), '?':()=>$('guide').showModal(),
    ' ':()=>play(!playing), 'o':orbitTool, 'r':resetView, 'l':toggleLabels,
    's':save,'m':toggleSound,'i':()=>$('details').click(),'h':()=>go(MW),
    'f':()=>immersive?leaveFull():enterFull(),
    'escape':()=>{if(immersive)leaveFull();else hideCursor()},
    'backspace':back,'1':()=>go(HOLES[0]),'2':()=>go(HOLES[1]),'3':()=>go(HOLES[2]),
    '+':()=>explore.step(-.245), '=':()=>explore.step(-.245), '-':()=>explore.step(.245),
  };
  if(k.startsWith('arrow')){
    e.preventDefault();const d=Math.min(camera.w,camera.h)*.043;
    move(k==='arrowleft'?-d:k==='arrowright'?d:0,k==='arrowup'?d:k==='arrowdown'?-d:0);
    request();
  }else if(keys[k]){e.preventDefault();keys[k]()}
});
window.addEventListener('resize',dimensions);
window.addEventListener('hashchange',()=>{
  if(startingTrip()){startRide(true);return}
  const o=fromHash();
  if(o)go(o,{preserveVariant:true,...viewOptions(),restorePath:true,hash:false});else if(initialReady)message('星表里没有这个编号');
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
motion.addEventListener?.('change',()=>{play(false);if(leg&&motion.matches)pauseRide(true)});
window.addEventListener('online',()=>{plates.reset();panels.last=null;request()});
window.addEventListener('offline',()=>{plates.reset();panels.last=null;request()});

function onCatalog(){
  engine?.catalogChanged();explore.loaded();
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
    $('zoomHint').textContent=holesOnly?'双指缩放':'对准双指放大';
    $('zoomHint').parentNode.querySelector('use').setAttribute('href','#i-pinch');
  }
  dimensions();
  const chosen=fromHash();
  const start=chosen&&(!holesOnly||chosen.kind==='hole')?chosen:home;
  camera.go(start,{snap:true,save:false,...targetOptions(start,{...viewOptions(),restorePath:true})});
  const firstPlate=(!location.hash||chosen)&&plates.preload(camera.target);
  play(false);
  const deep=chosen?.id==='universe',cinema=startingTrip()&&!motion.matches;
  let firstPass;
  if(document.documentElement.hasAttribute('data-far')){
    firstPass=atlas.fetch('flight.bin').then(buffer=>{
      engine?.preview(buffer);previous=0;request();return true;
    }).catch(()=>false);
  }
  // A cold flight needs the two waypoints before its large distance tables.
  // On a slow link, use the verified first-pass points for these early frames.
  // Any manual action or a preview failure releases the queue immediately.
  if(deep){plates.preload(EARTH);plates.preload(MW)}
  else if(location.hash.startsWith('#travel~'))prepareCamera();
  if(cinema)startRide(false,true);
  refreshTransport();
  let queue=Promise.resolve();
  if(planets.enabled(start)&&firstPlate?.done&&location.protocol!=='file:'){
    // Large catalogue tables are useful on departure, not at the foot
    // of a mountain. Never delay search, a new link or a flight back out.
    queue=new Promise(resolve=>{
      const list=['pointerdown','wheel','keydown','hashchange'];
      const release=()=>{
        clearTimeout(timer);for(const e of list)window.removeEventListener(e,release);
        resolve();
      };
      const timer=setTimeout(release,12000);
      for(const e of list)window.addEventListener(e,release,{passive:true});
      firstPlate.done.then(release,release);
    });
  }else if(cinema&&firstPass){
    queue=new Promise(resolve=>{
      const release=()=>{
        clearTimeout(timer);resolve();
        for(const e of ['pointerdown','wheel','keydown','hashchange'])window.removeEventListener(e,release);
      };
      const timer=setTimeout(release,10900);
      for(const e of ['pointerdown','wheel','keydown','hashchange'])window.addEventListener(e,release,{passive:true});
      firstPass.then(ok=>{if(!ok)release()});
      plates.preload(MW).done.then(release);
    });
  }
  const survey=id=>queue.then(()=>atlas.loadSurvey(id)).then(onCatalog);
  const distant=deep&&!cinema?survey('qsos'):null;
  atlas.galaxyLoad=queue.then(()=>atlas.loadGalaxies()).then(onCatalog);
  const loads=Promise.allSettled([
    atlas.galaxyLoad,queue.then(()=>atlas.loadStars()).then(onCatalog),
    queue.then(()=>atlas.loadVariables()).then(onCatalog),survey('twomrs'),distant||survey('qsos')
  ]);
  try{
    engine=new Engine(canvas,atlas,false,request);fallback=!!engine.light;
    await engine.prepare();
    canvas.addEventListener('webglcontextlost',async e=>{
      e.preventDefault();await simple();ready=true;dimensions();
    },{once:true});
  }catch(e){
    console.warn('WebGL',e);await simple();
  }
  ready=true;dimensions();request();
  const results=await loads;initialReady=true;
  explore.loaded(true);
  if(!holesOnly){
    const index=()=>preparePanorama(atlas);
    if(window.requestIdleCallback)requestIdleCallback(index,{timeout:4000});
    else setTimeout(index,510);
  }
  if(results.some(t=>t.status==='rejected'))message('部分星表载入失败，可刷新重试',4500);
  else if(location.hash.startsWith('#sim~')){
    message('旧链接没有对应的星表记录，已返回所属星系',3600);setHash(camera.target);
  }else if(location.hash&&!fromHash())message('未找到该天体，已返回起点');
  app.dataset.catalog=atlas.n+':'+atlas.galaxies.length;
  app.dataset.surveys=[atlas.variables.length,atlas.twomrs?.n,atlas.qsos?.n].join(':');
  app.dataset.renderer=fallback?'light':'webgl2';request();
}
main().catch(e=>{console.error(e);message('观测站未能载入，请刷新页面',9000)});
