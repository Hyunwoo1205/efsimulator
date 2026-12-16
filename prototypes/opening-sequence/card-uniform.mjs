import { resolveUniform, snapshotUniform } from './uniforms.mjs';

function trustedCard(value){
  // Check the original authority too. URL normalisation erases explicit :443.
  if(typeof value!=='string'||!/^https:\/\/efimg\.com\//i.test(value))return null;
  try{
    const url=new URL(value);
    return url.origin==='https://efimg.com'&&!url.username&&!url.password?url.href:null;
  }catch{return null;}
}

// Only called on demand by the snapshot adapter. No retries, proxy, remote
// redirects, credentials or persistence. A blocked image leaves the solid kit.
async function readCard(url,signal){
  if(typeof createImageBitmap!=='function'||typeof document==='undefined')return null;
  const response=await fetch(url,{
    signal,mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'
  });
  if(!response.ok||response.redirected||signal.aborted)return null;
  const blob=await response.blob();
  if(signal.aborted||!/^image\/(png|jpeg|webp|avif)$/i.test(blob.type))return null;
  const bitmap=await createImageBitmap(blob);
  try{
    if(signal.aborted||!bitmap.width||!bitmap.height)return null;
    const scale=Math.min(1,240/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    const width=canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    const height=canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const g=canvas.getContext('2d');
    g.drawImage(bitmap,0,0,width,height);
    return g.getImageData(0,0,width,height);
  }finally{bitmap.close();}
}

export async function resolveOpening(snapshot,result,options={}){
  const {signal,readImage=readCard,timeoutMs=1000,color,box}=options;
  if(signal?.aborted)return null;
  const profile=snapshotUniform(snapshot,result,options);
  if(!profile||profile.source==='manual'||profile.source==='club'||profile.source==='card')return profile;
  if(typeof color==='string'&&/^#[a-f\d]{6}$/i.test(color))return resolveUniform({...profile,color});
  if(options.image||profile.source!=='default')return profile;
  const url=trustedCard(snapshot.players.find(player=>player?.id===result.cardId)?.imageUrl);
  if(!url)return profile;

  // Capture identity and selection before awaiting. Even if a custom reader
  // ignores its abort signal, a cancelled opening can never publish a late kit.
  const crop=Array.isArray(box)?box.slice():box;
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  const interrupted=new Promise(resolve=>{
    controller.signal.addEventListener('abort',()=>resolve(null),{once:true});
  });
  signal?.addEventListener('abort',cancel,{once:true});
  const limit=Number.isFinite(timeoutMs)?Math.max(0,Math.min(1000,timeoutMs)):1000;
  const timer=setTimeout(cancel,limit);
  try{
    const image=await Promise.race([readImage(url,controller.signal),interrupted]);
    if(signal?.aborted)return null;
    if(controller.signal.aborted||!image)return profile;
    return resolveUniform(profile,{image,box:crop});
  }catch{
    return signal?.aborted?null:profile;
  }finally{
    clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
  }
}
