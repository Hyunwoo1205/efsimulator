import assert from 'node:assert/strict';
import test from 'node:test';
import { splitAssets } from '../prototypes/opening-sequence/web-assets.mjs';
import { preload, withPreload } from '../prototypes/opening-sequence/asset-loader.mjs';

const b64=value=>Buffer.from(value).toString('base64');
const source={
  stadium:b64('venue'),model:b64('body'),
  decoder:{'draco_wasm_wrapper.js':b64('script'),'draco_decoder.wasm':b64('wasm')},
  marks:{image:'data:image/png;base64,'+b64('marks'),count:59},
  packs:[{name:'local'}]
};
function fixture(){
  const {config,files}=splitAssets(source);
  const entries=new Map(),calls=[];
  const cache={
    async match(url){return entries.get(url)?.clone();},
    async put(url,res){entries.set(url,res.clone());},
    async delete(key){return entries.delete(key.url??key);},
    async keys(){return [...entries.keys()].map(url=>({url}));}
  };
  const env={
    location:{href:'https://unit.test/pack/index.html'},crypto:globalThis.crypto,
    caches:{open:async()=>cache},
    async fetch(url,options){
      calls.push({url,options});
      assert.equal(options.mode,'same-origin');
      assert.equal(options.redirect,'error');
      assert.match(url,/^https:\/\/unit\.test\/pack\/assets\/[a-f0-9]{64}\.bin$/);
      const bytes=files.get(url.split('/').at(-1));
      return bytes?new Response(bytes):new Response(null,{status:404});
    }
  };
  const fresh=()=>preload(structuredClone(config),env);
  return {env,config,files,cache,entries,calls,fresh};
}

test('T059 inline scene uses original bytes without reading storage or network',async()=>{
  const result=await preload(source,{});
  assert.equal(result.data,source);
  assert.equal(result.stats.mode,'inline');
  assert.throws(()=>splitAssets({...source,model:'?'}),/Invalid bytes/);
});

test('T059 share one preload, hydrate all bytes and reuse across documents',async()=>{
  const {env,config,files,entries,calls,fresh}=fixture();
  const before=structuredClone(config);
  const load=preload(config,env);
  assert.equal(preload(config,env),load);
  const {data,stats}=await load;
  assert.equal(calls.length,5);
  assert.equal(entries.size,5);
  assert.equal(stats.bytes,[...files.values()].reduce((n,b)=>n+b.length,0));
  assert.deepEqual(config,before);
  assert.equal(b64(data.stadium),source.stadium);
  assert.equal(b64(data.model),source.model);
  for(const [k,v] of Object.entries(data.decoder))assert.equal(b64(v),source.decoder[k]);
  assert.deepEqual(data.marks,source.marks);
  assert.deepEqual(data.packs,source.packs);
  const warm=await fresh();
  assert.equal(warm.stats.hits,5);
  assert.equal(warm.stats.bytes,0);
  assert.equal(calls.length,5);
});

test('T059 release decoded source only after the last overlapping scene builder finishes',async()=>{
  const {config,env,calls,entries}=fixture();
  const prefetch=preload(config,env);
  const gate=Promise.withResolvers();
  const slow=withPreload(config,async pending=>{
    assert.equal(pending,prefetch);
    const {data}=await pending;
    await gate.promise;
    return b64(data.model);
  },env);
  const stats=await withPreload(config,async pending=>(await pending).stats,env);
  assert.equal(stats.loaded,5);
  assert.equal(preload(config,env),prefetch);
  gate.resolve();
  assert.equal(await slow,source.model);
  const fresh=preload(config,env);
  assert.notEqual(fresh,prefetch);
  assert.equal((await fresh).stats.hits,5);
  assert.equal(stats.hits,0);
  assert.equal(entries.size,5);
  assert.equal(calls.length,5);
});

test('T059 WebGL setup failure is immediate while the pending download stays shared',async()=>{
  const {config,env,calls,cache}=fixture();
  const gate=Promise.withResolvers();
  env.caches.open=()=>gate.promise;
  const prefetch=preload(config,env);
  await assert.rejects(withPreload(config,()=>{
    throw Error('WebGL unavailable');
  },env),/WebGL unavailable/);
  assert.equal(calls.length,0);
  assert.equal(preload(config,env),prefetch);
  gate.resolve(cache);
  await prefetch;
  const retry=preload(config,env);
  assert.notEqual(retry,prefetch);
  assert.equal((await retry).stats.hits,5);
  assert.equal(calls.length,5);
});

