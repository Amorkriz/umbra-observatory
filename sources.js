// A bounded, opt-in cone search for the current view. Keep the 64-bit
// Gaia source identifier as a string throughout, including the share URL.
import {limited,roundRA,roundDec,parseDirection} from './archive.js';
import {direction,angular} from './hips.js';

const server='https://vizier.cfa.harvard.edu/viz-bin/';
const volume='I/355/gaiadr3';
const query={ '-source':volume,'-out.max':160,'-out':'Source,RA_ICRS,DE_ICRS,Gmag,pmRA,pmDE','-sort':'Gmag','-oc.form':'dec' };
export const gaiaLink=id=>server+'VizieR-5?'+new URLSearchParams({'-source':volume,Source:id});
export function coneURL(at,r){
  if(!Number.isFinite(at.ra)||Math.abs(at.dec)>90||!Number.isFinite(at.dec)||r>.25||r<.0001||!Number.isFinite(r))throw Error('cone');
  const coord=roundRA(at.ra)+' '+(at.dec>=0?'+':'')+roundDec(at.dec);
  return server+'asu-tsv?'+new URLSearchParams({...query,'-c':coord,'-c.rd':r.toFixed(6)});
}
export function readSources(text){
  if(!text.includes('#Name: I/355')||text.includes('#ERROR'))throw Error('Gaia catalogue');
  const result=[];
  for(const line of text.split('\n')){
    const [id,a,b,mag,x,y]=line.trim().split('\t').map(s=>s.trim());
    if(!/^\d{5,20}$/.test(id)||!a||!b||!mag||![a,b,mag].every(v=>Number.isFinite(+v)))continue;
    const o=parseDirection('sky~'+a.slice(0,12)+'~'+b.slice(0,12)+'~0.018~Gaia DR3 '+id);
    if(!o||+a<0||+a>=360||Math.abs(+b)>90||+mag<-10||+mag>35)continue;
    o.ra=+a;o.dec=+b;o.gmag=+mag;o.gaia=id;
    o.name='Gaia DR3 '+id;o.type='Gaia 星源';o.latin='ICRS · J2016.0';
    if(x&&y&&Number.isFinite(+x)&&Number.isFinite(+y)){o.pmRa=+x;o.pmDec=+y}
    result.push(o);
    if(result.length>=160)break;
  }
  return result;
}
const cache=new Map();
let enabled=false;
export class Sources{
  constructor(refresh){
    this.refresh=refresh;
    this.on=enabled;
    this.items=[];this.status='';
  }
  stop(){
    clearTimeout(this.timer);this.ctrl?.abort();
  }
  toggle(v){
    enabled=this.on=!this.on;this.stop();
    if(this.on&&v)this.schedule(v);
    this.refresh();
  }
  schedule(v){
    this.stop();
    if(!this.on)return;
    const center=direction(v.t,v.u,v.v),radius=Math.hypot(v.w,v.h)*v.scale*.525;
    if(radius>.25){
      this.status='wide';this.items=[];this.last=null;return;
    }
    const r=Math.max(.0005,radius);
    if(this.last&&angular(this.last.center,center)+r*.95<this.last.r&&this.last.r<r*1.8)return;
    this.status='loading';
    this.timer=setTimeout(()=>this.load(center,r),460);
  }
  async load(center,r){
    const ctrl=this.ctrl=new AbortController();
    const url=coneURL(center,r);
    try{
      let stars=cache.get(url);
      if(!stars){
        const text=await limited(url,ctrl.signal,12200,85000);
        if(ctrl.signal.aborted)return;
        stars=readSources(text);cache.set(url,stars);
        while(cache.size>14)cache.delete(cache.keys().next().value);
      }
      this.items=stars;this.last={center,r};this.status='done';
    }catch{
      if(ctrl.signal.aborted)return;
      this.items=[];this.last=null;this.status='unavailable';
    }
    this.refresh();
  }
  markers(plate){
    if(!this.on||!this.items.length)return;
    const {view,dots,o}=plate,cell=view.w<=680?31:25;
    const blocked=[...plate.marks,...dots].map(d=>d.p);
    let added=0;
    for(const star of this.items){
      if(o.gaia===star.gaia||o.sourceId===star.gaia)continue;
      const p=view.projectICRS(star.ra,star.dec);
      if(!p||p.x<9||p.x>view.w-9||p.y<9||p.y>view.h-9)continue;
      if(blocked.some(b=>Math.hypot(b.x-p.x,b.y-p.y)<cell))continue;
      dots.push({o:star,p});
      blocked.push(p);added++;
      if(added>=(view.w<=680?34:78))break;
    }
  }
}


export function gaiaNumber(input){
  return typeof input==='string'?/^(?:Gaia\s*(?:DR3\s*)?)?(\d{15,20})$/i.exec(input.trim())?.[1]:undefined;
}
export async function identifySource(id,signal){
  if(!/^\d{15,20}$/.test(id))return;
  const params=new URLSearchParams({...query,'-out.max':1,Source:id});
  const text=await limited(server+'asu-tsv?'+params,signal,13900,42000);
  return readSources(text).find(o=>o.gaia===id);
}

