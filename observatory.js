import {Lens,looks} from './renderer.js';
import {catalog,parts} from './catalog.js';

const $=id=>document.getElementById(id);
const all=selector=>Array.from(document.querySelectorAll(selector));
const app=$('observatory'), view=$('viewport'), poster=$('poster'),canvas=$('space');
const ruler=$('ruler'), zoomBar=$('magnification'), archive=$('details');
const targets=all('[data-target]'), markers=all('.marker'), speeds=all('[data-rate]');
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const radians=Math.PI/180;
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const byHash=()=>Math.max(0,catalog.findIndex(item=>item.id===location.hash.slice(1)));
let index=byHash(), playing=!motion.matches, rate=1, elapsed=11, orbiting=false;
let immersive=false, inspect=false, part=-1, activeSound=false;
let width,height,centerX,centerY,shadow;
let lens,ready=false,still=false,raf=0,previous=0,dirty=true,settled=false;
let camera={eye:looks[index].eye,azimuth:0,zoom:1};
let goal={...camera},look={...looks[index]},transition=null,orbitPhase=0,orbitStart=0;
let densityLimit=3200000,quality=1,perfSamples=[];
let guideFrame='',toastTimer,quietTimer,zoomTimer;
const pointers=new Map();

function message(text,duration=2000){
  $('toast').textContent=text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').classList.remove('show'),duration);
}
function setButton(button,text,icon) {
  button.setAttribute('aria-label',text);
  if(button.dataset.tip)button.dataset.tip=text;
  if(icon)button.querySelector('use').setAttribute('href','#i-'+icon);
}
function pressed(button,value){button.setAttribute('aria-pressed',String(value))}
function measure(){
  width=Math.max(2,app.clientWidth);height=Math.max(2,app.clientHeight);
  centerX=width*.5;
  const stacked=width<=960 && height>540 && !(width>730&&height<=660);
  const narrow=width<=730&&height>540;
  const landscape=height<=540||(!stacked&&width<=960);
  if(immersive){
    centerY=height*.5;
    shadow=Math.min(width*.284,height*.235);
  } else if(stacked) {
    const first=document.querySelector('.top').getBoundingClientRect().bottom;
    const last=document.querySelector('.summary').getBoundingClientRect().top;
    const span=last-first;
    centerY=first+span*.504;
    shadow=Math.min(width*(narrow?.261:.221),span*.306);
  } else {
    centerY=height*(landscape?.442:.447);
    shadow=Math.min(width*.218,height*(landscape?.195:.213));
  }
  app.style.setProperty('--c-y',centerY+'px');
  app.style.setProperty('--size',shadow+'px');
  guideFrame='';
  resize();
  schedule();
}
function resize() {
  if(!ready)return;
  const scale=Math.min(window.devicePixelRatio||1,2.25,Math.sqrt(densityLimit/(width*height)))*quality;
  lens.resize(Math.max(2,Math.round(width*scale)),Math.max(2,Math.round(height*scale)));
}
function scene(){
  const roll=look.roll+Math.sin(camera.azimuth*radians)*27;
  return {...look,time:elapsed,eye:camera.eye,azimuth:camera.azimuth,roll,zoom:camera.zoom};
}
function draw(){
  const v=scene();
  if(ready){
    lens.render({...v,radius:shadow*v.zoom*lens.h/height,origin:[lens.w*.5,lens.h*(1-centerY/height)]});
  }else{
    poster.style.transform='translate(-50%,-44.6%) rotate('+(-(v.roll-look.roll))+'deg) scale('+v.zoom+')';
  }
  if(inspect)placeLabels(v);
}
function schedule(){
  dirty=true;
  if(!raf&&!document.hidden)raf=requestAnimationFrame(frame);
}
function animateLook(now){
  if(!transition)return;
  const {from,start}=transition;
  const end=looks[index],p=clamp((now-start)/1100,0,1);
  const t=p*p*(3-2*p);
  for(const k of ['outer','mid','hot'])look[k]=from[k].map((a,i)=>lerp(a,end[k][i],t));
  for(const k of ['cloudSeed','rotation','roll'])look[k]=lerp(from[k],end[k],t);
  if(p===1)transition=null;
}
function frame(now){
  raf=0;
  if(document.hidden)return;
  const raw=previous?(now-previous)*.001:0;
  const dt=clamp(raw,0,.065);
  previous=now;
  if(playing&&ready){
    elapsed+=dt*rate;
    if(orbiting){
      orbitPhase+=dt*.18;
      goal.azimuth+=dt*5.1;
      const wave=.5-.5*Math.cos(orbitPhase);
      goal.eye=lerp(orbitStart,orbitStart<53?68:6,wave);
    }
  }
  animateLook(now);
  settled=true;
  const smoothing=motion.matches||!dt?1:1-Math.exp(-dt*(pointers.size?23:11));
  for(const key of ['zoom','eye','azimuth']){
    let delta=goal[key]-camera[key];
    if(Math.abs(delta)<(key==='zoom'?.0002:.006))camera[key]=goal[key];
    else {camera[key]+=delta*smoothing;settled=false}
  }
  if(dirty||!settled||(ready&&playing)||transition){draw();dirty=false}
  if(ready&&playing&&raw>0&&raw<.25&&!transition){
    perfSamples.push(raw);
    if(perfSamples.length>=75){
      const recent=perfSamples.sort((a,b)=>a-b)[47];
      const before=quality;
      if(recent>.037&&quality>.56)quality=Math.max(.55,quality*.84);
      if(recent<.019&&quality<1)quality=Math.min(1,quality+.06);
      perfSamples=[];
      if(quality!==before)resize();
    }
  }
  if((ready&&playing)||!settled||transition)raf=requestAnimationFrame(frame);
  else previous=0;
}
function play(value){
  playing=value;
  setButton($('play'),playing?'暂停模拟':'播放模拟',playing?'pause':'play');
  if(!playing&&quality!==1){quality=1;resize()}
  schedule();
}
function orbit(value){
  orbiting=value;
  if(value){
    if(inspect)labels(false);
    orbitStart=goal.eye;orbitPhase=0;
    if(!playing)play(true);
  }
  pressed($('orbit'),value);
  schedule();
}
function setRate(rateValue){
  rate=rateValue;
  $('rate').querySelector('span').textContent=rate+'×';
  setButton($('rate'),'模拟速度 '+rate+' 倍');
  speeds.forEach(button=>pressed(button,+button.dataset.rate===rate));
  menu(false);
  $('rate').focus({preventScroll:true});
}
function menu(value){
  $('speeds').hidden=!value;
  $('rate').setAttribute('aria-expanded',String(value));
}
function zoomTo(value,signal=true){
  const min=.5,max=2.5;
  if(inspect && value>1.25){
    labels(false);
    message('近距离观测已收起结构标注',1500);
  }
  goal.zoom=clamp(value,min,max);
  if(Math.abs(goal.zoom-1)<.006)goal.zoom=1;
  const position=Math.log(goal.zoom/min)/Math.log(max/min)*100;
  ruler.style.setProperty('--value',(100-position).toFixed(2)+'%');
  zoomBar.value=position;
  zoomBar.setAttribute('aria-valuetext',goal.zoom.toFixed(1)+' 倍');
  $('zoomText').textContent=goal.zoom.toFixed(1)+'×';
  $('closer').disabled=goal.zoom>=max-.001;
  $('farther').disabled=goal.zoom<=min+.001;
  if(signal){
    ruler.parentElement.classList.add('moving');
    clearTimeout(zoomTimer);
    zoomTimer=setTimeout(()=>ruler.parentElement.classList.remove('moving'),1000);
  }
  schedule();
}
function resetCamera(announce=false){
  orbit(false);
  goal.azimuth=Math.round(camera.azimuth/360)*360;
  goal.eye=looks[index].eye;
  zoomTo(1,false);
  if(announce)message('已重置视角',1300);
}
function turn(dx,dy){
  if(orbiting)orbit(false);
  goal.azimuth+=dx;
  goal.eye=clamp(goal.eye+dy,2.4,88.8);
  schedule();
}
function selectTarget(next,initial=false){
  if(!initial&&next===index){resetCamera(true);return}
  index=next;
  if($('toAtlas'))$('toAtlas').href='./index.html#'+catalog[index].id;
  const item=catalog[index];
  if(!initial){
    closeExplanation();
    if(location.hash!=='#'+item.id){
      try{history.replaceState(null,'','#'+item.id)}catch{}
    }
    resetCamera();
    if(!motion.matches&&ready)transition={from:{...look},start:performance.now()};
    else{transition=null;look={...looks[index]}}
    if(!motion.matches)document.querySelector('.summary').animate([{opacity:.35,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:420});
  }
  $('objectName').textContent=item.name;
  $('english').textContent=item.latin;
  $('type').textContent=item.type;
  $('distance').textContent=item.distance;
  $('profile').setAttribute('aria-label','查看'+item.name+'的天体档案');
  $('archiveName').textContent=item.name;
  $('archiveType').textContent=item.location+'  ·  '+item.type;
  $('mass').textContent=item.mass;
  $('lightYears').textContent=item.distance;
  $('story').textContent=item.story;
  $('objectSource').textContent=item.source;
  $('objectSource').href=item.url;
  view.setAttribute('aria-label',item.name+' 的黑洞艺术模拟。可拖动旋转视角，用滚轮或双指缩放。');
  if(!ready&&poster.getAttribute('src')!=='./assets/'+item.id+'.webp')poster.src='./assets/'+item.id+'.webp';
  targets.forEach((target,i)=>{
    if(i===index)target.setAttribute('aria-current','true');else target.removeAttribute('aria-current');
  });
  measure();
}
function openArchive(){
  menu(false);archive.showModal();archive.scrollTop=0;
}
for(let i=0;i<=30;i++)document.querySelector('.ticks').append(document.createElement('i'));
zoomBar.addEventListener('input',()=>zoomTo(.5*Math.pow(5,Number(zoomBar.value)/100)));
$('closer').onclick=()=>zoomTo(Math.round(goal.zoom*5+1)/5);
$('farther').onclick=()=>zoomTo(Math.round(goal.zoom*5-1)/5);
$('reset').onclick=()=>resetCamera(true);
$('orbit').onclick=()=>orbit(!orbiting);
$('play').onclick=()=>play(!playing);
$('profile').onclick=openArchive;
$('close').onclick=()=>archive.close();
$('learn').onclick=()=>{archive.close();labels(true)};
archive.onclick=e=>{if(e.target===archive)archive.close()};
$('rate').onclick=()=>menu($('speeds').hidden);
speeds.forEach(button=>button.onclick=()=>setRate(Number(button.dataset.rate)));
targets.forEach((button,i)=>button.onclick=()=>selectTarget(i));
window.addEventListener('hashchange',()=>{if(index!==byHash())selectTarget(byHash())});
document.addEventListener('pointerdown',event=>{
  if(!event.target.closest('.speed'))menu(false);
  if(!event.target.closest('#markers'))closeExplanation();
});
document.addEventListener('focusin',event=>{if(!event.target.closest('.speed'))menu(false)});

/* Projection of the three explanatory leader lines into screen coordinates. */
function labels(value){
  inspect=value;
  if(value){
    if(orbiting)orbit(false);
    if(goal.zoom>1.1)zoomTo(1,false);
  }
  closeExplanation();
  $('markers').hidden=!value;
  pressed($('labels'),value);
  guideFrame='';
  schedule();
}
function closeExplanation(){
  if(part===-1)return;
  $('markers').classList.remove('compact');
  markers[part].setAttribute('aria-expanded','false');
  part=-1;
  $('explain').hidden=true;
  guideFrame='';schedule();
}
function showPart(i){
  const close=part===i;
  closeExplanation();
  if(close)return;
  part=i;
  markers[part].setAttribute('aria-expanded','true');
  const box=$('explain');
  box.querySelector('h3').textContent=parts[part].name;
  box.querySelector('p').textContent=parts[part].copy;
  box.hidden=false;
  guideFrame='';schedule();
}
function placeLabels(v){
  const key=[v.eye,v.roll,v.zoom,part,width,height,index].join('/');
  if(key===guideFrame)return;
  guideFrame=key;
  const r=v.zoom*shadow,short=height<541,narrow=width<731&&!short;
  const ang=v.roll*radians;
  const edge=Math.sin(v.eye*radians);
  const c=Math.cos(ang),s=Math.sin(ang);
  const pt=(x,y)=>[centerX+r*(c*x-s*y),centerY-r*(s*x+c*y)];
  const around=pt(-1.44,-.37*edge-.015);
  const anchors=[
    [centerX-.27*r,centerY-.21*r],
    [centerX+.48*r,centerY-r*Math.sqrt(1-.48**2)],
    around
  ];
  const margin=short?12:narrow?16:Math.max(26,width*.042);
  const side=width-(narrow?47:95);
  const top=document.querySelector('.top').getBoundingClientRect().bottom+(short?4:15);
  const limit=document.querySelector('.summary').getBoundingClientRect().top-(short?5:20);
  const dist=Math.min(width*.365,Math.max(150,r*1.94));
  const labelPos=[
    [centerX-dist,centerY-Math.max(r*.6,70)],
    [centerX+dist*.82,centerY-Math.max(r*1.27,108)],
    [centerX-dist,centerY+Math.max(.99*r,84)]
  ];
  let paths='';
  const boxes=[];
  markers.forEach((m,i)=>{
    const w=m.offsetWidth,h=m.offsetHeight;
    let [x,y]=labelPos[i];
    if(narrow){
      x=i===1?width-(height<625?60:18)-w/2:margin+w/2;
      y=i===0?centerY-r*1.17-20:i===1?centerY-r*1.42-36:centerY+r*1.38+20;
    }
    x=clamp(x-w/2,margin,(i===1&&!narrow?side:width-margin)-w);
    y=clamp(y-h/2,top,limit-h);
    boxes.push([x,y,w,h]);
    m.style.left=x+'px';m.style.top=y+'px';
    const [ax,ay]=anchors[i];
    const tx=x+w*.5,ty=y+h*.5;
    const joint=tx+(ax-tx)*.38;
    const active=part===i?'selected':'';
    paths+='<path class="'+active+'" d="M'+ax+' '+ay+' L'+joint+' '+ty+' H'+tx+'"/><circle class="'+active+'" cx="'+ax+'" cy="'+ay+'" r="6.2"/><circle class="'+active+'" cx="'+ax+'" cy="'+ay+'" r="2.4" stroke="none" fill="#fff2dc"/>';
  });
  $('guides').innerHTML=paths;
  if(part!==-1){
    const box=$('explain'),[x,y,w,h]=boxes[part];
    const bw=box.offsetWidth,bh=box.offsetHeight;
    const posX=narrow?centerX-bw/2:(part===1?x+w-bw:x);
    let posY=y+h+10;
    if(posY+bh>limit)posY=y-bh-10;
    if(narrow||short){
      const lowerEdge=Math.max(boxes[0][1]+boxes[0][3],boxes[1][1]+boxes[1][3])+9;
      const upperEdge=boxes[2][1]-bh-9;
      const compact=upperEdge<lowerEdge;
      $('markers').classList.toggle('compact',compact);
      if(narrow)posY=compact?(part===2?y-bh-9:y+h+9):clamp(part===2?centerY-bh:centerY+10,lowerEdge,upperEdge);
    } else $('markers').classList.remove('compact');
    box.style.left=clamp(posX,15,width-bw-15)+'px';
    box.style.top=clamp(posY,top,limit-bh)+'px';
  }
}
markers.forEach((m,i)=>{m.onclick=()=>showPart(i);m.setAttribute('aria-controls','explain')});
$('labels').onclick=()=>labels(!inspect);
$('dismiss').onclick=()=>{const m=markers[part];closeExplanation();m?.focus()};

/* Native input with pointer capture for mouse, pen, pinch and drag. */
const span=()=>{
  const [a,b]=[...pointers.values()];
  return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;
};
view.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  view.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
});
view.addEventListener('pointermove',e=>{
  const point=pointers.get(e.pointerId);if(!point)return;
  const dx=e.clientX-point.x,dy=e.clientY-point.y,prevSpan=span();
  point.x=e.clientX;point.y=e.clientY;
  if(pointers.size>1){
    if(prevSpan>0)zoomTo(goal.zoom*span()/prevSpan);
  } else if(Math.abs(dx)+Math.abs(dy)>.1) {
    turn(-dx*118/Math.max(440,width),-dy*98/Math.max(330,Math.min(width,height)));
  }
});
for(const event of ['pointerup','pointercancel','lostpointercapture']){
  view.addEventListener(event,e=>pointers.delete(e.pointerId));
}
view.addEventListener('wheel',e=>{
  e.preventDefault();
  const delta=e.deltaY*(e.deltaMode===1?16:1);
  zoomTo(goal.zoom*Math.exp(-clamp(delta*(e.ctrlKey?.009:.00168),-.36,.36)));
},{passive:false});
view.addEventListener('dblclick',()=>{if(immersive)leaveFull();else resetCamera(true)});
window.addEventListener('blur',()=>pointers.clear());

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
      const result=await fetch('./assets/atmosphere.mp3');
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
function wake(){
  app.classList.remove('quiet');
  clearTimeout(quietTimer);
  if(immersive)quietTimer=setTimeout(()=>app.classList.add('quiet'),2600);
}
function immersiveMode(value){
  immersive=value;
  app.classList.toggle('immersive',value);
  $('leave').hidden=!value;
  if(value){menu(false);closeExplanation();document.activeElement?.blur()}
  wake();measure();
}
async function enterFull(){
  immersiveMode(true);
  try{
    if(app.requestFullscreen)await app.requestFullscreen({navigationUI:'hide'});
    else if(app.webkitRequestFullscreen)app.webkitRequestFullscreen();
  }catch{/* Inline clean view for embedded browsers. */}
}
function leaveFull(){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  else if(document.webkitFullscreenElement)document.webkitExitFullscreen();
  immersiveMode(false);
}
$('full').onclick=enterFull;
$('leave').onclick=leaveFull;
for(const e of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(e,()=>{
  const value=!!(document.fullscreenElement||document.webkitFullscreenElement);
  if(value!==immersive)immersiveMode(value);
});
for(const e of ['pointerdown','pointermove'])app.addEventListener(e,()=>{if(immersive)wake()},{passive:true});

let exporting=false;
async function capture(){
  if(exporting)return;
  exporting=true;
  $('capture').setAttribute('aria-busy','true');
  try{
    const scale=Math.min(3840/Math.max(width,height),Math.max(2160/Math.max(width,height),window.devicePixelRatio||1),Math.sqrt(8400000/(width*height)));
    const w=Math.round(scale*width),h=Math.round(scale*height);
    let buffer;
    if(ready){
      const currentW=lens.w,currentH=lens.h;
      try{
        lens.resize(w,h);
        draw();
        buffer=new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      }finally{
        lens.resize(currentW,currentH);
        draw();
      }
    }else{
      await poster.decode();
      const image=document.createElement('canvas'); image.width=w;image.height=h;
      const ctx=image.getContext('2d');
      ctx.fillStyle='#030406';ctx.fillRect(0,0,w,h);
      ctx.translate(w*.5,h*centerY/height);
      ctx.rotate(-(scene().roll-look.roll)*radians);
      const ph=shadow*camera.zoom*scale/.204,pw=ph*poster.naturalWidth/poster.naturalHeight;
      ctx.drawImage(poster,-pw/2,-ph*.446,pw,ph);
      buffer=new Promise(resolve=>image.toBlob(resolve,'image/png'));
    }
    const blob=await buffer;
    if(!blob||!blob.size)throw Error('Empty image');
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);link.download='UMBRA-'+catalog[index].id+'-'+new Date().toISOString().slice(0,19).replace(/[T:]/g,'-')+'.png';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    message('观测图已生成 · '+w+' × '+h);
  }catch{message('暂时无法保存观测图，请重试')}
  finally{exporting=false;$('capture').removeAttribute('aria-busy');schedule()}
}
$('capture').onclick=capture;
document.addEventListener('keydown',e=>{
  if(archive.open||e.altKey||e.ctrlKey||e.metaKey)return;
  const key=e.key.toLowerCase();
  if(key==='escape'){
    if(immersive)leaveFull();
    else if(!$('speeds').hidden){menu(false);$('rate').focus()}
    else if(part!==-1)closeExplanation();
    else if(inspect)labels(false);
    return;
  }
  if(e.target===zoomBar&&key.startsWith('arrow'))return;
  if(key===' '&&e.target.closest('button'))return;
  if((key==='arrowup'||key==='arrowdown')&&e.target.closest('.speed')){
    menu(true);
    const current=speeds.indexOf(document.activeElement);
    speeds[current<0?2:(current+(key==='arrowup'?-1:1)+speeds.length)%speeds.length].focus();
    e.preventDefault();return;
  }
  const actions={
    ' ':()=>!still&&play(!playing),'f':()=>immersive?leaveFull():enterFull(),
    'l':()=>!immersive&&labels(!inspect),'o':()=>!still&&orbit(!orbiting),'m':toggleSound,
    's':capture,'r':()=>resetCamera(true),'i':()=>!immersive&&openArchive(),
    '1':()=>selectTarget(0),'2':()=>selectTarget(1),'3':()=>selectTarget(2),
    'arrowleft':()=>turn(7,0),'arrowright':()=>turn(-7,0),
    'arrowup':()=>turn(0,4),'arrowdown':()=>turn(0,-4),
    '=':()=>zoomTo(goal.zoom+.1),'+':()=>zoomTo(goal.zoom+.1),'-':()=>zoomTo(goal.zoom-.1)
  };
  if(!Object.hasOwn(actions,key))return;
  e.preventDefault();
  if(e.repeat&&!['arrowleft','arrowright','arrowup','arrowdown','-','+','='].includes(key))return;
  actions[key]();
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    pointers.clear();cancelAnimationFrame(raf);raf=0;previous=0;
    if(audioContext)audioContext.suspend().catch(()=>{});
  }else{
    if(activeSound&&audioContext)audioContext.resume().catch(()=>{});
    schedule();
  }
});
motion.addEventListener('change',()=>{if(motion.matches){orbit(false);play(false)}});
function stillImage(){
  ready=false;still=true;app.classList.remove('live');app.classList.add('still');
  poster.src='./assets/'+catalog[index].id+'.webp';
  orbit(false);measure();
  message('此浏览器使用静态预览，可切换天体或缩放观看',3900);
}
async function startRenderer(){
  try{
    lens=await new Lens(canvas).init();
    ready=true;still=false;
    resize();draw();
    app.classList.remove('still');app.classList.add('live');
    schedule();
  }catch(error){console.warn('观测预览',error.message);stillImage()}
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stillImage()});
canvas.addEventListener('webglcontextrestored',startRenderer);
window.addEventListener('resize',measure);
window.addEventListener('pageshow',measure);
new ResizeObserver(measure).observe(app);
selectTarget(index,true);play(playing);zoomTo(1,false);
document.fonts.ready.then(measure);
startRenderer();
