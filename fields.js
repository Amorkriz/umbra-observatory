// Every vertex corresponds to a catalog row or a single ephemeris vector.
// Sizes and colours below are chart symbols for picking, not surface maps.
import {MW,SUN,PLANETS,HOLES,view,starColor,clamp,blend,mag} from './atlas.js';

export const planetColors=[[.79,.75,.7],[1,.85,.56],[.45,.76,1],[1,.46,.31],[1,.8,.65],[1,.89,.6],[.57,.94,1],[.4,.65,1],[1,.83,.71],[.89,.91,.95]];
export function starField(atlas){
  const a=new Float32Array(atlas.n*8);
  for(let i=0;i<atlas.n;i++){
    const j=7*i,k=8*i;
    const ci=atlas.bytes[28*i+26];
    const c=ci===-128?[.88,.91,.96]:starColor(ci/40);
    const b=clamp((12-atlas.shorts[14*i+12]/100)/11),known=atlas.named.has(i);
    a[k]=atlas.f[j+3];a[k+1]=atlas.f[j+4];a[k+2]=atlas.f[j+5];
    a[k+3]=3.2+9*b*b+(known?5:0);a.set(c,k+4);a[k+7]=.46+.74*b+(known?.46:0);
  }
  return a;
}
export function islands(atlas){
  const data=[];
  for(const g of [MW,...atlas.galaxies]){
    const highlight=g===MW||g.prominent||g.m>0;
    const c=g.style===1?[1,.76,.54]:g.style===2?[.62,.86,1]:[.8,.89,1];
    data.push(...g.pos,highlight?24:4.5+clamp(g.size/21000,0,5),...c,highlight?1.18:.84);
  }
  return new Float32Array(data);
}
export function surveyPoints(set){
  const data=new Float32Array(set.n*8);
  for(let i=0;i<set.n;i++) {
    const k=i*8,j=i*3;
    data[k]=set.xyz[j];data[k+1]=set.xyz[j+1];data[k+2]=set.xyz[j+2];
    const z=set.quasar?clamp(set.data[i*5+2]*.00000022):0;
    data[k+3]=set.quasar?3.6+1.7*z:4.25;
    data[k+4]=set.quasar?.32+.63*z:.85;
    data[k+5]=set.quasar?.78-.31*z:.8;
    data[k+6]=set.quasar?1:.77;
    data[k+7]=set.quasar?.69:.56;
  }
  return data;
}
// At a distance the Sun and the planets occupy a single chart symbol.
// Offer a closer chart before individual disks are far enough apart.
export function solarFocus(f){
  return f.scope>-.98?view('solar-system'):f.scope>-3.58?view('inner-system'):SUN;
}
export function focusMarks(f){
  const marks=[[SUN,[1,.79,.44],74]];
  if(f.L>-.9&&f.L<6.3)marks.push([HOLES[0],[1,.75,.44],49],[HOLES[2],[.54,.73,1],32]);
  if(f.L<-.75)for(const p of PLANETS)marks.push([p,planetColors[p.index],p.id==='moon'?19:29]);
  if(f.inner!==SUN&&f.inner.kind!=='planet'&&f.inner.kind!=='field')marks.push([f.inner,[.65,.85,1],41]);
  return marks;
}

// The first pass shares exact float positions with the full point buffers.
// Names, measurements and hit testing always come from the original catalog.
export function quickFields(buffer){
  const v=new DataView(buffer);
  if(buffer.byteLength<20||v.getUint32(0)!==0x554d4231)throw Error('Invalid first-pass star field');
  let pos=20;
  const result={};
  for(const [i,key] of ['qsos','twomrs','islands','stars'].entries()){
    const n=v.getUint32(4+i*4,true);
    if(!n||n>30000||pos+n*17>buffer.byteLength)throw Error('Incomplete first-pass star field');
    const a=result[key]=new Float32Array(n*8);
    for(let j=0;j<n;j++){
      const k=j*8;
      a[k]=v.getFloat32(pos,true);a[k+1]=v.getFloat32(pos+4,true);a[k+2]=v.getFloat32(pos+8,true);
      a[k+3]=v.getUint8(pos+12)/8;
      a[k+4]=v.getUint8(pos+13)/255;a[k+5]=v.getUint8(pos+14)/255;a[k+6]=v.getUint8(pos+15)/255;
      a[k+7]=v.getUint8(pos+16)/128;
      pos+=17;
    }
  }
  if(pos!==buffer.byteLength)throw Error('Unexpected first-pass version');
  return result;
}

// Share layer visibility with the CPU picker so hidden data never intercepts
// a gesture. Keep off-centre galaxy fields available during a free dive.
export function weights(f){
  const L=f.scope,d=mag(f.pos),wide=!!(f.plane||f.free)&&d>3e5;
  const disk=f.plate?.limb?f.plate.zoom:0;
  const starfield=d<37000||d/f.span<5;
  return {
    qsos:blend(8.24,9.37,L),
    islands:(wide?1:blend(5.02,5.75,L))*blend(10.22,8.47,L),
    stars:starfield?blend(5.1,3.22,L)*(.034+.966*blend(4.06,2.6,L))*blend(-1.58,.96,L):0,
    background:starfield?blend(3.77,1.86,L)*(.87-.47*blend(-.48,-3.32,L))*(1-.76*blend(.13,1.25,disk)):0
  };
}
