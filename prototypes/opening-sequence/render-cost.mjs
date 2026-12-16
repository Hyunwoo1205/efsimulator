// Wall-clock time around JS calls. GPU execution is asynchronous, and a
// canvas copy may wait for prior commands. Never insert a GPU fence here.
const phases=['model','webgl','copy','post'];
export function createFrameCost(now){
  const frame={model:0,webgl:0,copy:0,post:0,calls:0,triangles:0,copies:0,postImages:0,passes:0};
  let last=now();
  function mark(phase){
    const end=now();
    frame[phase]+=end-last;
    last=end;
  }
  // Both the optional still and the main render reset renderer.info.render.
  // Read it immediately after each submission, before any subsequent pass.
  function submitted(info){
    mark('webgl');
    frame.passes++;
    frame.calls+=info.calls;
    frame.triangles+=info.triangles;
  }
  function copied(){
    mark('copy');
    frame.copies++;
  }
  return {frame,mark,submitted,copied};
}

export function createCostSummary(){
  const times=Object.fromEntries(phases.map(name=>[name,[]]));
  const totals={passes:0,calls:0,triangles:0,copies:0,postImages:0};
  let first=null,requests=0,reused=0;
  function sample(frame){
    if(!frame||requests>=65536)return;
    requests++;
    if(frame.reused){reused++;return;}
    first??={...frame};
    for(const key of phases)times[key].push(frame[key]);
    for(const key in totals)totals[key]+=frame[key];
  }
  function report(){
    const drawn=requests-reused;
    if(!requests)return null;
    const timing={};
    for(const key of phases){
      const sorted=times[key].slice().sort((a,b)=>a-b);
      const sum=sorted.reduce((a,b)=>a+b,0);
      timing[key]={mean:drawn?sum/drawn:null,p95:drawn?sorted[Math.ceil(.95*drawn)-1]:null};
    }
    return {requests,drawn,reused,first,timing,totals:{...totals}};
  }
  return {sample,report};
}

// A hit means the same completed image is still in the output canvas.
// The external DOM portrait and the playback clock are updated separately.
export function sameImage(previous,s,w,h,view,profile,linkedFace,preview,aspect){
  return !!previous&&previous.s===s&&previous.w===w&&previous.h===h&&
    previous.view===view&&previous.profile===profile&&previous.linkedFace===linkedFace&&
    previous.preview===preview&&previous.aspect===aspect;
}
