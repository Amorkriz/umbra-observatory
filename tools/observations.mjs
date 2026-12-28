// Usage: node tools/observations.mjs [--write] [--source-dir path to local originals]
// No network required. Source files, if supplied, use the corresponding observation id.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {strict as assert} from 'node:assert';
const root=new URL('../',import.meta.url);
const base=fs.existsSync(new URL('dist/index.html',root))?new URL('dist/',root):root;
const {photos}=await import(new URL('observations.js',base));
const {thumbs}=await import(new URL('thumbnails.js',base));
const {Atlas}=await import(new URL('atlas.js',base));
const {bodies}=await import(new URL('planet-data.js',base));
const {variantOf}=await import(new URL('plates.js',base));
const db=new Atlas();
db.fetch=async name=>{
  const data=fs.readFileSync(new URL('assets/'+name,base));
  if(name.endsWith('.bin'))return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
  return JSON.parse(data);
};
await Promise.all([db.loadStars(),db.loadGalaxies(),db.loadVariables()]);
const digests=JSON.parse(fs.readFileSync(new URL('images.json',import.meta.url)));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const originals=process.argv.includes('--source-dir')?process.argv[process.argv.indexOf('--source-dir')+1]:null;
const stored=fs.readdirSync(new URL('assets/photos/',base)).filter(f=>f.endsWith('.webp')).sort();
assert.deepEqual(stored,Object.keys(photos).map(id=>id+'.webp').sort());
assert.deepEqual(Object.keys(digests).sort(),Object.keys(photos).sort());
const home='https://cogniflux.me/universe/#';
const lines=['# 内置观测影像索引','',
  '此页列出可离线浏览的 '+stored.length+' 张实拍与观测重建图。球面、星环、地表和高程另见[星球影像与实测地形](SURFACES.md)。按坐标调取的在线拼图、滤镜和 MAST 档案另见[在线观测](SKY.md)。点击天体名进入对应观测，点击“资料页”查看观测机构的说明。影像、封面和缩略图沿用各机构及作者的署名与使用条款。页面显示的日期是影像记录的观测日期或时段，横线表示此处未列出。','',
  '站内文件以源图的完整画幅缩放并转为 WebP，保留原始配色。界面的环形标注、引线、坐标和名称可独立开关。未向照片添加星体或生成地形。银河全景可沿银道平移，在部分屏幕上仅展示取景区域。对照档案里的原图可以查看完整画幅。','',
  '下载来源、原始文件与站内文件 SHA-256 分别见 [observations.js](observations.js) 和 [images.json](tools/images.json)。相同照片的缩略图与银河封面沿用本表署名。2MASS、SDSS 动态视场和星表致谢详见 [DATA.md](DATA.md)。','',
  '| 观测 | 设备与波段 | 时间 | 来源与署名 |','|---|---|---|---|'];
for(const [id,p] of Object.entries(photos)){
  const route=id==='alphacentauri'?'rigilkentaurus':id;
  const o=db.get(variantOf[id]||route);
  assert(o,'unknown plate '+id);
  for(const k of ['page','url','rights'])assert.equal(new URL(p[k]).protocol,'https:',id+' '+k);
  for(const k of ['credit','mode','instrument','note'])assert(p[k]?.length,id+' '+k);
  assert(thumbs[id]?.startsWith('data:image/webp;base64,'));
  const bytes=fs.readFileSync(new URL('assets/photos/'+id+'.webp',base));
  assert.equal(sha(bytes),digests[id].webp,id+' WebP checksum');
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.match(digests[id].source,/^[a-f0-9]{64}$/);
  if(originals){
    const file=fs.readdirSync(originals).find(n=>n.split('.')[0]===id);
    assert(file,'missing source '+id);
    assert.equal(sha(fs.readFileSync(path.join(originals,file))),digests[id].source,'source '+id);
  }
  const title=id==='alphacentauri'?'南门二 A / B':o.name;
  lines.push('| ['+title+']('+home+route+(Object.hasOwn(bodies,id)?'@photo':'')+') | '+p.instrument+' · '+p.mode+' | '+(p.date||'—')+' | '+p.credit.replaceAll('|','／')+' [资料页]('+p.page+') · [原图]('+p.url+') · [使用条款]('+p.rights+') |');
}
const file=new URL('OBSERVATIONS.md',root),index=lines.join('\n')+'\n';
if(process.argv.includes('--write'))fs.writeFileSync(file,index);
else assert(fs.readFileSync(file,'utf8')===index,'Run node tools/observations.mjs --write after changing the catalog');
console.log('Verified '+stored.length+' observation files, credits, thumbnails and document links.');
