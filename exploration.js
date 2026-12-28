// One reversible branch per deliberate gesture. The top entry owns the
// incoming coordinate and the actual view we can fly back to.
import {blend,MW,clamp} from './atlas.js';
import {Crossing} from './crossing.js';
import {cameraPose,connection,fly,frameAt} from './focus.js';
import {canDive,identify,openField} from './picking.js';

export class Exploration{
  constructor({app,port,camera,plates,overlay,atlas,motion,request,view,renderers,
    takeControl,address,restoreAddress,zoom,notice}){
    Object.assign(this,{app,camera,plates,overlay,atlas,motion,request,view,renderers,
      takeControl,address,restoreAddress,zoom,notice});
    this.crossing=new Crossing(port,plates);
    this.clear();
  }
  get branch(){
    const c=this.camera;
    if(c.flight)return c.flight.link;
    const link=c.history.at(-1)?.link;
    return link?.subject.id===c.target.id?link:null;
  }
  clear(){
    this.pending=this.rewind=this.burst=null;
    this.plates.clearForecast();
  }
  trim(){this.crossing.trim(this.camera.history)}
  // A point from the small cold-start buffer has coordinates, but no
  // invented identifier. Wait for the matching row in the original table.
  loaded(done=false){
    const hit=this.pending;
    if(!hit)return;
    const o=identify(this.atlas,hit.wait);
    if(o){
      this.pending=null;
      this.enter({...hit,wait:null,o});
    }else if(done){
      this.pending=null;this.notice('未能读取这颗天体的星表记录，请重试');
    }
  }
  enter(hit){
    const f=this.view(),c=this.camera,p=this.plates;
    if(!f||!hit||c.flight?.link)return false;
    if(hit.wait){
      this.takeControl();
      this.pending=hit;this.notice('正在匹配星表坐标…',1300);
      this.loaded();return true;
    }
    if(!canDive(hit,f))return false;
    const home=this.takeControl();
    const link=connection(c,f,hit),last=p.last;
    link.home=home;
    link.shift={dx:p.dx,dy:p.dy};
    if(last?.view)link.sky={id:last.o.id,choice:last.scope.choice,focus:last.view.eye};
    const {engine,canvas}=this.renderers();
    this.crossing.retain(link,f,engine,canvas);
    p.register(link,f.plate);
    c.remember();
    const entry=c.history.at(-1);
    entry.link=link;
    this.trim();
    this.pending=this.rewind=null;
    p.clearForecast();p.reset();p.preset=null;
    if(hit.o.kind==='planet')p.planets?.start(hit.o);
    delete p.variants[hit.o.id];
    p.preload(hit.o);p.forecast(hit.o,f);
    fly(c,link,1,this.motion.matches);
    this.address(hit.o);this.request();
    return true;
  }
  // Changing wheel direction reverses the live easing clock. A short
  // velocity ramp removes the kink even at the fastest part of a flight.
  steer(dir,amount){
    const c=this.camera,g=c.flight;
    if(!g?.link)return false;
    if(g.sign!==dir||g.paused)fly(c,g.link,dir,this.motion.matches);
    else g.gain=clamp(g.gain+amount*1.44,1,1.9);
    this.request();return true;
  }
  back(){
    if(this.steer(-1,0))return true;
    const link=this.branch;
    if(!link)return false;
    this.takeControl();
    const c=this.camera,p=this.plates;
    p.planets?.cancel();
    this.pending=null;
    if(Math.abs(c.logSpan-link.to.L)>.002&&!this.motion.matches){
      this.rewind=link;p.recenter();c.zoomTo(link.to.L,false,'scrub');
      this.request();return true;
    }
    this.rewind=null;
    // At photo scale the user may have panned before turning back.
    link.pan=[p.dx,p.dy];
    link.arrival=cameraPose(c);
    link.turn=c.angles.map((a,i)=>a-link.to.a[i]);
    link.drift=c.pos.map((v,i)=>v-link.to.pos[i]);
    p.returning=false;p.pendingZoom=null;
    fly(c,link,-1,this.motion.matches);
    this.request();return true;
  }
  update(f){
    const c=this.camera,p=this.plates,g=f.free,end=c.landed;
    if(end){
      const {link,sign}=end;
      this.rewind=null;
      p.clearForecast();
      if(sign<0){
        if(c.history.at(-1)?.link===link)c.history.pop();
        this.crossing.restore(link);this.restoreAddress(link.home);
      }else this.address(c.target);
      // Ignore the tail of a trackpad fling, but allow a new target or
      // the opposite direction without imposing a dead time.
      if(this.burst)this.burst.landed=sign;
    }
    if(g){
      const {link,k}=g;
      f.aim={x:f.cx+link.x*f.h*(1-k),y:f.cy-link.y*f.h*(1-k)};
      if(link.pan){
        const n=blend(.62,1,g.q);
        p.dx=n*link.pan[0];p.dy=n*link.pan[1];
      }
    }
    const state=g?g.sign>0?'in':'out':this.rewind?'out':this.branch?'near':'';
    if(this.state!==state){
      this.state=state;
      if(state)this.app.dataset.exploring=state;
      else this.app.removeAttribute('data-exploring');
    }
    if(this.rewind&&!f.changing&&Math.abs(f.L-this.rewind.to.L)<.002)this.back();
  }
  draw(f,photos){this.crossing.show(f,photos)}
  step(delta){
    if(this.steer(-Math.sign(delta),Math.abs(delta)))return;
    this.burst=null;
    if(delta>0&&this.branch&&this.camera.logSpan>=this.branch.to.L-.005){this.back();return}
    this.zoom(delta);
  }
  wheel(delta,x,y,{precise=false,mark,touch=false,chart=true,manual=false}={}){
    const f=this.view(),c=this.camera;
    if(!f||!delta||!Number.isFinite(delta))return;
    const now=performance.now(),dir=-Math.sign(delta);
    const old=this.burst;
    // A two-finger gesture has explicit boundaries. A slow image decode
    // must never turn the same pinch into a second navigation step.
    if(touch&&old?.landed)return;
    const moved=old&&Math.hypot(old.x-x,old.y-y)>(touch?34:14);
    if(!old||!touch&&now-old.at>(precise?235:182)||moved||old.dir!==dir){
      this.burst={dir,x,y,amount:0};
    }
    const b=this.burst;
    b.at=now;b.amount+=Math.abs(delta);
    if(b.landed===dir)return;
    if(b.amount<(precise?.006:.002))return;
    if(this.steer(dir,Math.abs(delta)))return;
    const link=this.branch;
    if(this.rewind&&dir<0)return;
    this.rewind=null;
    if(dir<0&&link&&c.logSpan>=link.to.L-.006){
      if(b.closeUp){
        b.extra=(b.extra||0)+Math.abs(delta);
        if(touch||b.extra<.18)return;
      }
      this.back();return;
    }
    if(dir>0&&chart&&!manual&&!b.checked){
      b.checked=true;
      const hit=mark?.hit||this.overlay.hit(f,x,y,touch?13:8)||openField(f,x,y);
      if(this.enter(hit))return;
    }
    if(this.pending&&dir>0)return;
    this.pending=null;
    // Outside a photo, lock an empty pixel to its own focal-plane point.
    // Stop the optional Earth tour before changing the free camera.
    if(chart&&dir>0&&f.plate?.o===MW&&f.plate.alpha>.49)c.skyChart=true;
    if(chart&&(!link||link.subject.kind==='view')&&(!f.plate||f.plate.alpha<.02)){
      c.interrupt();frameAt(c,f,x,y);
    }
    if(dir<0&&link)b.closeUp=true;
    this.zoom(delta,false,x,y,precise);
  }
}
