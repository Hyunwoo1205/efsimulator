import { createHash } from 'node:crypto';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Split only the build-time 3D data. Leave the fixed roster and early
// result controls in the entry document so they also work on a cache miss.
export function splitAssets(source){
  const {decoder,stadium,model,marks,...rest}=source;
  const files=new Map(),assets={};
  const add=(kind,raw)=>{
    const bytes=Buffer.from(raw,'base64');
    if(!bytes.length||bytes.toString('base64')!==raw)throw Error('Invalid bytes for '+kind);
    const sha256=createHash('sha256').update(bytes).digest('hex');
    assets[kind]={sha256,size:bytes.length};
    files.set(sha256+'.bin',bytes);
  };
  add('stadium',stadium);add('model',model);
  add('wrapper',decoder['draco_wasm_wrapper.js']);add('wasm',decoder['draco_decoder.wasm']);
  const config={...rest,assets};
  if(marks){
    const [prefix,raw]=marks.image.split(',');
    add('image',raw);
    config.marks={...marks,image:prefix+','};
  }
  return {config,files};
}

export async function writeWebBuild(directory,source,page){
  const {config,files}=splitAssets(source);
  const dest=resolve(directory,'assets');
  await mkdir(dest,{recursive:true});
  await Promise.all([...files].map(([name,bytes])=>writeFile(resolve(dest,name),bytes)));
  await writeFile(resolve(directory,'index.html'),page(config));
}