test('T059 a decoding exception releases the original without evicting verified bytes',async()=>{
  const {config,env,calls}=fixture();
  const first=preload(config,env);
  await assert.rejects(withPreload(config,async pending=>{
    await pending;
    throw Error('decode failed');
  },env),/decode failed/);
  const retry=preload(config,env);
  assert.notEqual(retry,first);
  assert.equal((await retry).stats.hits,5);
  assert.equal(calls.length,5);
});

test('T059 delayed cleanup after a rejected preload cannot release a new retry',async()=>{
  const {config,env,calls}=fixture();
  const gate=Promise.withResolvers();
  const invalid={...env,crypto:{}};
  const first=preload(config,invalid);
  const late=withPreload(config,async pending=>{
    try{await pending;}finally{await gate.promise;}
  },invalid);
  await assert.rejects(first,/HTTPS/);
  const retry=preload(config,env);
  assert.notEqual(retry,first);
  gate.resolve();
  await assert.rejects(late,/HTTPS/);
  assert.equal(preload(config,env),retry);
  assert.equal((await retry).stats.loaded,5);
  assert.equal(calls.length,5);
});

test('T059 a corrupt cache hit triggers a single verified reload even with the correct size',async()=>{
  const {calls,entries,fresh}=fixture();
  await fresh();
  const url=calls[1].url;
  const damaged=new Uint8Array(await entries.get(url).arrayBuffer());
  damaged[0]^=1;
  entries.set(url,new Response(damaged));
  const {stats}=await fresh();
  assert.equal(stats.repairs,1);
  assert.equal(stats.hits,4);
  assert.equal(calls.length,6);
  assert.equal(calls[5].url,url);
  assert.equal(calls[5].options.cache,'reload');
  assert.equal((await fresh()).stats.hits,5);
});

test('T059 changed model replaces only its hash after success, respecting other directories',async()=>{
  const {env,entries,files,calls,fresh,config}=fixture();
  await fresh();
  const old='https://unit.test/pack/assets/'+config.assets.model.sha256+'.bin';
  const other=old.replace('/pack/','/different/');
  entries.set(other,new Response('other'));
  const next=splitAssets({...source,model:b64('new body')});
  await assert.rejects(preload(next.config,env),/Missing scene asset/);
  assert.ok(entries.has(old));
  for(const [key,value] of next.files)files.set(key,value);
  const {data,stats}=await preload(next.config,env);
  assert.equal(b64(data.model),b64('new body'));
  assert.equal(stats.hits,4);
  assert.equal(calls.length,7);
  assert.ok(!entries.has(old));
  assert.ok(entries.has(other));
});

test('T059 denied, full or non-cacheable storage still permits verified playback',async()=>{
  for(const policy of ['denied','quota','no-store','no-cache']){
    const {env,fresh,entries,cache}=fixture();
    if(policy==='denied')env.caches.open=async()=>{throw Error('denied');};
    else if(policy==='quota')cache.put=async()=>{throw Error('full');};
    else{
      const fetch=env.fetch;
      env.fetch=async(...args)=>{
        const r=await fetch(...args);
        r.headers.set('cache-control','private, '+policy);
        return r;
      };
    }
    const {data,stats}=await fresh();
    assert.equal(stats.loaded,5);
    assert.equal(entries.size,0);
    assert.equal(b64(data.model),source.model);
  }
});

test('T059 refuse malformed manifests, unavailable integrity checks and bad network bytes',async()=>{
  const {config,files,calls,env,fresh,entries}=fixture();
  await assert.rejects(preload(config,{...env,location:{href:'file:///index.html'}}),/HTTPS/);
  await assert.rejects(preload(config,{...env,crypto:{}}),/HTTPS/);
  await assert.rejects(preload({...config,assets:{...config.assets,model:{sha256:'../unsafe'}}},env),/descriptor/);
  assert.equal(calls.length,0);
  const file=config.assets.model.sha256+'.bin';
  files.set(file,Buffer.from('fake'));
  await assert.rejects(fresh(),/Invalid scene asset: model/);
  assert.ok(![...entries.keys()].some(url=>url.endsWith(file)));
});

test('T059 web scene can omit the optional kit sheet',async()=>{
  const {env}=fixture();
  const {config}=splitAssets({...source,marks:undefined});
  const {data,stats}=await preload(config,env);
  assert.equal(stats.total,4);
  assert.equal(data.marks,undefined);
});
