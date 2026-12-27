import {asset,format,unit,clamp,blend,starColor,mag,sub,Atlas,MW,AU,SUN,HOLES,PLANETS,view,sources} from './atlas.js';
import {globeRadius,lensFade,picksFor} from './engine.js';
import {EYE} from './navigation.js';

export const $=id=>document.getElementById(id);
const el=(name,cls,content)=>{
  const q=document.createElement(name);
  if(cls)q.className=cls;
  if(content!==undefined)q.textContent=content;
  return q;
};
export const icon=name=>{
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const use=document.createElementNS(svg.namespaceURI,'use');
  use.setAttribute('href','#i-'+name);svg.append(use);return svg;
};
export function setButton(button,name,iconName){
  button.setAttribute('aria-label',name);
  if(iconName)button.querySelector('use').setAttribute('href','#i-'+iconName);
}
export const pressed=(button,value)=>button.setAttribute('aria-pressed',String(value));
let toastTimer;
export function message(text,duration=2450){
  $('toast').textContent=text;$('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').classList.remove('show'),duration);
}
export const link=(name,url)=>{
  const a=el('a','source',name);
  a.href=url;a.rel='noopener noreferrer';a.target='_blank';a.append(icon('open'));return a;
};
export function subtitle(o) {
  if(o===MW)return '直径约 10 万光年';
  if(o.kind==='hole')return '距地球 '+o.distance+' 光年';
  if(o.kind==='view')return ({
    'solar-system':'八大行星','kuiper-belt':'冰质小天体','oort-cloud':'冰质天体分布示意',nearby:'HYG 4.1',universe:'直径约 930 亿光年',
    supercluster:'约 1.1 亿光年',local:'约 1,000 万光年',satellites:'LVDB 星表'
  })[o.id];
  if(o===SUN)return '距地球约 1 AU';
  if(o.simulated)return '艺术模拟';
  if(o.kind==='planet')return '距太阳 '+o.au+' AU';
  if(o.kind==='galaxy'&&o.m===0)return '约 '+unit(o.dist)+'（估算）';
  return '距太阳约 '+unit(o.dist);
}

