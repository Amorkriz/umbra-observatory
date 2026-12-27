// Exercise the same picker, sky calibration and reversible camera as the
// running observatory. No network or browser is needed for this test.
import {strict as assert} from 'node:assert';
export async function checkExplore(a,base){
  const load=path=>import(new URL(path+'.js',base));
  const {view,MW,add,scale,sub,mag,PLANETS}=await load('atlas');
  const {Camera,makeFrame}=await load('navigation');
  const {frameAt,connection,fly,panBy,sample,ray,cameraPose}=await load('focus');
  const {pickAt,identify,canDive}=await load('picking');
  const {milkyPlate,directionOnMilkyPlate,position,coords}=await load('astrometry');
  const {quickFields}=await load('fields');
  const almost=(x,y,e=1e-7,key='number')=>assert(Math.abs(x-y)<e,key+' '+x+' != '+y);
  const compare=(x,y,e=1e-8)=>almost(mag(sub(x,y)),0,e);
  const c=new Camera(a);
  const at=(id,w=1420,h=859)=>{
    c.size(w,h);c.go(a.get(id),{snap:true,save:false});
    return c.update(1/60,0);
  };
  const finish=(hz=60)=>{
    let guard=hz*9;
    while(c.flight&&guard--)c.update(1/hz,1);
    assert(!c.flight,'flight did not terminate');
  };
  let frames=0;
  const dive=(f,target,r=2)=>{
    const p=f.project(target.pos);
    assert(p&&p.x>0&&p.y>0&&p.x<f.w&&p.y<f.h,target.name);
    const pick=pickAt(f,a,p.x,p.y,r);
    assert.equal(pick?.o?.id,target.id,target.name);
    assert(canDive(pick,f));
    const start=cameraPose(c),link=connection(c,f,pick);
    assert.deepEqual(sample(link,0).pos,start.pos);
    assert.deepEqual(sample(link,1).pos,link.to.pos);
    if(!link.angular&&target.kind!=='view'){
      for(let t=0;t<=1;t+=1/120){
        const s=sample(link,t),v=makeFrame(s.pos,10**s.L,f.angles||start.a,f.w,f.h),q=v.project(target.pos);
        almost(q.x,v.cx+(p.x-v.cx)*(1-s.k),.09,'screen X');
        almost(q.y,v.cy+(p.y-v.cy)*(1-s.k),.09,'screen Y');
        frames++;
      }
    }
    for(const hz of [30,60,120]){
      fly(c,link,1);
      for(let j=0;j<hz*.39;j++){c.update(1/hz,j/hz);frames++}
      const time=c.flight.time,pos=c.pos;
      fly(c,link,-1);
      assert.equal(c.flight.time,time);
      assert.deepEqual(c.pos,pos);
      c.update(1/hz,1);fly(c,link,1);finish(hz);
      assert.equal(c.target.id,target.id);
      almost(c.logSpan,c.fit(target));compare(c.pos,link.to.pos);
      fly(c,link,-1);finish(hz);
      assert.equal(c.target,start.o);
      compare(c.pos,start.pos);compare(c.angles,start.a);
      almost(c.logSpan,start.L);
    }
  };
  for(const [from,id] of [
    ['solar-system','saturn'],['solar-system','neptune'],['solar-system','pluto'],
    ['solar-system','inner-system'],['inner-system','mercury'],['inner-system','venus'],
    ['inner-system','earth'],['inner-system','mars'],['nearby','sirius'],
    ['nearby','vega'],['nearby','solar-system'],['local','m31'],['local','milky-way']
  ])dive(at(from),a.get(id));
  for(const [source,key] of [['supercluster','twomrs'],['universe','qsos']]){
    const f=at(source),catalog=a[key];
    let candidate;
    for(let i=120;i<catalog.n;i++){
      const o=catalog.object(i),p=f.project(o.pos);
      if(p&&p.x>40&&p.x<f.w-40&&p.y>70&&p.y<f.h-145&&Math.abs(p.x-f.cx)>90&&p.depth<1.8){candidate=o;break}
    }
    assert(candidate);dive(f,candidate);
  }
  const quick=quickFields(await a.fetch('flight.bin'));
  for(const [key,buf] of Object.entries(quick)){
    for(let j=0;j<buf.length;j+=8*113){
      const xyz=buf.slice(j,j+3),o=identify(a,{key,xyz});
      assert(o,key+' has an unresolved preview row');
      assert.deepEqual(new Float32Array(o.pos),xyz);
    }
  }
  const free=at('solar-system'),x=free.cx+115.7,y=free.cy+79.1;
  frameAt(c,free,x,y);
  const plane=add(c.pos,scale(ray(free,x,y),free.span));
  const cameraL=c.logSpan;
  c.zoomTo(cameraL-.35);
  for(let i=0;i<128;i++){
    const s=c.update(1/60,i/60),pp=s.project(plane);
    almost(pp.x,x);almost(pp.y,y);frames++;
  }
  const before=c.update(1/60,3);
  panBy(c,before,-134,18);
  const shifted=c.update(1/60,4).project(plane);
  almost(shifted.x,x-134);almost(shifted.y,y+18);
  const sphere=at('milky-way');
  for(const o of [a.get('antares'),a.get('sirius'),a.get('m31'),...PLANETS,...a.stars]){
    const p=milkyPlate(o.pos),t=directionOnMilkyPlate(p.x+1,p.y),known=coords(o);
    compare(position(t.ra,t.dec),position(known.ra,known.dec),2e-7);
  }
  const star=a.get('antares'),spot=milkyPlate(star.pos);
  const p={x:sphere.cx,y:sphere.cy};
  const map=(u,v)=>({x:p.x+(u-spot.x-Math.round(u-spot.x))*6200,y:p.y+(v-spot.y)*3100});
  sphere.plate={o:MW,sky:true,alpha:1,dots:[],marks:[],cx:p.x,cy:p.y,zoom:1.5,
    width:6200,height:3100,c:1,s:0,x0:spot.x+1,y0:spot.y,map};
  const pick=pickAt(sphere,a,p.x,p.y);
  assert.equal(pick.o.id,star.id);
  assert(!canDive({o:star,p,role:'info'},sphere));
  const link=connection(c,sphere,pick);
  assert(link.image&&link.angular);
  fly(c,link,1,true);c.update(1/60,0);assert.equal(c.target,star);
  fly(c,link,-1,true);c.update(1/60,1);assert.equal(c.target,MW);
  console.log('OK · '+frames+' free-flight samples, pointer lock, reversible branches, sky registration and catalogue picking');
}
