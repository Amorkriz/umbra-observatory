// Public MAST registry queries. GitHub Pages and the published mirror use
// the same read-only metadata service as the primary site. Forks may serve
// the two constrained routes themselves; no private key is needed.
const onlineHost=()=>globalThis.location?.hostname||'';
const mirror=()=>['amorkriz.github.io','umbra-observatory.givingspruce9.chatgpt.site'].includes(onlineHost());
const ROOT='https://cogniflux.me/universe/observations/';
export const connected=()=>globalThis.location?.protocol!=='file:'&&globalThis.navigator?.onLine!==false;
const api=()=>mirror()||new URLSearchParams(globalThis.location?.search).get('mast')==='public'?ROOT:'./observations/';
const decRe=/^[+-]?(?:\d{1,3}(?:\.\d{0,10})?|\.\d{1,10})$/;
export const roundRA=n=>(Number(((n%360+360)%360).toFixed(6))%360).toFixed(6);
export const roundDec=n=>Number(n.toFixed(6)).toFixed(6);
export const fieldKinds=['star','galaxy','quasar','field'];
export const isSky=o=>o&&o.id!=='sun'&&o.id!=='milky-way'&&fieldKinds.includes(o.kind);
const nameRE=/^[a-zA-Z0-9][a-zA-Z0-9._ -]{0,63}$/;
export const aliases={
  '猎户座大星云':'M42','猎户座星云':'M42','猎户星云':'M42','蟹状星云':'M1','螃蟹星云':'M1',
  '环状星云':'M57','天琴座环状星云':'M57','鹰状星云':'M16','礁湖星云':'M8','螺旋星云':'NGC 7293',
  '马头星云':'Barnard 33','南环星云':'NGC 3132','船底座星云':'NGC 3372','斯蒂芬五重星系':'HCG 92',
  '昴星团':'M45','昴宿星团':'M45','七姊妹星团':'M45','武仙座球状星团':'M13','船底座伊塔星':'Eta Car',
  '大麦哲伦星云':'LMC','小麦哲伦星云':'SMC','蜘蛛星云':'NGC 2070','塔兰图拉星云':'NGC 2070'
};
const labels={HIIReg:'电离氢区','HII':'电离氢区',Galaxy:'星系','G':'星系','PN':'行星状星云',PlanetaryNeb:'行星状星云',
  'Low-Mass*':'低质量恒星','Cluster*':'星团','Cl*':'星团',SNR:'超新星遗迹','SuperNovaRemnant':'超新星遗迹',Star:'恒星',QSO:'类星体',
  'ClG':'星系团','GlCl':'球状星团',OpCl:'疏散星团','OpenCluster':'疏散星团',Neb:'星云','RNe':'反射星云'};