const suggested={
  sgr:['sgr-small.webp','人马座 A*'],m87:['m87-small.webp','M87*'],cyg:['cyg-small.webp','天鹅座 X-1'],
  'milky-way':['galaxy-small.webp','银河系'],m31:['andromeda-small.webp','仙女座星系'],
  'm87-galaxy':['ellipse-small.webp','M87 星系'],
  'solar-system':['sun-small.webp','太阳系'],sun:['sun-small.webp','太阳'],
  earth:['earth-small.webp','地球'],universe:['web-small.webp','宇宙网']
};
function shortcutsFor(o) {
  if(o.kind==='hole')return ['sgr','m87','cyg'];
  if(o.kind==='planet'||o.id==='solar-system'||o===SUN)return ['sun','earth','sgr'];
  if(o.kind==='galaxy'&&o!==MW)return ['milky-way','m31','m87'];
  if(o.kind==='star'||o.id==='nearby')return ['sgr','solar-system','earth'];
  if(o.id==='universe'||o.id==='local'||o.id==='satellites'||o.id==='supercluster')return ['milky-way','m31','m87-galaxy'];
  return ['sgr','solar-system','m31'];
}
const names={sgr:'人马座 A*',m87:'M87*',cyg:'天鹅座 X-1'};
function sprite(o) {
  const thumb=suggested[o.id]?.[0];
  if(thumb) {
    const img=el('img');img.alt='';img.src=asset(thumb);img.draggable=false;return img;
  }
  const sphere=el('span','sphere '+o.kind);
  const planetColors=['#c9c1b4','#ffba5d','#387efd','#c74416','#e49c63','#efcd8c','#67dfeb','#274dff'];
  const rgb=starColor(o.ci??.14).map(x=>Math.round(x*255));
  sphere.style.setProperty('--c',o.kind==='planet'?planetColors[o.index]:o.kind==='view'?'#938ddc':o.style===1?'#e9b483':'rgb('+rgb.join(',')+')');
  return sphere;
}
function metadata(o) {
  const rows=[['分类',o.type]];
  let note='',story=o.story,source=['NASA · 星系',sources.nasa];
  if(o.kind==='hole'){
    rows.push(['质量',o.mass+' 个太阳'],['距地球',o.distance+' 光年'],['位置',o.location]);
    note='非旋转黑洞模型，计算光线弯曲。盘面颜色、亮度与速度为艺术处理。';
    source=[o.source,o.url];
  }else if(o===MW) {
    rows.push(['盘面直径','约 10 万光年'],['太阳到银心','约 2.7 万光年'],['中心黑洞','人马座 A*']);
    note='从银河系外俯瞰的视角为模拟。太阳附近的恒星来自 HYG，未编目的旋臂和恒星由程序绘制。';
  }else if(o.kind==='galaxy'){
    rows.push(['距太阳约',unit(o.dist)],['星表',o.key],['梅西耶编号',o.m>0?'M'+o.m:'—']);
    if(o.m===-1) {
      source=['Pace · LVDB',sources.lvdb];rows.pop();rows.push(['距离来源','LVDB']);
      story='银河系周围有很多朦胧、微弱的小星系。缩小视野中的天体，看看它和附近星系的相对位置。';
      note='方向和距离来自邻近矮星系数据库。图中大小参考半光半径，外观和星系内部的恒星为示意。';
    }else if(o.m>0) {
      source=['NASA · M'+o.m,sources.messier+'messier-'+o.m+'/'];
      story=({
        31:'银河系最近的大型星系。把视角拉远到本星系群，就可以同时看见它和我们所在的银河系。它的光跨越约 250 万年才来到我们身边。',
        33:'三角座星系与银河系、仙女座星系同属本星系群。这座年轻恒星众多的星系也以明亮的恒星形成区闻名。',
        87:'室女座星系团中的巨型椭圆星系。它的核心藏着 M87*，人类第一张黑洞图像的主角。继续放大，就能飞到它的吸积盘。',
        51:'涡状星系的两条显眼旋臂绕着明亮的星系核展开。邻近伴星系的引力影响着它的形态。',
        104:'从地球望去，它的中央隆起像帽顶，尘埃带勾勒出宽大的帽檐。'
      })[o.m]||'这个星系收录在梅西耶星表。缩小后可以看到它与附近星系的空间关系，旋转视角可以查看三维结构的示意。';
      note='方向采用 OpenNGC，距离取自 '+(o.m===87?'ESO':'NASA')+' 的近似值。星系形态、朝向和未编目的内部恒星为模拟。';
    }else{
      rows.pop();rows.push(['红移 z',String(o.redshift)]);
      story='这个星系的方向来自 OpenNGC。模型将红移换算为近似距离，帮助你在大尺度上辨认星系分布。';
      source=['Verga · OpenNGC',sources.ngc];
      note='按 cz / H₀ 估算距离，H₀ 取 70 km/s/Mpc。未校正本动与宇宙学效应。形态、朝向和内部恒星为示意。';
    }
  }else if(o.kind==='planet'){
    rows.push(['赤道直径',o.km.toLocaleString('en-US')+' 公里'],['平均轨道半径',o.au+' AU'],['距太阳第几颗','第 '+(o.index+1)+' 颗']);
    note='轨道相位及表面光照为示意。'+(o.id==='earth'?'地表纹理来自 NASA Blue Marble，云层由程序生成。':'表面纹理由程序生成。');
    source=['NASA · 行星大小与距离',sources.solar];
  }else if(o.kind==='star'){
    if(o.simulated){
      rows.push(['所在星系',o.host.name]);
      note='此处用于展示量级变化，不对应星表编号。';
      source=['模拟与数据说明',sources.repo+'#data'];
    }else{
      rows.push(['光谱型',o.spect||'未记录'],['距太阳',o===SUN?'—':unit(o.dist)],['表面温度',o.hasColor===false?'未记录':'约 '+format(o.temp)+' K']);
      if(o!==SUN){
        rows.push(['视星等',o.vmag.toFixed(2)],['星表编号',o.hip?'HIP '+o.hip:'HYG '+o.hyg]);
        story='把视角拉远，可以比较这颗恒星与太阳的位置。蓝白色恒星的表面通常比橙红色恒星更热。';
        source=['Nash · HYG 4.1',sources.hyg];
        note='位置、视星等和光谱来自 HYG。温度由 B−V 色指数粗估，半径、光色和表面纹理为示意。';
      }else{
        rows.splice(2,1,['赤道直径','约 139 万公里']);
        source=['NASA · 太阳',sources.sun];
      }
    }
  }else {
    rows.push(['默认视野',unit(o.span)]);
    source=o.id==='oort-cloud'||o.id==='kuiper-belt'?['NASA · '+o.name,'https://science.nasa.gov/solar-system/'+o.id+'/facts/']:o.id==='solar-system'?['NASA · 太阳系',sources.solar]:o.id==='nearby'?['Nash · HYG 4.1',sources.hyg]:['NASA · 星系',sources.nasa];
    note='视野指焦点平面的垂直跨度。为便于探索，远处的光点和星系会放大显示。';
  }
  return {rows,note,story,source};
}
export class Panels {
  constructor(atlas,navigate,copy){
    this.atlas=atlas;this.navigate=navigate;this.copy=copy;
    this.filter='all';this.index=0;
    document.querySelectorAll('dialog').forEach(d=>{
      d.addEventListener('click',ev=>{
        if(ev.target===d){
          const b=d.getBoundingClientRect();
          if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)d.close();
        }
      });
      d.querySelector('[data-close]').onclick=()=>d.close();
    });
    document.querySelectorAll('#filters button').forEach(btn=>btn.onclick=()=>{
      this.filter=btn.dataset.kind;this.results();
    });
    $('find').onclick=()=>this.search();
    $('help').onclick=()=>$('guide').showModal();
    $('q').oninput=()=>this.results();
    $('q').onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='ArrowUp'||e.key==='ArrowDown'){
        e.preventDefault();if(!this.list.length)return;
        this.highlight((this.index+(e.key==='ArrowDown'?1:-1)+this.list.length)%this.list.length,true);
      }
    };
    $('queryForm').onsubmit=e=>{
      e.preventDefault();
      if(this.list[this.index])this.navigate(this.list[this.index]);
    };
  }
  close() {document.querySelectorAll('dialog[open]').forEach(d=>d.close())}
  search(filter='all'){
    this.close();
    this.filter=filter;$('q').value='';
    $('search').showModal();this.results();$('q').focus({preventScroll:true});
  }
  highlight(i,scroll=false){
    const entries=$('results').children;
    entries[this.index]?.classList.remove('chosen');
    this.index=i;entries[i]?.classList.add('chosen');
    if(scroll)entries[i]?.scrollIntoView({block:'nearest'});
  }
  results(){
    for(const btn of document.querySelectorAll('#filters button'))pressed(btn,btn.dataset.kind===this.filter);
    const term=$('q').value.trim();
    document.querySelector('[data-kind=all]').textContent=term?'全部':'精选';
    this.list=this.atlas.search(term,this.filter);
    const fragment=new DocumentFragment();
    if(!this.list.length)fragment.append(el('p','none','没有匹配的天体。试试“天狼星”、M31 或 HIP 32349。'));
    this.list.forEach((o,i)=>{
      const row=el('button','entry'),title=el('div');
      const alias=o.kind==='star'&&o.hip?'HIP '+o.hip:o.m>0?'M'+o.m:o.key;
      const line=[o.latin!==o.name?o.latin:null,alias!==o.name?alias:null].filter(Boolean);
      title.append(el('strong','',o.name),el('small','',line.join(' · ')||o.type));
      row.append(sprite(o),title,el('em','',o.kind==='view'?o.type:o===MW?'棒旋星系':o.kind==='planet'?o.au+' AU':o.kind==='hole'?o.distance+' 光年':o===SUN?'恒星':unit(o.dist)),icon('go'));
      row.onclick=()=>this.navigate(o);
      row.onpointermove=()=>this.highlight(i);
      fragment.append(row);
    });
    $('results').replaceChildren(fragment);$('results').scrollTop=0;this.highlight(0);
    this.stats();
  }
  stats(){
    const {n,galaxies}=this.atlas;
    $('total').textContent=n&&galaxies.length?(n.toLocaleString('en-US')+' 条恒星记录 · '+galaxies.length.toLocaleString('en-US')+' 个星系'):'正在载入星表…';
  }
  archive(o){
    const {rows,note,story,source}=metadata(o);
    const archive=$('archive'),record=$('record'),dl=el('dl'),title=el('h2','',o.name);
    title.id='archiveName';
    for(const [name,value] of rows){
      const item=el('div');
      item.append(el('dt','',name),el('dd','',value));dl.append(item);
    }
    const actions=el('div','actionRow');
    const share=el('button','glass','复制链接');share.append(icon('link'));
    share.onclick=async()=>{
      const ok=await this.copy(o);
      if(ok){
        share.textContent='已复制';share.append(icon('check'));
      }else{
        const input=el('input');input.readOnly=true;input.value=location.href;
        record.append(input);input.select();
      }
    };
    const jump=el('button','primary','飞近观察');
    let next=o;
    if(o===MW)next=HOLES[0];
    else if(o.m===87)next=HOLES[1];
    else if(o.kind==='view')next=this.atlas.get(({universe:'supercluster',supercluster:'local',local:'milky-way',satellites:'lmc',nearby:'proximacentauri','oort-cloud':'kuiper-belt','kuiper-belt':'solar-system','solar-system':'earth'})[o.id]);
    else if(o.kind==='star'||o.kind==='planet'){
      next=o.kind==='planet'||o===SUN?view('solar-system'):o.simulated?o.host:view('nearby');
    }
    if(o.kind==='hole'){
      const a=el('a','primary','黑洞结构观测');a.href='./blackhole.html#'+o.id;a.append(icon('open'));actions.append(a);
    }else{
      jump.textContent=next&&next!==o?'前往'+next.name:'定位天体';jump.append(icon('go'));jump.onclick=()=>this.navigate(next||o);actions.append(jump);
    }
    actions.append(share);
    record.replaceChildren(el('div','kicker',o.latin),title,dl,el('p','',story));
    if(note)record.append(el('p','note',note));
    record.append(link(...source),actions);
    archive.showModal();archive.scrollTop=0;
  }
}


