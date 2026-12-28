// No network calls. Test both numerical levels and the camera independently.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync,deflateSync} from 'node:zlib';

const base=new URL(fs.existsSync(new URL('../dist/index.html',import.meta.url))?'../dist/':'../',import.meta.url);
const moduleFile=name=>import(new URL(name+'.js',base));
const asset=key=>fs.readFileSync(new URL('assets/ground/'+key,base));
const {Atlas,mag,dot}=await moduleFile('atlas');
const {bodies,groundCoordinates}=await moduleFile('planet-data');
const {face,attitude,wrap,lens,ground}=await moduleFile('planet-math');
const {surfaceLink}=await moduleFile('planet-view');
const {metric}=await moduleFile('terrain');
const {stereographic,layout,levelFor,approachPlan}=await moduleFile('planet-tiles');
const {overview,liveGrid,decodeGrid,VOID,terrarium,indexLunar,section,projected,pixel,rangeBytes}=await moduleFile('ground-sources');
const {windowAt,jobsFor,sampleField,sampleLayer,earthCoverage}=await moduleFile('ground-stream');
const {advance,pilotState,setHeight,steer,destination,pointOnGround}=await moduleFile('ground-flight');
const {directory,decodeBlock}=await moduleFile('survey-cog');
const {inSurvey,mask,score,queryBounds}=await moduleFile('survey-detail');
const {archiveLevel}=await moduleFile('earth-detail');
const {maxAt}=await moduleFile('planet-regions');
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b+' with tolerance '+tol);
const db=JSON.parse(asset('atlas.json')),atlas=new Atlas();
for(const id of ['earth','moon','mars']){
  const def=bodies[id],mid=overview(id),small=overview(id,true),store=new Map();
  const rec=db[id];
  assert.equal(Object.keys(rec.output).length,9);
  for(const [name,digest] of Object.entries(rec.output)){
    const file=asset(name+'.bin');
    assert.equal(createHash('sha256').update(file).digest('hex'),digest);
    const g=name===id?small:mid,t=await decodeGrid(g,file);
    t.g=g;
    for(const v of t.data)assert.ok(v!==VOID&&v> -13000&&v<25500);
    store.set(name,t);
  }
  for(const [lon,lat] of [[-180,-90],[0,0],[179.999998,89.995],[-140.2,27.3],[58,-36],[-.01,.006]]){
    const win=windowAt(mid,lon,lat),layer={base:store.get(id),layers:[win]};
    for(let j=0;j<49;j++){
      const x=((win.ox+j%7)%4+4)%4,y=win.oy+Math.floor(j/7);
      const tile=store.get(id+'-'+x+'-'+y);
      if(tile)win.cells[j]={tile,a:1};
    }
    const h=sampleField(layer,lon,lat);
    assert.equal(h.g,mid);near(sampleField(layer,lon+360,lat).v,h.v,.0001);
    if(id==='earth')assert.ok(h.v>=0);
    const levels=new Set();
    for(const dist of [100,700,13000,58000,210000,820000]){
      const g=liveGrid(id,lat,dist);
      const [x,y]=pixel(g,lon,lat);
      assert(x>=0&&x<g.w&&y>=0&&y<g.h);
      const w=windowAt(g,lon,lat),jobs=jobsFor(w,def,lat,dist,.3,true);
      assert.equal(jobs[0].k,w.key);
      assert.equal(jobs.length,new Set(jobs.map(j=>j.k)).size);
      assert(jobs.length<=17);
      for(const {x,y} of jobs)assert(x>=0&&x<g.nx&&y>=0&&y<g.ny);
      levels.add(g.key);
    }
    assert.ok(levels.size>1||id==='earth'&&Math.abs(lat)>84.5);
    const v=surfaceLink(def,'fly,'+[lon,lat,750,210,69].join(','),true);
    assert.deepEqual(v.center,[lon,lat,-210]);assert.equal(v.flight.cruise,false);
    assert.equal(v.flight.angle,69);assert.equal(v.flight.alt,750);
    assert.equal(surfaceLink(def,'fly,3,91,900'),undefined);
    assert.equal(surfaceLink(def,'fly,3,0,NaN'),undefined);
    assert.equal(surfaceLink(def,'fly,3,0,-1'),undefined);
  }
  const from=lens(def,face(def,[15,36]),1380,840,1);
  for(const point of [[7.82,45.98],[179.999,0],[-179.999,89.99],[-65,-89.95]]){
    const stages=approachPlan(from,...point,2250);
    assert.ok(stages.length&&stages.length<=5);
    const keys=stages.flatMap(s=>s.jobs.map(j=>j.key));
    assert.equal(keys.length,new Set(keys).size);
    assert.ok(keys.length<=20);
    for(const {jobs,n} of stages)for(const {x,y,group} of jobs)
      assert.ok(x>=0&&x<2*n&&y>=0&&y<(group.polar?2*n:n));
  }
  // A transported frame must not jump when passing a pole.
  for(const c of [[179.999,0,-90],[0,89.999,0],[-10,-89.999,180]]){
    const flight=pilotState(id,700,76,true,true),state={t:face(def,c),flight};
    const t=state.t;
    for(let j=0;j<600;j++){
      const previous=state.t;
      advance(state,def,1/60,false);
      near(mag(state.t.n),1,1e-10);near(dot(state.t.n,state.t.r),0,1e-10);
      assert(dot(previous.r,state.t.r)>.999999);
    }
    near(flight.distance,700*.215*10);
    const pos=attitude(state.t,def);
    assert(pos[0]<0||Math.abs(pos[0])>90);
    assert(dot(state.t.n,t.n)>.999);
    setHeight(flight,-12);advance(state,def,.05,true);assert.equal(flight.alt,flight.min);
    setHeight(flight,12);advance(state,def,.05,true);assert.equal(flight.alt,flight.top);
    steer(state,30,-30,1360,850);assert(flight.angle<76);
    flight.leaving=true;assert.equal(advance(state,def,.05,true),'exited');assert(!state.flight);
  }
  const p=lens(def,face(def,[174.6,-32.121,13]),1350,885,1200);p.center=[174.6,-32.121];
  const [mx,my]=metric(def,p.center[1]);
  const h=p.height*def.radius*1000;
  p.terrain={mx,my,eyeBack:0,eyeZ:h,agl:h,range:h,angle:0,ca:Math.cos(13*Math.PI/180),sa:Math.sin(13*Math.PI/180),focus:0};
  p.mesh=true;p.field={layers:[]};
  for(const [x,y] of [[p.cx,p.cy],[57,133],[1048,702]]){
    const pos=pointOnGround(p,x,y),ray=ground(p,x,y);
    near(pos[0],ray[0],.002);near(pos[1],ray[1],.002);
  }
  const plot=layout(p,levelFor(p));
  assert(plot.jobs.length&&plot.jobs.length<=25&&plot.jobs.some(j=>j.key===plot.center));
  assert.deepEqual(destination(p,0,0).map(v=>+v.toFixed(6)),p.center);
}
// A missing offshore archive must not fan out into requests for a ring
// of absent heights. A real zero elevation remains a valid observation.
const coast=windowAt(liveGrid('earth',30.417089,3100),127.065676,30.417089);
assert.equal(earthCoverage(coast,null,false),'probe');
assert.equal(earthCoverage(coast,null,true),'etopo');
const water={data:new Float32Array(coast.g.edge**2)};
assert.equal(earthCoverage(coast,water,false),'normal');
water.data.fill(VOID);
assert.equal(earthCoverage(coast,water,false),'etopo');
assert.equal(earthCoverage(windowAt(liveGrid('earth',87,700),1,87),null,true),'normal');
const test=groundCoordinates('火星 137.487, -4.568',atlas);
assert.equal(test.spot.lon,137.487);assert.equal(test.spot.lat,-4.568);
assert.equal(groundCoordinates('地球 72.35W 23.6S',atlas).spot.lon,-72.35);
assert.equal(groundCoordinates('月球 42，99',atlas),undefined);
assert.equal(groundCoordinates('M31',atlas),undefined);
assert.equal(groundCoordinates('42.901,-53.4',atlas),undefined);
assert.equal(surfaceLink(bodies.saturn,'fly,-1,12,5'),undefined);
near(maxAt(bodies.earth,180,0),maxAt(bodies.earth,80,0));
near(maxAt(bodies.mars,180,-25),maxAt(bodies.mars,0,-25));
assert(archiveLevel(7.82,45.98)>14);assert(archiveLevel(7.82,45.98,true)>=18);
assert.equal(archiveLevel(0,89),0);
assert.equal(liveGrid('moon',59,1000).id,'sldem');
assert.equal(liveGrid('moon',60,1000).id,'lola');
for(const id of ['sldem','lola','hrsc']){
  const levels=db[id].levels;
  const tables=id==='hrsc'?null:indexLunar(levels,gunzipSync(asset(id+'-sizes.bin')));
  for(const [z,level] of levels.entries()){
    const [w,h]=level,n=tables?512:128;
    const count=Math.ceil(w/n)*Math.ceil(h/n);
    const offsets=new Set();
    for(let i=0;i<count;i++){
      const [start,size]=section(level,i,tables?.[z]);
      assert(Number.isSafeInteger(start)&&size>0&&size<1250000);
      assert(!offsets.has(start));offsets.add(start);
    }
  }
}
assert.deepEqual([...terrarium([128,0,128,255,127,255,0,255,255,255,255,0]).data],[.5,-1,VOID]);
for(const sign of [-1,1]){
  for(const lon of [-180,-30,10,165]){
    const [x,y]=stereographic(lon,90*sign,32,sign);
    near(x,32);near(y,32);
  }
  const [x,y]=stereographic(sign>0?-45:0,sign*(sign>0?70:71),32,sign);
  near(x,32);assert(y!==32);
  const d={polar:sign,scale:100,lon:22,x:43,y:57};
  assert.deepEqual(projected(d,154,90*sign),[43,57]);
  assert.equal(wrap(180),-180);
}
const proj={polar:0,x:256,y:256,sx:5120,sy:5120,lon:179.99,step:1};
const g={proj,w:512,h:512,nx:1,ny:1,edge:512,north:90};
assert(inSurvey(g,-179.99,0));assert(!inSurvey(g,0,0));
const win=windowAt(g,-179.99,0);
const data=new Float32Array(512*512).fill(1234);
win.cells[24]={tile:{data,factor:1},a:1};
near(sampleLayer(win,-179.99,0).v,1234);
data.fill(VOID);assert(!sampleLayer(win,-179.99,0));
const m=new Float32Array(32*32).fill(1);m[0]=VOID;
const valid=mask(m,32,v=>v!==VOID);assert.equal(valid[0],0);assert.equal(valid.at(-1),255);
const area={bbox:[1,1,3,3],geometry:{type:'Polygon',coordinates:[[[1,1],[3,1],[3,3],[1,3],[1,1]]]}};
assert(score(area,2,2)<score(area,2,3.1));
assert.equal(queryBounds(180,13),queryBounds(-180,13));
assert.throws(()=>directory(new Uint8Array(50)),/TIFF/);
const floats=new Float32Array([5.75,-122.5,4000.25,-3400]);
const deltas=new Uint32Array(floats.buffer.slice(0));deltas[3]-=deltas[2];deltas[1]-=deltas[0];
assert.deepEqual(await decodeBlock({edge:2,format:3,bits:32,predictor:2},deflateSync(deltas)),floats);
const request=globalThis.fetch;
try{
  for(const status of [200,403,206]){
    globalThis.fetch=async()=>new Response(new Uint8Array(13),{status});
    await assert.rejects(rangeBytes('https://example.invalid/dem',10,11));
    if(status===206)assert.equal((await rangeBytes('https://example.invalid/dem',10,13)).length,13);
  }
}finally{globalThis.fetch=request}
console.log('Verified 27 offline elevation files, all planetary DEM offsets, flight control, query bounds, projections, masks and partial responses.');
