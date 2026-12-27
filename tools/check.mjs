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
await Promise.all([atlas.loadStars(),atlas.loadVariables(),atlas.loadGalaxies(),atlas.loadSurvey("twomrs"),atlas.loadSurvey("qsos")]);
assert.equal(atlas.n,109399);
assert.equal(atlas.galaxies.length,10060);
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
const {tracks}=await import(new URL('ephemeris.js',base));
const {coords,projectPlate,plateKey,milkyPlate,survey,comoving}=await import(new URL('astrometry.js',base));
const {photos}=await import(new URL('observations.js',base));
const {mediaFor,variantOf}=await import(new URL('plates.js',base));
assert.equal(Object.keys(photos).length,77);
assert.equal(atlas.twomrs.n,35573);
assert.equal(atlas.qsos.n,62532);
assert.equal(atlas.variables.length,15021);
assert.equal(atlas.variableIds.size,15021);
assert.equal(atlas.variables.filter(x=>!x.period).length,34);
assert.equal(atlas.variables.filter(x=>x.frequency>0).length,15021);
assert.equal(atlas.galaxies.filter(g=>g.m===-1).length,235);
assert.equal(atlas.galaxies.filter(g=>g.m>0).length,39);
for(const [name,id] of Object.entries({'汤博区':'pluto','爱心':'pluto','冥线':'pluto','月亮':'moon','土星环':'saturn',
  '卡西尼环缝':'saturn','木星':'jupiter','M102':'ngc5866','M31':'m31','Hubble V1':'hubble-v1',
  'Gaia DR3 381169658804170880':'hubble-v1','M87*':'m87','黑洞':'sgr'}))assert.equal(atlas.search(name)[0]?.id,id,name);
assert.equal(atlas.get('gaia4649710978813560320').frequency,1.516800642);
assert.equal(atlas.get('gaia4649710978813560320').period,null);
const v=atlas.get('hubble-v1');
assert.equal(v.period,31.4091603);
const pixel=projectPlate(photos['hubble-v1'].wcs,v.ra,v.dec);
assert(Math.abs(pixel.x-.2005)<.001&&Math.abs(pixel.y-.7557)<.001);
assert.deepEqual(Object.values(atlas.regions).map(s=>s.length),[322,185,4227,4552]);
for(const [id,list] of Object.entries(atlas.regions))for(const s of list){
  assert(s.host===atlas.get(id));assert(s.match.x>=0&&s.match.x<=1&&s.match.y>=0&&s.match.y<=1);
  assert.equal(atlas.get(s.id)?.sourceId,s.sourceId,s.id);
}
for(const id of ['sun','earth','saturn','pluto','m31','m33','m51','sgr','m87','sirius','proximacentauri','rigilkentaurus','toliman','antares','betelgeuse','cyg','vega','hubble-v1']){
  const o=atlas.get(id),media=mediaFor(o);
  assert.equal(media.key,plateKey(o));assert.equal(media.remote,undefined);
}
for(const [k,id] of Object.entries(variantOf))assert(mediaFor(atlas.get(id),k).w>0);
for(const [id,x,y] of [['sirius',5261,1654],['antares',3184,1215],['vega',1919,1182],['rigilkentaurus',3791,1477]]){
  const p=milkyPlate(atlas.get(id).pos);assert(Math.abs(p.x*6000-x)<4&&Math.abs(p.y*3000-y)<4);
}
assert.equal(PLANETS.length,10);
for(const p of PLANETS){
  assert.equal(tracks[p.id].path.length,241);
  assert.deepEqual(p.pos,p.track[tracks[p.id].epochIndex]);
  assert(p.range>0&&p.track.every(x=>x.every(Number.isFinite)));
  assert(p.parentDistance>0);
}
assert(Math.abs(atlas.get('pluto').range-35.670707)<.00001);
assert(Math.abs(atlas.get('saturn').range-9.408)<.001);
assert(atlas.get('moon').parentDistance<.003);
assert(Math.abs(coords(atlas.get('sirius')).ra-101.287)<.001);
for(const table of [atlas.twomrs,atlas.qsos]){
  assert(table.xyz.every(Number.isFinite));
  assert.equal(table.index.size,table.n);
  for(let i=0;i<table.n;i+=37){
    const obj=table.object(i);
    for(const key of [obj.id,obj.key])assert.equal(atlas.get(key)?.id,obj.id,key);
    assert(obj.redshift>0&&obj.dist>0&&obj.size>0);
    const url=new URL(survey(obj).url);
    assert(Math.abs(Number(url.searchParams.get('ra'))-obj.ra)<.00001);
    assert(Math.abs(Number(url.searchParams.get('dec'))-obj.dec)<.00001);
  }
}
assert.equal(comoving(0),0);
assert(Math.abs(comoving(1)/1e9-11.1)<.1);
assert.equal(new URL(survey(atlas.get('HIP 1')).url).hostname,'alasky.cds.unistra.fr');
for(const file of ['engine.js','fields.js','plates.js','space-gl.js'])assert(!fs.readFileSync(new URL(file,base),'utf8').includes('Math.random'));
globalThis.innerWidth=1440;globalThis.innerHeight=900;
const camera=new Camera(atlas);
for(const [w,h] of [[1440,900],[320,640],[390,844],[800,390],[2048,1580]]) {
  camera.size(w,h);
  const route=[MW,...['universe','supercluster','local','nearby','oort-cloud','kuiper-belt','solar-system'].map(view),
    ...PLANETS,...HOLES,atlas.get('sirius'),atlas.get('m31'),atlas.get('m87-galaxy'),atlas.get('HIP 1'),atlas.get('hubble-v1'),atlas.regions.smc[2],atlas.twomrs.object(16),atlas.qsos.object(25)];
  for(const o of route) {
    camera.go(o);
    let frame;
    for(let t=0;t<840;t++){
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
await import('./observations.mjs');
await import('./check-sky.mjs');
await import('./check-flight.mjs');
const {checkExplore}=await import('./check-explore.mjs');await checkExplore(atlas,base);
console.log('OK · 232,585 catalog records, coordinates, aliases, camera paths, orbital samples, image registration and page dependencies');
