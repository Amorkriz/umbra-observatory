// Reproducible numerical checks for the continuous camera, without a browser.
import {strict as assert} from 'node:assert';
import {existsSync} from 'node:fs';
const site=new URL(existsSync(new URL('../dist/atlas.js',import.meta.url))?'../dist/':'../',import.meta.url);
const {Atlas,view,MW,mag,sub}=await import(new URL('atlas.js',site));
const {Camera}=await import(new URL('navigation.js',site));
const {EARTH,passage,settle}=await import(new URL('passage.js',site));
globalThis.innerWidth=1440;globalThis.innerHeight=900;
const far=view('universe'),atlas=new Atlas();
const order=['universe','supercluster','local','satellites','milky-way','nearby',
  'oort-cloud','kuiper-belt','solar-system','earth'];
const close=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<tol,a+' != '+b);
let frames=0;
for(const [w,h] of [[1440,900],[390,844],[844,390],[320,640]]){
  const c=new Camera(atlas);
  c.size(w,h);
  const from=c.fit(far),to=c.fit(EARTH);
  const inward=passage(from,to,true),outward=passage(to,from,true);
  close(inward.duration,outward.duration);
  assert(inward.duration>24&&inward.duration<28);
  for(let i=0;i<=1000;i++)close(inward.at(i/1000),outward.at(1-i/1000));
  for(const hz of [30,60,120]){
    c.go(far,{snap:true,save:false});
    for(const target of [EARTH,far]){
      c.go(target,{auto:true,save:false});
      const ids=new Set(),dir=target===EARTH?-1:1;
      const duration=c.flight.duration;
      let n=0;
      while(c.flight){
        assert(n++<hz*30);
        const last=c.pos,angle=c.angles,L=c.logSpan;
        const f=c.update(1/hz,n/hz);
        assert(f.route&&f.pos.every(Number.isFinite)&&Number.isFinite(f.L));
        // Bound the step by elapsed time rather than assuming a 60 Hz screen.
        assert((f.L-L)*dir>=-1e-10&&Math.abs(f.L-L)*hz<1.92);
        assert(mag(sub(c.angles,angle))*hz<.76);
        assert(mag(sub(f.pos,last))*hz/f.span<1.22);
        ids.add(f.current.id);
        frames++;
      }
      assert.deepEqual([...ids],dir<0?order:[...order].reverse());
      close(c.logSpan,c.fit(target));
      close(n/hz,duration,1/hz+1e-8);
      assert(mag(sub(c.pos,c.place(target,c.goal)))/10**c.goal<1e-8);
    }
  }
  c.go(EARTH,{auto:true});
  while(c.logSpan>c.fit(MW)+.32)c.update(1/60,0);
  c.flight.paused=true;
  const before=c.update(0,0);
  for(let i=0;i<20;i++)close(c.update(.1,0).L,before.L);
  c.size(h,w);
  const turn=c.update(.04,0);
  assert(c.flight.paused);
  close(turn.scope,before.scope);
  close(mag(sub(turn.pos,before.pos)),0,1e-6);
  c.interrupt();
  assert(!c.flight);
  const hold=c.update(1/60,0);
  close(hold.L,turn.L);
  close(mag(sub(hold.pos,turn.pos)),0,1e-5);
  c.zoomTo(c.logSpan+.35);
  for(let i=0;i<3;i++)c.update(1/60,0);
  c.zoomTo(c.logSpan-.24);
  for(let i=0;i<90;i++){
    const last=c.logSpan;
    c.update(1/60,0);
    assert(c.logSpan<=last&&c.logSpan>=c.goal);
  }
  close(c.logSpan,c.goal);
}
for(const dt of [1/144,1/60,1/30,.054]){
  let x=10.2,v=0;
  for(let i=0;i<dt**-1*8;i++){
    const [next,speed]=settle(x,v,-8.5,dt,22,3.35);
    assert(next<=x&&next>=-8.5&&Math.abs(next-x)<=3.35*dt+1e-9);
    x=next;v=speed;
  }
  close(x,-8.5);
}
console.log('OK · '+frames+' frames, reversible camera, 30/60/120 Hz, rotation, input handoff and damping');