export class Ruler {
  constructor(cam,atlas) {
    this.cam=cam;this.atlas=atlas;
    this.steps=[...document.querySelectorAll('#levels button')];
    for(let i=0;i<=75;i++)$('ticks').append(el('b'));
    $('ruler').oninput=()=>this.onScale(this.toLog(+$('ruler').value/10000));
    $('out').onclick=()=>this.onDelta(.42);
    $('in').onclick=()=>this.onDelta(-.42);
  }
  stops(){
    const {cam}=this;
    const end=cam.min;
    const levels=[cam.max,...['local','milky-way','nearby','solar-system'].map(id=>cam.fit(this.atlas.get(id))),end];
    for(let i=4;i>0;i--)levels[i]=Math.max(levels[i],levels[i+1]+.65);
    return levels;
  }
  toLog(t){
    const steps=this.stops(),f=clamp(t)*5,i=Math.min(4,Math.floor(f));
    return steps[i]+(steps[i+1]-steps[i])*(f-i);
  }
  update(f) {
    const o=f.current,c=this.cam;
    if(o!==this.last){
      this.last=o;$('title').textContent=o.name;
      $('title').className=o.name.length>=10?'longer':o.name.length>=6?'long':'';
      $('latin').textContent=o.latin;$('category').textContent=o.type;
      $('distance').textContent=subtitle(o);
      $('inspect').hidden=o.kind!=='hole';
      if(o.kind==='hole')$('inspect').href='./blackhole.html#'+o.id;
      const items=shortcutsFor(o);
      if(items.join()!==this.set) {
        this.set=items.join();
        $('shortcuts').replaceChildren(...items.map(id=>{
          const [url,name]=suggested[id];
          const b=el('button'),i=el('img');i.src=asset(url);i.alt='';i.draggable=false;
          b.dataset.go=id;b.append(i,el('span','',name));return b;
        }));
      }
      for(const b of $('shortcuts').children)b.classList.toggle('chosen',b.dataset.go===o.id);
    }
    $('back').hidden=c.history.length===0;
    const steps=this.stops();
    let i=0;
    while(i<4&&steps[i+1]>f.L)i++;
    const t=clamp((f.L-steps[i])/(steps[i+1]-steps[i]));
    const percent=(i+t)*20;
    if(Math.abs((this.lastPercent??-1)-percent)>.001){
      this.lastPercent=percent;
      $('thumb').style.left=percent+'%';$('ruler').value=Math.round(percent*100);
      const label=unit(f.span);
      $('ruler').setAttribute('aria-valuetext',label);
      $('distanceNow').textContent=label;
      const index=Math.round(i+t);
      this.steps.forEach((b,j)=>b.classList.toggle('on',j===index));
    }
    $('in').disabled=c.goal<=c.min+.0001;$('out').disabled=c.goal>=c.max-.0001;
  }
}
function drawOrbitLines(f,ctx,both) {
  const solar=mag(f.pos)/f.span;
  if(f.L>-1.92||f.L<-7.4||solar>22)return;
  const a=blend(-1.91,-2.83,f.L)*blend(-7.3,-5.52,f.L);
  for(const p of PLANETS) {
    const r=AU*p.au;
    const apparent=r*f.zoom;
    if(apparent<3||apparent>f.h*25)continue;
    ctx.lineWidth=.88;
    ctx.strokeStyle='rgba(163,196,248,'+a*(p===f.inner?.66:.29)+')';
    ctx.beginPath();let line=false;
    for(let i=0;i<=256;i++) {
      const theta=i*Math.PI/128;
      const s=f.project([r*Math.cos(theta),r*Math.sin(theta),0],12);
      if(!s||Math.hypot(s.x-f.cx,s.y-f.cy)<globeRadius(f)+1){line=false;continue}
      if(!line)ctx.moveTo(s.x,s.y);else ctx.lineTo(s.x,s.y);
      line=true;
    }
    ctx.stroke();
  }
}
const offsetSet=[[1,-1],[-1,-1],[1,1],[-1,1],[1,0],[-1,0]];
const angleType=(o,L)=>{
  if(o.id==='sgr')return [-1,-1];
  if(o.id==='cyg')return [1,1];
  if(o.id==='solar-system')return [1,-1];
  if(o.id==='milky-way')return [-1,-1];
  return offsetSet[(o.seed||o.index||0)%4];
};
export class Overlays {
  constructor(atlas,go) {
    this.atlas=atlas;this.go=go;
    this.pins=[];this.targets=[];this.visible=true;
    this.ctx=$('orbits').getContext('2d');
  }
  size(w,h){
    const r=Math.min(devicePixelRatio,2);
    $('orbits').width=w*r;$('orbits').height=h*r;
    this.ctx.setTransform(r,0,0,r,0,0);
  }
  marker(i){
    if(this.pins[i])return this.pins[i];
    const node=el('button','pin'),caption=el('span','caption'),dot=el('span','dot'),line=el('span','leader');
    node.append(line,dot,caption);
    const entry={node,caption,dot,line};
    node.onclick=e=>{e.stopPropagation();this.go(entry.item)};
    $('markers').append(node);this.pins.push(entry);
    return entry;
  }
  update(f,immersive){
    const {w,h,scope:L}=f,small=w<=680||h<541;
    const show=this.visible&&!immersive;
    this.ctx.clearRect(0,0,w,h);
    if(!immersive)drawOrbitLines(f,this.ctx,show);
    let n=0;this.targets=[];
    const rects=[],upper=(small?60:85);
    const bottom=h-(h<=540?90:w<=860?209:158);
    const close=lensFade(f)>.16||globeRadius(f)>Math.min(h,w)*.132;
    const maxCount=small?6:9;
    if(!close&&!f.flying){
      const marks=picksFor(f,this.atlas);
      for(const o of marks) {
        const p=f.project(o.pos,3.95);
        if(!p||p.x<-12||p.x>w+12||p.y<-12||p.y>h+12)continue;
        if(o.kind==='planet'&&o.au*AU*f.zoom<4)continue;
        if(o.kind==='planet'&&o===f.inner&&globeRadius(f)>8)continue;
        if(o===SUN&&L<-5.26&&f.inner===SUN)continue;
        if(o===f.inner&&o!==SUN&&globeRadius(f)>15)continue;
        if(o===HOLES[0]&&L<1.3&&o===f.inner)continue;
        if(o.simulated&&o!==f.inner&&p.depth<-.72)continue;
        if(o.kind==='star'&&o!==SUN&&f.host===MW&&!o.simulated&&mag(sub(o.pos,f.pos))>f.span*1.37)continue;
        if(o.kind==='galaxy'&&mag(sub(o.pos,f.pos))>f.span*1.1)continue;
        this.targets.push({p,o});
        if(!show||n>=maxCount||p.x<17||p.x>w-20||p.y<upper-7||p.y>bottom+10)continue;
        const feature=L>3.55&&L<5.23&&f.host===MW;
        const prime=feature||L>8.7||o===HOLES[1]||(o.kind==='galaxy'&&(o===MW||o.m===31))||o===SUN&&L>-1.4;
        const priority=prime||o.kind==='planet';
        if(o.simulated&&n>=3)continue;
        if(L>8.45&&n>0)continue;
        if(L>=5.23&&L<7.48&&n>=(small?4:7))continue;
        if(n>1&&L>5.4&&o.m===-1&&!o.prominent)continue;
        if(o.kind==='star'&&!o.simulated&&o!==SUN&&n>4&&!/[\u4e00-\u9fff]/.test(o.name))continue;
        const ox=p.x,oy=p.y;
        if(rects.some(b=>Math.hypot(ox-b.px,oy-b.py)<(small?(priority?10:44):(priority?27:59))))continue;
        if(rects.some(b=>ox>b.l-4&&ox<b.r+4&&oy>b.top-3&&oy<b.b+3))continue;
        const length=feature?(small?33:clamp(w*.051,48,90)):prime?(small?24:45):(small?13:24);
        const name=o.simulated?'模拟恒星':o.name;
        const hot=o===SUN||o===view('solar-system')||o===MW||o===view('supercluster');
        const textWidth=(small?11:13)*[...name].reduce((v,x)=>v+(x.charCodeAt(0)>255?1.05:.65),0)+(prime?35:17);
        const choices=[angleType(o,L),...offsetSet];
        if(feature&&small&&o===view('solar-system'))choices.unshift([-1,-1]);
        if(feature&&small&&o===HOLES[2])choices.unshift([-1,1]);
        let found;
        for(const [dx,dy] of choices){
          const px=dx*length*(dy===0?1.07:1),py=dy*length*(feature?.92:.8);
          const boundX=ox+px+Math.min(dx,0)*textWidth;
          const top=oy+py-(small?13:17);
          const rect={l:boundX,r:boundX+textWidth,top,b:top+(small?26:34),px:ox,py:oy};
          const limit=w-(oy+py>h*.24&&oy+py<h*.65?(small?50:96):9);
          if(rect.l<7||rect.r>limit||rect.top<upper||rect.b>bottom)continue;
          if(rects.some(b=>!(rect.l>b.r+5||rect.r<b.l-5||rect.top>b.b+5||rect.b<b.top-5)))continue;
          if(rects.some(b=>b.px>rect.l-12&&b.px<rect.r+12&&b.py>rect.top-10&&b.py<rect.b+10))continue;
          found={px,py,rect};break;
        }
        if(!found)continue;
        rects.push(found.rect);
        const entry=this.marker(n++);
        const {node,line,caption}=entry;
        const {px,py}=found;
        if(entry.item!==o) {
          caption.textContent=name;entry.item=o;
          node.setAttribute('aria-label','飞向'+o.name);
        }
        node.hidden=false;
        node.className='pin'+(prime?' prime':'')+(hot?' hot':'')+(px<0?' left':'');
        node.style.transform='translate3d('+ox.toFixed(1)+'px,'+oy.toFixed(1)+'px,0)';
        line.style.width=Math.hypot(px,py)+'px';
        line.style.transform='rotate('+Math.atan2(py,px)+'rad)';
        caption.style.left=px+'px';caption.style.top=py+'px';
      }
    }
    for(let i=n;i<this.pins.length;i++)this.pins[i].node.hidden=true;
  }
  pick(f,x,y,radius=11){
    if(!f||f.flying||lensFade(f)>.22)return;
    const {atlas}=this;
    let choice,best=radius;
    for(const {p,o} of this.targets){
      const d=Math.hypot(p.x-x,p.y-y);
      if(d<best){choice=o;best=d}
    }
    if(choice)return choice;
    if(f.L<-.84||f.L>9.1)return;
    // Project catalog points in place for hit testing, without per-star JS objects.
    let winner=-1;
    const local=f.L<3.62&&mag(f.pos)<f.span*5;
    if(!local&&f.L<4.67)return;
    const n=local?atlas.n:atlas.galaxies.length;
    const ri=f.right,up=f.up,b=f.front,ref=f.pos,range=f.span*(local?4.6:5.7);
    const xx=x-f.cx,yy=f.cy-y;
    for(let i=0;i<n;i++){
      const a=local?atlas.f:atlas.galaxies[i].pos,j=local?i*7+3:0;
      const X=a[j]-ref[0],Y=a[j+1]-ref[1],Z=a[j+2]-ref[2];
      if(Math.abs(X)>range||Math.abs(Y)>range||Math.abs(Z)>range)continue;
      const h=b[0]*X+b[1]*Y+b[2]*Z;
      const d=f.span-h/EYE;
      if(d<f.span*.15||h< -range)continue;
      const fact=f.h/d;
      const dx=fact*(X*ri[0]+Y*ri[1]+Z*ri[2])-xx;
      if(Math.abs(dx)>best)continue;
      const dy=fact*(X*up[0]+Y*up[1]+Z*up[2])-yy;
      const err=Math.sqrt(dx*dx+dy*dy);
      if(err<best){best=err;winner=i}
    }
    if(winner<0)return;
    return local?atlas.star(winner):atlas.galaxies[winner];
  }
}
