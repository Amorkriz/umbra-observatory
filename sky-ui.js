import {gaiaNumber,identifySource} from './sources.js';
import {connected,parseDirection,recognizable,identify,directQuery,roundRA,roundDec} from './archive.js';
import {layers,familyOf} from './surveys.js';
import {formatAngle,sampleWidth} from './hips.js';
import {Exposure} from './exposure.js';
const $=id=>document.getElementById(id);
function make(tag,cls,text){
  const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;
}
function button(title,cls,click){
  const b=make('button',cls,title);b.type='button';b.onclick=click;return b;
}
function external(name,url){
  const a=make('a','source',name);
  a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
}
const pretty=c=>roundRA(c.ra)+'°   '+(c.dec>=0?'+':'')+roundDec(c.dec)+'°';
export class SkyUI {
  constructor(panels){
    this.parent=panels;this.preview=new Exposure();
    this.popup=$('skyPanel');
    this.popup.addEventListener('close',()=>{this.listening=null});
    for(const b of $('bands').children)b.onclick=()=>this.choose(b.dataset.band);
    for(const b of document.querySelectorAll('[data-sample]'))b.onclick=()=>this.sample(b.dataset.sample);
    $('skyData').onclick=()=>this.open();
    $('skyRetry').onclick=()=>this.s?.retry();
    $('skyStars').onclick=()=>{
      if(!this.s)return;
      if(!this.s.sources.on&&$('tags').getAttribute('aria-pressed')==='false')$('tags').click();
      this.s.sources.toggle(this.s.view);
    };
    $('lookup').onclick=()=>this.lookup();
    $('search').addEventListener('close',()=>{this.lookupCtrl?.abort();this.input=null});
    panels.plates.onSkyUpdate=s=>{
      if(s&&this.popup.open&&s===this.listening)this.populate(s);
    };
  }
  async sample(id){
    if(id==='m42'||id==='trappist'){
      if(!$('search').open)this.parent.search();
      $('q').value=id==='m42'?'M42':'TRAPPIST-1';
      this.parent.results();this.lookup();return;
    }
    if(!this.parent.atlas.get(id)){
      const before=location.hash;
      await this.parent.atlas.galaxyLoad?.catch(()=>{});
      if(location.hash!==before)return;
    }
    const near=this.parent.atlas.get(id);
    if(!near){
      if(!$('search').open)this.parent.search();
      $('q').value=id==='m31'?'M31':'M51';this.parent.results();this.lookup();return;
    }
    this.parent.navigate(near,{band:id==='m31'?'hst':'webb',magnify:id==='m31'?26:11});
  }
  search(term,filter,hasExact){
    const active=connected()&&!document.body.hasAttribute('data-holes');
    $('skySearch').hidden=!active||!!term||filter!=='all';
    if(this.input!==term){
      this.lookupCtrl?.abort();this.input=term;this.busy=false;
      $('lookup').disabled=false;
      $('lookup').querySelector('span').textContent=(gaiaNumber(term)?'用 Gaia DR3 查询「':'用 MAST 查询「')+term.slice(0,45)+'」';
    }
    this.canFind=active&&!hasExact&&!!(recognizable(term)||gaiaNumber(term))&&!['view','planet','hole'].includes(filter);
    $('lookup').hidden=!this.canFind;
  }
  async lookup(){
    const raw=$('q').value.trim();
    const ref=gaiaNumber(raw);
    if(this.busy||!recognizable(raw)&&!ref)return;
    this.lookupCtrl?.abort();this.busy=true;
    const ctrl=this.lookupCtrl=new AbortController();
    const label=$('lookup').querySelector('span');
    $('lookup').hidden=false;$('lookup').disabled=true;label.textContent=ref?'正在从 VizieR 读取 Gaia 位置…':'正在向 MAST 查询天球坐标…';
    try{
      const o=ref?await identifySource(ref,ctrl.signal):await identify(raw,ctrl.signal);
      if(ctrl.signal.aborted||!$('search').open||$('q').value.trim()!==raw)return;
      if(!o){label.textContent='档案中未识别该名称，请试试编号或坐标';return}
      if(!this.parent.atlas.objects.has(o.id))this.parent.atlas.add([o]);
      this.parent.navigate(this.parent.atlas.get(o.id));
    }catch{
      if(!ctrl.signal.aborted)label.textContent='联机检索暂不可用，点这里重试';
    }finally{
      if(this.lookupCtrl===ctrl){this.busy=false;$('lookup').disabled=false}
    }
  }
  choose(choice){
    const s=this.s;
    if(!s)return;
    if(this.popup.open)this.popup.close();
    this.parent.plates.onBand?.(s,choice);
  }
  switchUI(p,show){
    const s=show&&p.scope;
    this.s=s||null;
    $('skyJump').hidden=!(connected()&&show&&p.key==='milky-way'&&!p.locating);
    $('skyTools').hidden=!s;
    const app=$('observatory');
    app.toggleAttribute('data-telescope',!!s);
    if(!s){
      for(const item of ['band','skyLayer','skyStatus','mission'])delete app.dataset[item];
      return;
    }
    const stars=$('skyStars');
    stars.hidden=!p.view;stars.setAttribute('aria-pressed',String(s.sources.on));
    const srcState=s.sources.status;
    const sourceMessage=({wide:'放大到更小的天区后可点选星源',loading:'正在检索 Gaia 星源…',done:s.sources.items.length?'点蓝圈进入 Gaia 星源':'本视野未找到 Gaia 星源',unavailable:'Gaia 星表连接超时，可关闭后重试'})[srcState];
    stars.title=s.sources.on?sourceMessage||'关闭 Gaia 星源':'标出可点选的 Gaia DR3 星源';
    stars.textContent=s.sources.on?srcState==='loading'?'查询中':'星源 ✓':'星源';
    const k=familyOf(s.choice);
    const {webb,hub,names}=s.status();
    const current=p.dynamic?s.frame(p.view):null;
    const l=current?.layer;
    app.dataset.band=s.choice;app.dataset.skyLayer=l?.key||'';
    app.dataset.skyStatus=p.view?s.state:'overview';app.dataset.mission=l?.family||'';
    for(const b of $('bands').children){
      const mode=b.dataset.band;
      b.hidden=mode==='original'&&!s.original;
      b.setAttribute('aria-pressed',String(mode===k));
      const covered=mode==='webb'?webb:mode==='hst'?hub:null;
      b.classList.toggle('notHere',covered===false);
      b.title=covered===false?'当前中心未匹配此图层，点击复查':({auto:'自动匹配天区与分辨率',webb:'韦布空间望远镜',hst:'哈勃空间望远镜',survey:'深空巡天，可在档案中切换数据源',original:'切回内置观测照片'})[mode];
    }
    const state=$('skyStatus');
    const count=Object.values(s.products).reduce((n,files)=>n+files.length,0);
    $('skyData').querySelector('span').textContent=count?'观测档案 · '+count:'观测档案';
    $('skyData').title='查看望远镜、波段与 MAST 档案图';
    let message='';
    const busy=p.view?s.working:!s.ids&&!s.queryError;
    if(p.view){
      if(s.issue)message=s.issue;
      else if(busy)message=s.trying?'加载 '+s.trying.short+(s.progress?' '+s.progress.done+' / '+s.progress.total:'…'):'按坐标调取影像…';
      else if(s.queryError&&l?.family==='survey')message='覆盖查询超时 · 巡天';
      else if(current?.preview)message='观测预览 · 继续放大';
      else if(current?.order===l?.order&&l&&p.view.scale*1.45<sampleWidth/2**l.order)message='已达图层最高采样';
      else if(!names.length&&l?.family==='survey')message=count?'巡天底图 · 另有单次观测':'此处仅匹配巡天图层';
      else if(p.source?.background)message='局部覆盖 · 叠加巡天底图';
      else if(l)message=(current.cutout?'取景采样 ':'图块采样 ')+Number(p.source.sampling.toPrecision(3))+'″';
    }else{
      if(s.choice==='original')message='内置观测照片';
      else if(busy)message='匹配望远镜覆盖…';
      else if(s.original&&s.o.kind==='star'&&!s.o.sourceId&&s.o.id!=='altair'&&(s.keepPhoto||!names.length))message='保留近照 · 可切换巡天';
      else if(names.length)message=names.join('、')+' · 放大查看';
      else message='放大查看巡天天区';
    }
    if(p.view&&s.sources.on&&sourceMessage&&!busy&&!s.issue)message=sourceMessage;
    state.textContent=message;state.title=message;
    state.classList.toggle('pending',!!busy);
    $('skyRetry').hidden=!(p.view&&!busy&&(s.state==='error'||s.issue.includes('未能')||s.issue.includes('超时')||s.queryError));
  }
  open(){
    const s=this.s;
    if(!s)return;
    this.listening=s;
    $('skyHeading').textContent=s.o.name;
    this.populate(s,true);
    this.popup.showModal();this.popup.scrollTop=0;
    s.loadArchive();
  }
  populate(s,start=false){
    const at=s.geometry.target,plate=this.parent.plates.last;
    const active=plate?.dynamic?plate.source:null;
    const {ids}=s.status();
    const options=$('skyOptions');
    const statusKey=[s.choice,[...(ids||[])].join(','),s.queryError,active?.layer,active?.background?.key].join('|');
    if(start||statusKey!==this.lastOptions){
      const expanded=!start&&options.querySelector('.spectral')?.open;
      this.lastOptions=statusKey;
      const offset=active&&pretty(active.eye)!==pretty(at);
      $('skyAim').textContent='目标 ICRS   '+pretty(at)+(offset?'\n取景中心   '+pretty(active.eye):'')+(active?'  ·  水平视场 '+formatAngle(active.fov):'');
      const head=make('h3','','观测图层');
      const group=make('div','bandGroup');
      const names={webb:'韦布 · 彩图',nir:'NIRCam',miri:'MIRI',niriss:'NIRISS',goods:'哈勃 · GOODS',phat:'哈勃 · PHAT',hst:'哈勃 · 彩图',hstc:'哈勃 · 合成',desi:'DESI DR11',ps1:'Pan-STARRS',decaps:'DECaPS2',dss:'DSS2',mass:'2MASS',wise:'AllWISE',sdss:'SDSS'};
      const list=['webb','nir','miri','niriss','phat','hst','goods','hstc','desi','ps1','decaps','sdss','dss','mass','wise'];
      for(const key of list){
        if(!['dss','mass','wise'].includes(key)&&!ids?.has(key))continue;
        const b=button(names[key],'',()=>this.choose(key==='hst'?'hstPhoto':key));
        b.title=layers[key].label;b.dataset.layer=key;
        b.setAttribute('aria-pressed',String(key===active?.layer));group.append(b);
      }
      const explanation=make('p','layerIntro',active?.note||'按取景中心匹配图层。各仪器的波段、曝光和覆盖范围不同。选择图层可查看对应天区。');
      options.replaceChildren(head,group,explanation);
      const channels=[...(ids||[])].filter(k=>layers[k].filter);
      if(channels.length){
        const extra=make('details','spectral'),plus=make('summary','','按滤镜查看 · '+channels.length);
        extra.append(plus);
        extra.open=expanded||channels.length<6||!!layers[active?.layer]?.filter;
        for(const [family,mission] of [['webb','韦布'],['hst','哈勃']]){
          const keys=channels.filter(key=>layers[key].family===family);
          if(!keys.length)continue;
          const box=make('div','bandGroup');
          for(const key of keys){
            const layer=layers[key],b=button(layer.short,'',()=>this.choose(key));
            b.dataset.layer=key;b.title=layer.note;
            b.setAttribute('aria-pressed',String(active?.layer===key));box.append(b);
          }
          extra.append(make('div','filterMission',mission),box);
        }
        options.insertBefore(extra,explanation);
      }
      if(offset&&active.fov&&plate?.view){
        const center=button('以取景中心重新检索档案','archiveSwitch newField',()=>{
          const w=Math.min(8,Math.max(.003,active.fov*Math.min(1,plate.view.h*.88/plate.view.w)));
          const f=parseDirection(['sky',roundRA(active.eye.ra),roundDec(active.eye.dec),w.toFixed(6),''].join('~'));
          if(f)this.parent.navigate(f,{snap:true,band:'auto',magnify:1});
        });
        options.append(center);
      }
      if(s.sources.on){
        const data=make('p','archiveHint','蓝圈给出 Gaia DR3 星源的 ICRS 坐标，参考历元 2016.0。按 G 星等查询最多 160 条记录，密集区域只画部分标记。自行或观测日期不同会使照片中的位置偏移。');
        data.append(external('Gaia · ESA / VizieR','https://doi.org/10.26093/cds/vizier.1355'));options.append(data);
      }
      if(active){
        const text=make('div','liveSource',active.fullCredit);
        text.append(external('图层资料',active.url),external('天区定位',active.page));
        if(active.background)text.append(external('底图资料',active.background.url));
        options.append(text);
      }
      if(!ids||![...ids].some(k=>layers[k].family!=='survey')){
        options.append(make('p','archiveHint',!ids?s.queryError?'覆盖信息暂不可用。':'正在查询望远镜覆盖…':'取景中心没有匹配的哈勃或韦布拼图，仍可查阅单次观测。'));
      }
    }
    const refs=$('skyReferences');
    const refsKey=JSON.stringify(s.pages);
    if(start||refsKey!==this.refsKey){
      this.refsKey=refsKey;
      const pages=Object.values(s.pages).flat();
      refs.hidden=!pages.length;
      if(pages.length){
        const releases=make('div','pubLinks');
        for(const r of pages)releases.append(external((r.key==='webb'?'Webb ':'Hubble ')+r.id,r.url));
        refs.replaceChildren(make('h3','','覆盖目标坐标的发布资料'),releases);
      }
    }
    const source=$('skyImages');
    const resultsKey=JSON.stringify(s.archiveState);
    if(!start&&resultsKey===this.resultsKey)return;
    this.resultsKey=resultsKey;
    const intro=make('p','archiveHint','按目标坐标查询 NASA / STScI 的公开档案。仅列出部分三级影像产品，方向相交不代表照片中一定能分辨该天体。');
    const container=document.createDocumentFragment();
    container.append(make('h3','','MAST 观测影像'),intro);
    for(const scope of ['JWST','HST']){
      const group=make('section','observations');
      const sourceFiles=s.products[scope],status=s.archiveState[scope];
      const rows=sourceFiles?.slice().sort((a,b)=>Number(a.size>4800000)-Number(b.size>4800000));
      const title=make('div','obsTitle');
      title.append(make('strong','',scope==='JWST'?'韦布  /  JWST':'哈勃  /  HST'),external('查看查询结果',directQuery(scope,at.ra,at.dec)));
      group.append(title);
      if(rows?.length){
        const list=make('div','obsList');
        for(const f of rows){
          const canRead=f.size<(innerWidth<680||navigator.deviceMemory<=4?4800000:12000000);
          const row=canRead?button('','obsRow',()=>this.preview.open(f,at)):external('',f.url);
          row.className='obsRow';row.title=f.file;
          row.append(make('span','',[f.instrument,f.band].filter(Boolean).join(' · ')),
            make('time','',f.date||'未列日期'),make('small','',canRead?'看底片':'原图'));
          list.append(row);
        }
        group.append(list);
      }else if(status==='unavailable'){
        group.append(button('连接超时，重新检索','obsRetry',()=>s.loadArchive()));
      }else group.append(make('p','archiveHint',status==='done'?'本次未查到匹配的公开图像。':'正在查询观测记录…'));
      container.append(group);
    }
    source.replaceChildren(container);
  }
}

