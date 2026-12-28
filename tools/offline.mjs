// node tools/offline.mjs [output-directory] [optional QR image]
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,join,extname,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
const root=fileURLToPath(new URL('../',import.meta.url));
const site=existsSync(join(root,'dist/index.html'))?join(root,'dist'):root;
const out=resolve(process.argv[2]||'build/UMBRA');
if(out===resolve(site)||out===resolve(root)||out.startsWith(join(site,'assets')+sep))throw Error('Use a separate output folder');
await fs.mkdir(out,{recursive:true});
const types={'.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.json':'application/json','.bin':'application/octet-stream','.mp3':'audio/mpeg'};
const folder=join(site,'assets'),media={};
for(const entry of (await fs.readdir(folder,{recursive:true})).sort()){
  const kind=types[extname(entry)];
  if(!kind||entry==='flight.bin'||entry.split(sep).join('/').startsWith('planets/fast/'))continue;
  const file=join(folder,entry);
  const key=relative(folder,file).split(sep).join('/');
  media[key]='data:'+kind+';base64,'+(await fs.readFile(file)).toString('base64');
}
// Data URLs also keep saved captures origin-clean in file:// mode.
await fs.writeFile(join(out,'media.js'),'globalThis.umbraMedia='+JSON.stringify(media)+';\n');
const bundle=await build({entryPoints:[join(site,'universe.js')],bundle:true,format:'iife',write:false,charset:'utf8',target:'es2022'});
const code=bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const css=await fs.readFile(join(site,'universe.css'),'utf8');
for(const name of ['index','blackhole']){
  let html=await fs.readFile(join(site,name+'.html'),'utf8');
  html=html.replace(/\s*<link rel="(?:modulepreload|preload)"[^>]+>/g,'').replace(/\s*<meta property="og:[^>]+>/g,'')
    .replace(/<script type="module" src="\.\/universe\.js[^"]*"><\/script>/,'')
    .replace(/<link rel="stylesheet" href="\.\/universe\.css[^"]*">/,()=>'<style>'+css+'</style>');
  for(const file of ['space-grotesk.woff2','umbra.svg','galaxy-cover.jpg'])html=html.replaceAll('./assets/'+file,media[file]);
  html=html.replace('</body>',()=>'<script src="./media.js"></script>\n<script>'+code+'</script></body>');
  if(html.includes('type="module"')||!html.includes('src="./media.js"'))throw Error('Check offline entry points');
  await fs.writeFile(join(out,name+'.html'),html);
}
await fs.mkdir(join(out,'assets'),{recursive:true});
for(const name of ['LICENSE','DATA.md','OBSERVATIONS.md','SKY.md','SURFACES.md'])await fs.copyFile(join(root,name),join(out,name));
await fs.copyFile(join(site,'assets/space-grotesk-license.txt'),join(out,'assets/space-grotesk-license.txt'));
if(process.argv[3])await fs.copyFile(process.argv[3],join(out,'UMBRA-Universe-QR.png'));
const text=[
  'UMBRA · 宇宙观测站   /   地表飞行离线版 4.4.0','',
  '完整解压 UMBRA 文件夹，用浏览器打开 index.html。请将 media.js 与两个 HTML 文件放在同一目录。',
  '指向星点或它的名称并滚动放大，反向滚动可在途中掉头。抵达后缩小，或按退格键逐层返回。手机上用双指张开或捏合。',
  '试试从星系群飞进仙女座星系，再进入哈勃变星 V1。也可以进入太阳系，选土星、冥王星或内太阳系。',
  '无标签的星表光点也可选取。空白处围绕指针缩放。按住 Shift 滚动可只调视野，按住 Shift 拖动可平移星图。','',
  '点底部“宇宙”，到达远景后点“地球导览”或按 G。也可以打开帮助，选择“宇宙 → 地球”。',
  '按 G 暂停或继续，按 Esc 停在当前尺度。点倍速切换速度，滚轮或双指缩放随时接管。到达后可点“飞回宇宙”。',
  '飞行镜头沿星表和星历移动。银河为 ESO 全天拼图，地球球面为 NASA 蓝色弹珠及 MODIS 云图。','',
  '八大行星、月球和冥王星可以转动。按住鼠标左键或用单指拖动，滚轮或双指放大局部。按 O 自动环绕。',
  '点“地标”或按 / 搜索珠峰、富士山、月背、大红斑。地标右侧的“斜看”会打开实测高程。左右拖动环绕，上下拖动调角度。',
  '在地球、月球和火星上右键选点，或点“贴地飞行”。也可以按 / 搜“火星 137.487, -4.568”，经度在前，纬度在后。按 T 斜看，R 回到全球。',
  '按 V 切换飞行，拖动转向，滚轮或双指升降。W A S D 移动，Q 下降，E 升高，空格切换巡航，Esc 返回俯视。三维地形需要 WebGL 2 和浏览器解压功能。',
  '地球、月球和火星的离线高程底图覆盖全球，另有 9 组局部高程。离线底图的网格较粗，在区域图以外建议提高飞行高度。在线版会按坐标读取更多测绘产品。',
  '行星云层、雷达图及球面展示均有来源。网纹代表观测缺失。点“实拍”可以对照原始观测图。',
  '拖动照片可平移，滚轮或双指可缩放。按 / 搜索“土星”“爱心”“M31”或天体编号。',
  '土星的“视角”和冥王星的“地标”菜单可打开环缝或冰原近照。点击左下角天体名称查看观测信息。',
  '按 L 开关标注，按 R 复位，按 I 查看档案，按空格轮播精选影像。blackhole.html 是黑洞专题。','',
  '离线包内置星球底图、43 幅区域图、实测高程、77 张观测影像、星表与星历。超出离线范围时会限制倍率。没有独立照片的天体会标出全天图方向或所在星场。',
  '要按坐标读取高分辨率地形与正射图，或查看韦布、哈勃、巡天图、Gaia 星源或 MAST 底片，请打开在线版。离线包不会主动查询这些服务。',
  '星球影像与高程署名见 SURFACES.md。在线来源见 SKY.md。代码许可见 LICENSE。影像署名及观测资料见 OBSERVATIONS.md。数据与许可见 DATA.md。','',
  '地球飞行  https://cogniflux.me/universe/?v=4.4.0#earth@fly,7.82,45.98,1320,12,78',
  '月面飞行  https://cogniflux.me/universe/?v=4.4.0#moon@fly,-20.08,9.62,2200,230,75',
  '火星峡谷  https://cogniflux.me/universe/?v=4.4.0#mars@fly,-59.53,-13.45,2000,37,76',
  '火星近景  https://cogniflux.me/universe/?v=4.4.0#mars@fly,137.487,-4.568,166,189,78',
  '自由探索  https://cogniflux.me/universe/?v=4.4.0#local',
  '环绕土星  https://cogniflux.me/universe/?v=4.4.0#saturn',
  '珠峰地形  https://cogniflux.me/universe/?v=4.4.0#earth@everest,3d',
  '地球导览  https://cogniflux.me/universe/?v=4.4.0#journey',
  '在线观测  https://cogniflux.me/universe/',
  '开源项目  https://github.com/Amorkriz/umbra-observatory',''
];
await fs.writeFile(join(out,'使用说明.txt'),text.join('\n'));
console.log('Offline prepared',out,Object.keys(media).length,'resources');