export function recognizable(input){
  if(typeof input!=='string')return '';
  const name=(Object.hasOwn(aliases,input)?aliases[input]:input).trim().replace(/\s+/g,' ');
  return nameRE.test(name)&&/[a-zA-Z]/.test(name)?name:'';
}
export function field(ra,dec,fov,label='',lookup=''){
  if(!Number.isFinite(ra)||ra<0||ra>=360||!Number.isFinite(dec)||Math.abs(dec)>90||!Number.isFinite(fov)||fov<.003||fov>12)return;
  const valid=recognizable(label);
  const name=valid==='ESO sky'?'银河天区':valid||Number(roundRA(ra))+'° '+Number(roundDec(dec))+'°';
  const id=['sky',roundRA(ra),roundDec(dec),Number(fov.toFixed(6)),valid].join('~');
  // A direction has no measured distance. It is never plotted in 3-D.
  const gaia=/^Gaia DR3 (\d{5,20})$/.exec(valid)?.[1];
  return {id,ra,dec,fov,kind:'field',type:gaia?'Gaia 星源':valid==='ESO sky'?'全天图估计方向':'天区',gaia,latin:gaia?'ICRS · J2016.0':'ICRS · J2000',name,pos:[0,0,0],size:1,lookup,
    aliases:lookup||'',key:valid||'ICRS'};
}
export function parseDirection(raw){
  if(typeof raw!=='string')return;
  if(raw.startsWith('sky~')){
    const a=raw.split('~');
    if(a.length===5&&a.slice(1,4).every(v=>decRe.test(v)))return field(+a[1],+a[2],+a[3],a[4]);
    return;
  }
  const a=raw.trim().replaceAll('°','').replaceAll('−','-').split(/(?:\s*[,，]\s*|\s+)/);
  if(a.length===2&&a.every(s=>decRe.test(s)))return field(+a[0],+a[1],.12);
}
export function archiveQuery(scope,ra,dec){
  if(!['JWST','HST'].includes(scope)||!Number.isFinite(ra)||!Number.isFinite(dec)||Math.abs(dec)>90)throw Error('ICRS');
  return api()+scope+'/'+roundRA(ra)+'/'+roundDec(dec)+'.xml';
}
export function directQuery(scope,ra,dec){
  const q=new URLSearchParams({POS:'CIRCLE '+roundRA(ra)+' '+roundDec(dec)+' 0.0001',CALIB:'3',FORMAT:'image/jpeg',MAXREC:'48',COLLECTION:scope});
  return 'https://mast.stsci.edu/vo-sia/api/v0.1/query?'+q;
}
export async function limited(url,signal,timeout=15000,limit=1200000){
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  if(signal?.aborted)cancel();
  signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,timeout);
  try {
    const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
    if(!response.ok||Number(response.headers.get('Content-Length'))>limit){
      response.body?.cancel().catch(()=>{});
      throw Error('HTTP '+response.status);
    }
    const text=await response.text();
    if(text.length>limit)throw Error('size');
    return text;
  }finally{
    clearTimeout(timer);signal?.removeEventListener('abort',cancel);
  }
}
export async function identify(input,signal){
  const name=recognizable(input);
  if(!name||!connected())return;
  const query=api()+'name/'+name.replaceAll(' ','+')+'.json';
  const response=JSON.parse(await limited(query,signal,17500,70000));
  const row=response.resolvedCoordinate?.[0];
  if(!row||!Number.isFinite(row.ra)||!Number.isFinite(row.decl))return;
  const type=String(row.objectType||'');
  const major=Number(row.majorAxis);
  const width=major>0?Math.min(11,Math.max(.036,major*1.2)):/star|\*/i.test(type)&&!/cluster/i.test(type)?.048:.136;
  const canonical=recognizable(String(row.canonicalName||''))||name;
  const target=field(row.ra,row.decl,width,canonical,name);
  if(!target)return;
  target.type=labels[type]||(/\*/.test(type)?'恒星目标':'观测天区');
  target.latin=String(row.resolver||'MAST').slice(0,22)+' · MAST';
  target.resolver=String(row.resolver||'MAST').slice(0,22);
  target.name=Object.hasOwn(aliases,input)?input:canonical;
  return target;
}
// Only select full-size image previews actually listed by the archive. The
// obs_id and file suffix, not the target name, identify a particular product.
export function product(row,scope){
  if(row.obs_collection!==scope||row.dataproduct_type!=='image'||Number(row.calib_level)!==3||
     !['HST','JWST'].includes(scope)||!row.access_url)return;
  let u;
  try{u=new URL(row.access_url)}catch{return}
  if(u.origin!=='https://mast.stsci.edu')return;
  const uri=u.searchParams.get('uri')||'';
  if(!uri.startsWith('mast:'+scope+'/product/'))return;
  const file=uri.split('/').at(-1);
  if(!/^[\w.-]{3,180}\.jpg$/i.test(file)||/(thumb|weight|_wht|_ctx|_exp|_rms)\b/i.test(file)||file.includes('..'))return;
  const w=scope==='JWST';
  let s3='';
  const jw=file.match(/^(jw\d{5})-(o\d+)_(t\d+)_(nircam|miri|niriss)_[-\w.]+_i2d\.jpg$/i);
  const hs=file.match(/^(hst_\d+_[a-z0-9]+)_(?:acs|wfc3|wfpc2)_\w+_([a-z0-9]{6,9})_dr[cz]\.jpg$/i);
  if(w&&jw)s3='jwst/public/'+jw[1]+'/L3/t/'+jw[2]+'/'+file;
  if(!w&&hs)s3='hst/public/'+hs[2].slice(0,4)+'/'+hs[1]+'/'+file;
  const filter=file.match(/[_-](f\d{3,4}[a-z]{1,3})[_.-]/i)?.[1]?.toUpperCase()||'';
  const mjd=Number(row.t_min);
  const date=mjd>30000&&mjd<150000?new Date((mjd-40587)*86400000).toISOString().slice(0,10):'';
  const url='https://mast.stsci.edu/api/v0.1/Download/file?uri=mast:'+scope+'/product/'+file;
  return {scope,file,url,s3:s3?'https://stpubdata.s3.us-east-1.amazonaws.com/'+s3:'',
    band:filter,instrument:(row.instrument_name||scope).split('/')[0].slice(0,16),target:(row.target_name||'').slice(0,68),date,
    observation:row.obs_id||'',size:Number(row.access_estsize)||0,footprint:row.s_region||''};
}
export async function mast(scope,ra,dec,signal){
  const raw=await limited(archiveQuery(scope,ra,dec),signal,23500,3800000);
  if(!raw.includes('VOTABLE')||raw.includes('<!ENTITY'))throw Error('archive reply');
  const doc=new DOMParser().parseFromString(raw,'application/xml');
  if(doc.querySelector('parsererror,INFO[value="ERROR"]'))throw Error('archive data');
  const names=Array.from(doc.querySelectorAll('TABLE FIELD'),f=>f.getAttribute('name'));
  if(!names.includes('access_url'))throw Error('archive schema');
  const rows=new Map();
  for(const r of doc.querySelectorAll('TABLEDATA TR')){
    const cells=Array.from(r.querySelectorAll('TD'),t=>t.textContent.trim());
    const file=product(Object.fromEntries(names.map((k,i)=>[k,cells[i]||''])),scope);
    if(file&&!rows.has(file.file))rows.set(file.file,file);
  }
  return [...rows.values()].sort((a,b)=>Number(!!b.s3)-Number(!!a.s3)||Number(!!b.band)-Number(!!a.band)||b.date.localeCompare(a.date));
}

