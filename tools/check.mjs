// Offline integrity and navigation checks. Run with Node.js >= 20.
import {strict as assert} from 'node:assert';
import fs from 'node:fs';
const base=new URL(fs.existsSync(new URL('../dist/index.html',import.meta.url))?'../dist/':'../',import.meta.url);
const {Atlas,MW,HOLES,PLANETS,favorites,view}=await import(new URL('atlas.js',base));
const {Camera}=await import(new URL('navigation.js',base));
const atlas=new Atlas();
atlas.fetch=async name=>{
  const data=fs.readFileSync(new URL('assets/'+name,base));
  if(name.endsWith('.bin'))return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
  return JSON.parse(data);
};
await Promise.all([atlas.loadGalaxies(),atlas.loadStars()]);
assert.equal(atlas.n,109399);
assert.equal(atlas.galaxies.length,10057);
assert.equal(atlas.stars.length,459);
assert.equal(new Set(atlas.galaxies.map(g=>g.id)).size,atlas.galaxies.length);
for(const id of Object.values(favorites).flat())assert(atlas.get(id),id);
for(const q of ['Sirius','天狼星','HIP 32349','HD 48915'])assert.equal(atlas.search(q)[0].id,'sirius',q);
assert.equal(atlas.search('NGC 0224')[0].id,'m31');
assert.equal(atlas.search('M87')[0].id,'m87-galaxy');
assert.equal(atlas.search('M87*')[0].id,'m87');
assert(atlas.get('proximacentauri').dist>4&&atlas.get('proximacentauri').dist<4.4);
assert.deepEqual(atlas.get('m87-galaxy').pos,HOLES[1].pos);
for(let i=0;i<atlas.n;i++) {
  const u=atlas.f.subarray(7*i+3,7*i+6);assert(u.every(Number.isFinite));
}
for(const g of atlas.galaxies)assert(g.pos.every(Number.isFinite)&&g.size>0);
globalThis.innerWidth=1440;globalThis.innerHeight=900;
const camera=new Camera(atlas);
for(const [w,h] of [[1440,900],[320,640],[390,844],[800,390],[2048,1580]]) {
  camera.size(w,h);
  const route=[MW,...['universe','supercluster','local','nearby','oort-cloud','kuiper-belt','solar-system'].map(view),
    ...PLANETS,...HOLES,atlas.get('sirius'),atlas.get('m31'),atlas.get('m87-galaxy'),atlas.get('HIP 1')];
  for(const o of route) {
    camera.go(o);
    let frame;
    for(let t=0;t<190;t++){
      frame=camera.update(1/60,t/60);
      assert(Number.isFinite(frame.L)&&frame.pos.every(Number.isFinite));
      if(!camera.flight)break;
    }
    assert.equal(camera.flight,null);
    assert.equal(frame.current.id,o.id,'Unexpected title after jump to '+o.id+' at '+w+'x'+h);
    const p=frame.project(o.pos);
    if(o.kind!=='view'||o===view('nearby'))assert(p&&Math.abs(p.x-w/2)<1.5,o.id);
    assert(Math.abs(frame.L-camera.fit(o))<.0001);
  }
}
for(const file of ['index.html','blackhole.html']){
  const html=fs.readFileSync(new URL(file,base),'utf8');
  for(const [,name] of html.matchAll(/(?:href|src)="\.\/([^"#]+)/g))
    assert(fs.existsSync(new URL(name,base)),'Missing '+name);
}
console.log('OK · star and galaxy catalogs, aliases, camera paths, planet and black hole views, page dependencies');
