// The private web build stores only immutable scene bytes, never draws,
// portraits, user files or session data. The single-file viewer needs no I/O.
const name='studio-xi-opening-v1';
const wrapper='draco_wasm_wrapper.js',wasm='draco_decoder.wasm';
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const inflight=new WeakMap();

function encode(bytes){
  if(bytes.toBase64)return bytes.toBase64();
  const pieces=[];
  for(let i=0;i<bytes.length;i+=16384)pieces.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
  return btoa(pieces.join(''));
}

async function load(data,env){
  const {assets,marks}=data;
  const kinds=['stadium','model','wrapper','wasm',...(marks?['image']:[])];
  const root=new URL('./assets/',env.location.href);
  if(!/^https?:$/.test(root.protocol)||!env.crypto?.subtle)throw Error('Use HTTPS or localhost for the private asset build');
  const urls=new Set();
  const jobs=kinds.map(kind=>{
    const {sha256,size}=assets[kind]??{};
    if(!/^[a-f0-9]{64}$/.test(sha256)||!Number.isSafeInteger(size)||size<1)
      throw Error('Invalid asset descriptor');
    const url=new URL(sha256+'.bin',root).href;
    urls.add(url);
    return {kind,url,sha256,size};
  });
  const stats={mode:'web',total:jobs.length,hits:0,loaded:0,stored:0,repairs:0,bytes:0};
  let cache;
  try{cache=await env.caches.open(name);}catch{/* Blocked storage: still use the verified response. */}
  async function get({kind,url,sha256,size}){
    async function verify(response){
      if(response.status!==200||response.redirected)throw Error('Missing scene asset: '+kind);
      const bytes=new Uint8Array(await response.arrayBuffer());
      if(bytes.length!==size||hex(new Uint8Array(await env.crypto.subtle.digest('SHA-256',bytes)))!==sha256)
        throw Error('Invalid scene asset: '+kind);
      return bytes;
    }
    let bad=false;
    if(cache){
      try{
        const hit=await cache.match(url);
        if(hit){
          const bytes=await verify(hit);
          stats.hits++;
          return bytes;
        }
      }catch{
        bad=true;stats.repairs++;
        try{await cache.delete(url);}catch{/* Never reuse unverified bytes. */}
      }
    }
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),20000);
    let bytes,response;
    try{
      response=await env.fetch(url,{signal:controller.signal,mode:'same-origin',redirect:'error',
        credentials:'same-origin',cache:bad?'reload':'default'});
      bytes=await verify(response);
    }finally{clearTimeout(timeout);}
    stats.bytes+=size;stats.loaded++;
    if(cache&&!/\bno-(store|cache)\b/i.test(response.headers.get('cache-control')??'')){
      try{
        await cache.put(url,new Response(bytes,{headers:{'Content-Type':'application/octet-stream'}}));
        stats.stored++;
      }catch{/* A full or read-only cache cannot cancel the current opening. */}
    }
    return bytes;
  }
  const [stadium,model,js,code,image]=await Promise.all(jobs.map(get));
  // Only discard this build directory's obsolete hashes once all current
  // assets are safe. Other viewers on this origin may use the same cache.
  if(cache&&stats.hits+stats.stored===jobs.length){
    try{
      const obsolete=(await cache.keys()).filter(({url})=>url.startsWith(root.href)&&
        /^[a-f0-9]{64}\.bin$/.test(url.slice(root.href.length))&&!urls.has(url));
      await Promise.all(obsolete.map(key=>cache.delete(key)));
    }catch{/* Cleanup is opportunistic. */}
  }
  const hydrated={...data,stadium,model,decoder:{[wrapper]:js,[wasm]:code}};
  if(marks)hydrated.marks={...marks,image:marks.image+encode(image)};
  return {data:hydrated,stats};
}

// Forget only the matching in-memory work. A late consumer of a failed load
// must not evict its replacement or touch the verified browser cache.
function release(data,job){
  if(inflight.get(data)===job)inflight.delete(data);
}

function jobFor(data,env){
  const current=inflight.get(data);
  if(current)return current;
  const promise=data.assets?load(data,env):Promise.resolve({data,stats:{mode:'inline'}});
  const job={promise,users:0};
  inflight.set(data,job);
  promise.catch(()=>release(data,job));
  return job;
}

// The selection hook can start a load before the renderer is created.
export function preload(data,env=globalThis){
  return jobFor(data,env).promise;
}

export async function withPreload(data,consume,env=globalThis){
  const job=jobFor(data,env);
  job.users++;
  try{
    return await consume(job.promise);
  }finally{
    // A WebGL setup error can precede the download. Propagate that error
    // immediately and keep sharing the pending load until it settles.
    job.users--;
    if(job.users===0){
      const done=()=>{if(job.users===0)release(data,job);};
      job.promise.then(done,done);
    }
  }
}
