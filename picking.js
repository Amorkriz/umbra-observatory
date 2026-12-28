// Screen-space hit testing for the actual rendered points. Coordinates are
// projected with the same vertical field, depth limit and sky map as WebGL.
import {AU,MW,PLANETS,HOLES,clamp} from './atlas.js';
import {milkyPlate,directionOnMilkyPlate} from './astrometry.js';
import {field,connected} from './archive.js';
import {EYE} from './focus.js';
import {weights,solarFocus} from './fields.js';

export function asAction(hit){
  if(!hit?.o)return;
  const {o,role}=hit;
  return role==='detail'?{detail:o,name:o.name}:role==='info'?{info:o,name:o.name}:o;
}
export function canDive(h,f){
  if(!h||h.role==='land'||h.role==='detail'||h.role==='info'||h.wait)return false;
  const o=h.o;
  if(!o||!o.pos||f.plate?.o.id===o.id&&f.plate.alpha>.35)return false;
  if(o.kind==='view'&&f.current.id===o.id)return false;
  if(f.plate&&f.plate.locating&&f.plate.o.id===o.id)return false;
  return true;
}
// The ESO mosaic wraps at the meridian. Index all catalogue positions once,
// on first use, so detailed stars don't require a per-pointer sky rebuild.
const skyIndexes=new WeakMap();
function panoramaIndex(a){
  if(skyIndexes.has(a))return skyIndexes.get(a);
  const cells=new Map();
  const insert=(kind,i,pos)=>{
    const q=milkyPlate(pos),col=Math.floor(q.x*180)%180,row=Math.floor(q.y*90);
    const id=col+row*180;
    if(!cells.has(id))cells.set(id,[]);
    cells.get(id).push({kind,i,...q});
  };
  for(let i=0;i<a.n;i++)insert(0,i,a.f.subarray(i*7+3,i*7+6));
  for(let i=0;i<a.galaxies.length;i++)insert(1,i,a.galaxies[i].pos);
  const data={cells,n:a.n,g:a.galaxies.length};
  if(a.n&&data.g)skyIndexes.set(a,data);
  return data;
}
export function preparePanorama(a){if(a.n&&a.galaxies.length)panoramaIndex(a)}
export function panoramaUV(p,x,y){
  const dx=x-p.cx,dy=y-p.cy;
  return [p.x0+(p.c*dx+p.s*dy)/p.width,p.y0+(-p.s*dx+p.c*dy)/p.height];
}
export function openField(f,x,y){
  const p=f.plate;
  if(!connected()||p?.o!==MW||!p.sky||p.locating||p.zoom<2.15||p.alpha<.85)return;
  const dir=directionOnMilkyPlate(...panoramaUV(p,x,y));
  if(!dir)return;
  const fov=clamp(360*Math.min(f.w,f.h)/p.width*.19,.62,6);
  // The plane gives a centre for a sky query, not precision astrometry
  // of an unlabelled star in a photographic mosaic.
  const o=field(+dir.ra.toFixed(2)%360,+dir.dec.toFixed(2),fov,'ESO sky');
  if(o)return {o,p:{x,y},photo:true};
}
function onPanorama(a,p,x,y,r){
  const [ux,vy]=panoramaUV(p,x,y);
  if(vy<0||vy>1||!a.n||!a.galaxies.length)return;
  const {cells}=panoramaIndex(a),rx=r/p.width,ry=r/p.height;
  let best=Infinity,winner;
  for(let v=Math.floor((vy-ry)*90);v<=Math.floor((vy+ry)*90);v++)
  for(let u=Math.floor((ux-rx)*180);u<=Math.floor((ux+rx)*180);u++){
    const rows=cells.get((u%180+180)%180+v*180);
    if(!rows)continue;
    for(const item of rows){
      const {i,kind}=item,star=!kind;
      const q=p.map(item.x,item.y),dist=Math.hypot(q.x-x,q.y-y);
      const magnitude=star?a.shorts[i*14+12]/100:0;
      // Wide photos use a tight tolerance for faint, unresolved directions.
      const resolvable=star?clamp((7.4+Math.log2(p.zoom)-magnitude)/3,.20,1):
        a.galaxies[i].prominent||a.galaxies[i].m>0?1:.18;
      const range=r*resolvable;
      if(dist>range)continue;
      const score=dist+.42*(r-range);
      if(score<best){best=score;winner={i,star,p:q}}
    }
  }
  if(winner)return {o:winner.star?a.star(winner.i):a.galaxies[winner.i],p:winner.p,photo:true};
}
export function pickAt(f,a,x,y,r=10,labels=[],circles=[],quick={}){
  if(!f||!Number.isFinite(x+y)||x<0||y<0||x>f.w||y>f.h)return;
  let winner,best=r*r;
  const test=mark=>{
    const {p}=mark;if(!p)return;
    const d=(p.x-x)**2+(p.y-y)**2;
    if(mark.passive&&d>(r*clamp((6.8-mark.o.vmag)/5,.31,1))**2)return;
    if(d<=best){winner=mark;best=d}
  };
  const photo=f.plate?.alpha>.49?f.plate:null;
  if(photo){
    for(const item of photo.marks)test(item);
    if(winner&&best<=9)return winner;
    for(const item of circles)test(item);
    // A registered field may contain more measured sources than fit in the
    // labelled overlay. All catalogue matches are reachable even with L off.
    for(const item of photo.dots)test(item);
    if(winner)return winner;
    if(photo.o===MW&&photo.sky&&!photo.locating)return onPanorama(a,photo,x,y,r);
    return;
  }
  const L=f.scope;
  // Bodies with meaningful angular separation get first choice in the
  // solar system. Resolve crowded inner orbits by distance, never list order.
  const body=o=>test({o,p:f.project(o.pos,5.2)});
  if(f.L<-.75)for(const o of PLANETS){
    if((o.id==='moon'?o.parentDistance:o.range)*AU*f.zoom>=2.1)body(o);
  }
  if(L<5.35)body(solarFocus(f));
  if(f.L>-.9&&f.L<6.3){body(HOLES[0]);body(HOLES[2])}
  if(L>5.06&&L<10.12)body(MW);
  if(winner&&best<=Math.min(5,r)**2)return winner;
  for(const item of labels)test(item);
  if(winner&&best<2.25)return winner;
  const ri=f.right,up=f.up,b=f.front,ref=f.pos;
  const xx=x-f.cx,yy=f.cy-y,S=f.span,h=f.h,vis=weights(f);
  // Defer object creation until we know the nearest point. Off-axis and
  // angular projections are tested independently in their overlap region.
  const scan=(key,buf,n,stride,start,reach,bg,get)=>{
    const early=!n&&quick[key];
    if(early){buf=early;n=buf.length/8;stride=8;start=0}
    if(!n)return;
    const cutoff=S*S*reach*reach,min=S*S*3.9*3.9;
    let index=-1,px,py;
    for(let i=0,j=start;i<n;i++,j+=stride){
      const v=buf||a.galaxies[i].pos;
      const X=v[j]-ref[0],Y=v[j+1]-ref[1],Z=v[j+2]-ref[2];
      const d2=X*X+Y*Y+Z*Z;
      if(bg?d2<min:d2>=cutoff)continue;
      const d=b[0]*X+b[1]*Y+b[2]*Z;
      if(bg?d>=0:d>=S*2.73)continue;
      const fact=h/(bg?-d/1.25:S-d/EYE);
      const dx=fact*(X*ri[0]+Y*ri[1]+Z*ri[2])-xx;
      if(dx*dx>=best)continue;
      const dy=fact*(X*up[0]+Y*up[1]+Z*up[2])-yy;
      const err=dx*dx+dy*dy;
      if(err>=best)continue;
      // In the planetary chart there can be thousands of faint HYG
      // background stars. Match the apparent point size, so empty pixels
      // are still usable for steering even in a dense field.
      if(key==='stars'){
        const amount=early?clamp((v[j+3]-3.2)/9):clamp((8.8-a.shorts[i*14+12]/100)/6);
        const tolerance=Math.min(r,(bg?1.25+3.52*amount:2.05+4.9*amount)*(r>10?1.5:1));
        if(err>tolerance*tolerance)continue;
      }
      if(bg&&d2<16.4*S*S||!bg&&d2>.98*cutoff)continue;
      index=i;px=x+dx;py=y-dy;best=err;
    }
    if(index<0)return;
    winner={p:{x:px,y:py},distant:bg};
    if(early)winner.wait={key,xyz:early.slice(index*8,index*8+3)};
    else winner.o=get(index);
  };
  if(vis.stars>.008)scan('stars',a.f,a.n,7,3,7,false,i=>a.star(i));
  if(vis.background>.008)scan('stars',a.f,a.n,7,3,7,true,i=>a.star(i));
  if(vis.islands>.01){
    scan('islands',null,a.galaxies.length,0,0,5.6,false,i=>a.galaxies[i]);
    scan('twomrs',a.twomrs?.xyz,a.twomrs?.n,3,0,5,false,i=>a.twomrs.object(i));
  }
  if(vis.qsos>.01)scan('qsos',a.qsos?.xyz,a.qsos?.n,3,0,5.5,false,i=>a.qsos.object(i));
  return winner;
}
export function identify(a,{key,xyz}){
  const star=key==='stars',galaxy=key==='islands',cat=a[key];
  const count=star?a.n:galaxy?a.galaxies.length:cat?.n||0;
  if(!count)return;
  const match=(v,j)=>Math.fround(v[j])===xyz[0]&&Math.fround(v[j+1])===xyz[1]&&Math.fround(v[j+2])===xyz[2];
  if(galaxy&&match(MW.pos,0))return MW;
  for(let i=0;i<count;i++){
    if(star&&match(a.f,i*7+3))return a.star(i);
    if(galaxy&&match(a.galaxies[i].pos,0))return a.galaxies[i];
    if(!star&&!galaxy&&match(cat.xyz,i*3))return cat.object(i);
  }
}
