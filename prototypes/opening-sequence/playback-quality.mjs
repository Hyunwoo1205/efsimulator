// Only the backing store changes. Keep the CSS size, aperture, card artwork,
// effects and animation clock independent of the selected drawing resolution.
const factors={high:1,balanced:.8,low:.6};
export function drawingSize(width,ratio,dpr,running,scrub,level){
  const bound=scrub?894:running?(width<680?900:1100):1788;
  const available=Math.min(bound,ratio*bound,width*Math.max(1,dpr||1));
  const w=Math.max(2,Math.round(available*factors[level]));
  return {w,h:Math.max(1,Math.round(w/ratio))};
}

// Never reallocate buffers in response to a single late frame. A completed
// uninterrupted 1x playback may lower the *next* automatic run by one step.
// 35 ms admits ordinary jitter around a 30 Hz refresh; this is a policy
// threshold, independent of the 33.3 ms target shown in the measurements.
export function nextLevel(level,{count,p95}){
  if(count<30||p95<=35)return level;
  return level==='high'?'balanced':'low';
}

// A tab starts with no evidence of a slow device. Key decisions by the
// unscaled playback buffer so reducing quality never changes the key.
// A different aperture, raster or empty stage starts with its own history.
export function createAdaptiveQuality(){
  const decisions=new Map();
  function key(mode,ratio,width,dpr){
    const {w,h}=drawingSize(width,ratio,dpr,true,false,'high');
    return (mode==='standard'?'standard':'player')+'@'+ratio+'/'+w+'x'+h;
  }
  const levelFor=id=>decisions.get(id)?.level??'high';
  function finish(id,level,stats){
    if(!id||stats.count<30||!Number.isFinite(stats.p95))return level;
    let next=nextLevel(level,stats);
    let fast=level!=='high'&&stats.p95<=25?(decisions.get(id)?.fast??0)+1:0;
    // Two clean runs leave headroom for a trial one step higher.
    if(fast>=2){
      next=level==='low'?'balanced':'high';
      fast=0;
    }
    decisions.delete(id);
    if(next!=='high')decisions.set(id,{level:next,fast});
    if(decisions.size>16)decisions.delete(decisions.keys().next().value);
    return next;
  }
  return {key,levelFor,finish,clear:()=>decisions.clear()};
}
