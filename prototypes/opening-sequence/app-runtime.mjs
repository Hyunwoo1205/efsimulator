import { playerGrade } from '../../services/efsimulator-app/lib/catalog-order.mjs';
import { orderSimulatorResults } from '../../services/efsimulator-app/lib/simulator/result-order.mjs';
import { START, END, H, VOLLEY_AT, ease } from './camera.mjs';
import { composedCard } from './composition.mjs';
import { findClub, snapshotUniform, withCatalogKit } from './uniforms.mjs';
import { createAdaptiveQuality, drawingSize } from './playback-quality.mjs';
import { createMeter } from './playback-metrics.mjs';

const volleyTypes=new Set([7,5,8]); // Big Time, Epic, Show Time
const fullMs=(END-START)*1000;
const cutMs=Math.round((VOLLEY_AT-START)*1000);
// Match the rising ball's height at the existing camera cut to the same
// height on the way down. The original bounce, trap and reveal follow.
const omitMs=Math.round((16.17-VOLLEY_AT)*1000);
export function playerFilmTime(playerType,elapsedMs){
  const skip=elapsedMs>=cutMs&&!volleyTypes.has(playerType)?omitMs:0;
  return START+(elapsedMs+skip)/1000;
}

// Use the same leader as the app's visible result. The app owns the picture
// and the entire transaction; the scene only needs the selected shirt.
function profileFor({count,results,players,leaderId,shirt:overlay},data){
  if((count!==1&&count!==10)||results.length!==count)throw Error('Invalid draw count');
  if(leaderId===null&&results.every(r=>r.kind==='standard'))return {standard:true};
  const {result,player}=orderSimulatorResults(results,players)[0];
  if(result.kind!=='special'||!player||player.id!==leaderId)throw Error('Opening leader mismatch');
  // A valid publication replaces the entire print. Never combine its team
  // with an old number. Built-in data is only for legacy publications.
  const current=overlay?.id===leaderId?overlay:null;
  const details=current??{...data.teams?.[leaderId],...data.prints?.[leaderId]};
  if(player.playerType===3){
    const club=findClub(details.team);
    return {trend:true,cardId:leaderId,playerType:3,teamId:club?.id??null};
  }
  const metadata={[leaderId]:details};
  const shirt=snapshotUniform({players},result,{metadata});
  if(!shirt)throw Error('Unavailable opening uniform');
  return {...withCatalogKit(shirt,current?.kit),cardId:leaderId,playerType:player.playerType,grade:playerGrade(player).label};
}

// The former dialog selected one of three films with CSS aspect queries.
// Fit that entire film, centred and at one uniform scale. The stadium can
// extend past the original edges without a new shot or a change of timing.
export function openingFrame(width,height){
  const screen=width/height;
  const aspect=screen<=3/4?9/16:screen<=4/3?4/3:16/9;
  const sx=Math.min(1,aspect/screen),sy=Math.min(1,screen/aspect);
  return {aspect,sx,sy,width:width*sx,height:height*sy};
}

// The host centres its own 240 × 340 DOM card above the canvas. CSS pixels
// are independent of the 3D backing resolution and external image availability.
function place(style,empty,s,{width,height,aspect}){
  if(s<(empty?4.05:17.711)){
    style.visibility='hidden';
    return;
  }
  if(empty){
    const u=ease(4.05,4.99,s);
    const scale=Math.min(height*.68,width*.95)/340*(.76+.24*u);
    style.opacity=String(ease(4.05,4.47,s));
    style.transform='perspective(950px) translateY('+((1-u)*.09-.02)*height+
      'px) rotateY('+(-66*(1-u))+'deg) scale('+scale+')';
    style.setProperty('--glint',(-130+260*ease(4.58,5.88,s))+'%');
  }else{
    const c=composedCard(s,aspect),scale=height/H;
    style.opacity=String(c.opacity);
    style.transform='translate('+(c.x*scale-width/2)+'px,'+(c.y*scale-height/2)+
      'px) rotate('+c.roll+'deg) scale('+(c.w*scale/240)+')';
  }
  style.visibility='visible';
}

// One private module per tab; only quality decisions survive between plays.
// The host supplies a monotonic visible-time clock and owns skip and completion.
export function createRuntime({data,env,start,preload}){
  const adaptive=createAdaptiveQuality();
  async function prepare({input,canvas,layer,signal}){
    signal.throwIfAborted();
    const profile=profileFor(input,data),empty=profile.standard||profile.trend;
    const doc=canvas.ownerDocument,win=doc.defaultView;
    const render=await start(canvas,data,{signal,env});
    if(signal.aborted){
      render.dispose();
      signal.throwIfAborted();
    }
    let crest=false;
    if(profile.trend&&profile.teamId){
      const target=layer.querySelector?.('[data-trend-crest]');
      // Optional artwork must never interrupt the rating or position.
      try { if(target)crest=!!render.paintCrest?.(profile.teamId,target); }
      catch { crest=false; }
    }
    const durationMs=empty?(profile.trend&&!crest?3380:4200):
      fullMs-(volleyTypes.has(profile.playerType)?0:omitMs);
    const meter=createMeter();
    let key=null,level='high',interrupted=doc.hidden,disposed=false,last=-1;
    const interrupt=()=>{interrupted=true;};
    function dispose(){
      if(disposed)return;
      disposed=true;
      signal.removeEventListener('abort',dispose);
      doc.removeEventListener('visibilitychange',interrupt);
      win.removeEventListener('pagehide',interrupt);
      layer.style.visibility='hidden';
      render.dispose();
    }
    function draw(ms){
      if(disposed||last===durationMs)return;
      if(!Number.isFinite(ms)||ms<last||ms<0)throw Error('Invalid opening time');
      const width=canvas.clientWidth,height=canvas.clientHeight,dpr=win.devicePixelRatio||1;
      if(!width||!height)throw Error('Unavailable opening surface');
      const aspect=width/height;
      const next=adaptive.key(empty?'standard':'player',aspect,width,dpr);
      if(next!==key){
        if(key!==null||ms!==0)interrupt();
        key=next;
        level=adaptive.levelFor(key);
      }
      const {w,h}=drawingSize(width,aspect,dpr,true,false,level);
      const elapsed=Math.min(durationMs,ms);
      const s=empty?START+elapsed/1000:playerFilmTime(profile.playerType,elapsed);
      const frame=openingFrame(width,height);
      render(s,w,h,'film',profile,true,'auto',aspect,frame);
      if(disposed)return;
      place(layer.style,empty,s,frame);
      if(profile.trend){
        const style=layer.style;
        style.setProperty('--trend-rating',String(ease(1920,2150,elapsed)));
        style.setProperty('--trend-position',String(ease(2650,2880,elapsed)));
        style.setProperty('--trend-team',String(crest?ease(3380,3610,elapsed):0));
      }
      last=elapsed;
      if(!interrupted){
        meter.sample(elapsed,elapsed/1000);
        if(elapsed===durationMs)adaptive.finish(key,level,meter.report().overall);
      }
    }
    signal.addEventListener('abort',dispose,{once:true});
    doc.addEventListener('visibilitychange',interrupt);
    win.addEventListener('pagehide',interrupt);
    return {durationMs,draw,dispose};
  }
  return {preload:()=>preload(data,env),prepare};
}
