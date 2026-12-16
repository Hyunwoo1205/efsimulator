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
