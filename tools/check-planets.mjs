// Offline regression tests for orbit, pointer zoom, map addressing and elevation.
import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
const base=new URL(fs.existsSync(new URL('../dist/index.html',import.meta.url))?'../dist/':'../',import.meta.url);
const load=name=>import(new URL(name+'.js',base));
const {Atlas,dot,mag,sub}=await load('atlas');
const {bodies,landmarksFor}=await load('planet-data');
const {surfaceLink}=await load('planet-view');
const {face,attitude,lens,ground,trace,projectSpot,wrap,pin,drag,revise,turn}=await load('planet-math');
const {levelFor,groupAt,pointAt,sets,overviewFor,SurfaceTiles}=await load('planet-tiles');
const {maxAt}=await load('planet-regions');
const {regions}=await load('region-index');
const {readHeights,terrainSites,zoneAt,elevation}=await load('terrain');
const {previews}=await load('planet-previews');
const {smallRegion}=await load('first-pass-index');
const atlas=new Atlas();
const json=file=>JSON.parse(fs.readFileSync(new URL(file,import.meta.url),'utf8'));
const sha=buf=>createHash('sha256').update(buf).digest('hex');
const asset=file=>fs.readFileSync(new URL('assets/planets/'+file,base));
const near=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<tol,a+' vs '+b+' within '+tol);
const {inputs,outputs}=json('planet-sources.json');
for(const {url,sha256} of Object.values(inputs)){
  assert.equal(new URL(url).protocol,'https:');
  if(sha256)assert.match(sha256,/^[a-f0-9]{64}$/);
}
const packed=fs.readdirSync(new URL('assets/planets/',base),{recursive:true,withFileTypes:true});
assert.equal(packed.filter(f=>f.isFile()&&/\.(webp|bin)$/.test(f.name)).length,Object.keys(outputs).length);
for(const [path,digest] of Object.entries(outputs)){
  const raw=asset(path);assert.equal(sha(raw),digest,path);
  if(path.endsWith('.webp'))assert.equal(raw.toString('ascii',8,12),'WEBP',path);
}
const rings=asset('saturn-rings.bin');
assert.equal(rings.byteLength,8192);
assert(rings.some((v,i)=>i%2&&v>220)&&rings.some((v,i)=>i%2&&v<8));
assert.equal(Object.keys(previews).length,12);
assert.equal(Object.keys(bodies).length,10);
let count=0;
for(const def of Object.values(bodies)){
  assert.equal(atlas.get(def.id).kind,'planet');
  for(const id of [def.id,def.extra].filter(Boolean)){
    assert(previews[id].startsWith('data:image/webp;base64,'));
    assert(outputs[id+'.webp']);
  }
  for(const [lon,lat,roll] of [def.center,[179.999999,89.998,-93],[-179.999,-89.99,156],[0,0,0]]){
    const t=face(def,[lon,lat,roll]);
    const restored=attitude(t,def);
    near(wrap(restored[0]-lon),0);near(restored[1],lat);near(wrap(restored[2]-roll),0);
    const p=lens(def,t,1440,900,1);
    assert(!projectSpot(p,lon+180,-lat),'backside hidden '+def.id);
    assert(!trace(p,0,0),'sky must not hit '+def.id);
    for(const z of [1,def.limit]){
      const a=lens(def,t,1440,900,z);
      const [x,y]=ground(a,a.cx,a.cy);
      near(x,lon);near(y,lat);
      const v=projectSpot(a,x,y);
      near(v.x,a.cx,1e-5);near(v.y,a.cy,1e-5);
    }
    const pole=turn(t,t.r,Math.PI);
    near(dot(t.n,pole.n),-1);near(mag(pole.n),1);near(dot(pole.r,pole.u),0);
  }
  const t=face(def,def.center),p=lens(def,t,1439,880,1),x=p.cx+66,y=p.cy-61;
  const hit=trace(p,x,y),loc=ground(p,x,y);
  // The same crater must follow a drag and stay at the cursor during zoom.
  const d=drag(t,p,x,y,x+40,y+33),target=projectSpot(revise(p,d),...loc);
  near(target.x,x+40,.001);near(target.y,y+33,.001);
  const q=lens(def,t,1439,880,3);
  const anchored=revise(q,pin(t,q,hit,x,y));
  near(mag(sub(hit,trace(anchored,x,y))),0,1e-6);
  const zoomed=projectSpot(anchored,...loc);
  near(zoomed.x,x,.001);near(zoomed.y,y,.001);
  const seen=new Set();
  for(const spot of def.spots){
    assert(!seen.has(spot.id));seen.add(spot.id);count++;
    const link=surfaceLink(def,spot.id,true);
    near(link.center[0],spot.lon);near(link.center[1],spot.lat);
    assert(link.zoom>=1&&link.zoom<=def.limit);
    assert(maxAt(def,spot.lon,spot.lat,false)<=def.limit);
  }
  assert.equal(surfaceLink(def,'surface,0,91,100,22',true),undefined);
  assert.equal(surfaceLink(def,'surface,NaN,1,9,0',true),undefined);
  assert.equal(surfaceLink(def,'surface,0,1,1,0,70',true).pitch,59);
  assert(surfaceLink(def,'photo',false).photo);
}
assert.equal(count,46);
for(const [q,id] of [['珠峰','everest'],['冥王星的爱心','heart'],['月背','far-side'],['大红斑','red-spot'],['Apollo 11','apollo11'],['土星环侧面','edge']]){
  assert.equal(landmarksFor(q,atlas)[0].spot.id,id,q);
}
assert.equal(landmarksFor('M31',atlas).length,0);
assert.deepEqual(pointAt(-180,0,32),pointAt(180,0,32));
for(const [body,lon,lat,key] of [['moon',23.47,.674,'apollo'],['moon',177.59,-45.46,'change4'],
  ['moon',-11.34,-43.32,'tycho'],['mars',77.45,18.44,'hirise'],['mars',137.44,-4.59,'curiosity'],
  ['mars',-134,18.65,'ctx'],['earth',86.925,27.9881,'earth'],['venus',-165.4,.5,'venus']]){
  assert.equal(groupAt(body,lon,lat,1e8).id,key,key);
  const b=bodies[body],p=lens(b,face(b,[lon,lat,0]),1360,840,b.limit);
  const layer=levelFor(p);assert.equal(layer.group.id,key);assert(layer.z<=sets[key].max);
}
const beijing=lens(bodies.earth,face(bodies.earth,[116.3913,39.9075,0]),1360,840,1780);
const fine=levelFor(beijing),wide=overviewFor(beijing,fine);
assert(wide&&wide.z<fine.z&&wide.group===fine.group&&wide.jobs.length<=4);
assert(wide.jobs.some(j=>j.key===wide.center));
assert(!overviewFor(beijing,{group:sets.earth,z:sets.earth.min}));
assert.equal(groupAt('earth',0,89,1e7).id,'arctic');
assert.equal(groupAt('earth',0,-89,1e7).id,'antarctic');assert(!groupAt('jupiter',0,0,1e7));
for(const id of ['venus','pluto']){
  const params=new URL(sets[id].src(3,0,0)).searchParams;
  assert.equal(params.get('STYLES'),'');
  assert.equal(params.get('BBOX'),'-180,67.5,-157.5,90');
}
// Exercise errors without sending requests to third-party services.
const original=globalThis.fetch;
try{
 for(const [status,expected] of [[503,2],[404,1],[429,1],[200,1]]){
   let calls=0;
   globalThis.fetch=async()=>{calls++;return new Response('not a tile',{status,headers:{'Content-Type':'text/xml'}})};
   const job=wide.jobs[0];
   const queue=new SurfaceTiles(()=>{});
   queue.front=wide;queue.pinned=new Set([job.key]);queue.plan=[job];
   queue.pump();
   await new Promise(resolve=>setImmediate(resolve));
   assert.equal(calls,expected,'requests after HTTP '+status);
   assert(queue.failed.has(job.key));assert.equal(queue.waiting.size,0);queue.clear(true);
 }
}finally{globalThis.fetch=original}
const metadata=json('region-sources.json');
assert.equal(regions.length,metadata.length);
assert.equal(Object.keys(outputs).filter(n=>n.startsWith('regions/')).length,regions.length+1);
for(const [body,group,id,z,x,y,w,h] of regions){
  const file=id+'-'+z+'.webp',row=metadata.find(s=>s.file===file);
  assert(bodies[body].spots.some(s=>s.id===id));
  assert.equal(row.hash,outputs['regions/'+file]);assert.equal(row.inputs.length,w*h);
  row.inputs.forEach((item,i)=>{
    assert.equal(item.url,sets[group].src(z,x+i%w,y+Math.floor(i/w)));
    assert.match(item.sha256,/^[a-f0-9]{64}$/);
  });
}
assert.equal(terrainSites.size,9);
assert.equal(Object.keys(smallRegion).length,terrainSites.size);
for(const [full,id] of Object.entries(smallRegion)){
  assert(terrainSites.has(id));assert(outputs[full.slice('planets/'.length)]);
  assert(outputs['fast/'+id+'.webp']);
}
for(const z of terrainSites.values()){
  const b=bodies[z.body],spot=b.spots.find(s=>s.id===z.id);
  const raw=asset('relief/'+z.id+'.bin');assert.equal(sha(raw),z.sha256,z.id);
  const unzipped=gunzipSync(raw);
  const grid=readHeights(unzipped.buffer.slice(unzipped.byteOffset,unzipped.byteOffset+unzipped.byteLength),z);
  // A lower-resolution response must never fill an unmeasured sample.
  const first=gunzipSync(asset('fast/'+z.id+'.bin'));
  const quick=readHeights(first.buffer.slice(first.byteOffset,first.byteOffset+first.byteLength),{n:z.n/4});
  for(let y=0;y<quick.n;y++)for(let x=0;x<quick.n;x++){
    let total=0,ok=true;
    for(let j=0;j<4;j++)for(let i=0;i<4;i++){
      const sample=grid.values[(y*4+j)*z.n+x*4+i];
      if(!sample)ok=false;
      total+=sample;
    }
    assert.equal(quick.values[y*quick.n+x],ok?Math.round(total/16):0);
  }
  const x=.5+wrap(spot.lon-z.lon)/z.sx,y=.5+(z.lat-spot.lat)/z.sy;
  assert(Number.isFinite(elevation(quick,z,x,y)),z.id+' quick centre');
  const m=elevation(grid,z,x,y);
  assert(Number.isFinite(m)&&m>=z.base&&m<=z.peak,z.id+' measured centre');
  assert.equal(elevation(grid,z,-.1,.5),undefined);
  const link=surfaceLink(b,z.id+',3d',false);
  assert.equal(link.pitch,49);assert.equal(link.zoom,z.zoom);
  assert.equal(zoneAt(b.id,spot.lon,spot.lat,link.zoom).id,z.id);
  assert.equal(new URL(z.link).protocol,'https:');
}
assert.throws(()=>readHeights(new ArrayBuffer(6),{n:3}),/Invalid DEM/);
console.log('Verified 10 globes, '+count+' destinations, drag and zoom projection, '+(regions.length+1)+' image windows and 9 supplemental local elevation grids.');
