// One meter per uninterrupted run. rAF timestamps are in milliseconds;
// the scene clock is in clip seconds, including at reduced playback speed.
// Allow even a 0.25x, 19 s clip at 800 Hz, but bound malformed streams.
const maxFrames=65536;
const epsilon=1e-6;

function summary(intervals){
  const count=intervals.length;
  const ordered=intervals.slice().sort((a,b)=>a-b);
  let over50=0,over100=0;
  for(const ms of ordered){
    if(ms>50+epsilon)over50++;
    if(ms>100+epsilon)over100++;
  }
  const p95=count?ordered[Math.ceil(95*count/100)-1]:null;
  return {count,p95,max:count?ordered[count-1]:null,over50,over100};
}

export function createMeter({wide=false}={}){
  const overall=[],volley=[],reveal=[];
  // The original wide shot uses cardAt's shorter opacity ramp.
  const fadeEnd=wide?14.737:14.831;
  let frames=0,fadeFrames=0,lastMs=-1,lastTime=-1;
  function sample(ms,elapsed){
    if(frames>=maxFrames||!Number.isFinite(ms)||!Number.isFinite(elapsed)||
      ms<0||elapsed<0||elapsed>19||ms<=lastMs||elapsed<=lastTime)return false;
    if(frames){
      const gap=ms-lastMs;
      overall.push(gap);
      // Keep the full interval for any positive overlap. A stall can span
      // a whole scene without a single callback inside it.
      if(lastTime<13.63&&elapsed>11.08)volley.push(gap);
      if(lastTime<14.9&&elapsed>14.7)reveal.push(gap);
    }
    if(elapsed>14.711&&elapsed<fadeEnd)fadeFrames++;
    frames++;
    lastMs=ms;
    lastTime=elapsed;
    return true;
  }
  function report(){
    return {frames,overall:summary(overall),volley:summary(volley),reveal:summary(reveal),fadeFrames};
  }
  return {sample,report};
}
