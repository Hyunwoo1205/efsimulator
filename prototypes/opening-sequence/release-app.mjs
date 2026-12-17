import { createHash } from 'node:crypto';
import { mkdir,readdir,writeFile } from 'node:fs/promises';
import { basename,relative,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENE_PATH } from '../../services/efsimulator-app/lib/simulator/opening-source.mjs';
import { buildAppOpening } from './build-app.mjs';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

// Use an empty staging area for each release. The review HTML, raw project
// files and any stale hashes left over from older builds cannot be served.
export async function stageRelease({module,notices,files:assets,config}){
  if(!/^\/studio-xi\/scene-c\d+\.js$/.test(SCENE_PATH))throw Error('Unexpected release path');
  const dest=fileURLToPath(new URL('../../artifacts/app-opening/release/studio-xi/',import.meta.url));
  if(Object.keys(config.marks?.clubs??{}).length!==59||!Object.keys(config.teams).length||
      !Object.keys(config.prints??{}).length)throw Error('Missing club artwork, card mapping or prints');
  const files=new Map();
  for(const kind of ['stadium','model','wrapper','wasm','image']){
    const {sha256,size}=config.assets[kind];
    if(!/^[a-f0-9]{64}$/.test(sha256))throw Error('Invalid asset name');
    const name='assets/'+sha256+'.bin';
    const bytes=assets.get(basename(name));
    if(bytes?.length!==size||digest(bytes)!==sha256)throw Error('Changed asset: '+kind);
    files.set(name,bytes);
  }
  files.set(basename(SCENE_PATH),Buffer.from(module));
  files.set('NOTICE.txt',Buffer.from(notices));
  await mkdir(resolve(dest,'assets'),{recursive:true});
  for(const item of await readdir(dest,{recursive:true,withFileTypes:true})){
    const name=relative(dest,resolve(item.parentPath,item.name)).replaceAll('\\','/');
    if(item.isDirectory()&&name==='assets')continue;
    if(!item.isFile()||!files.has(name))throw Error('Unexpected release file: '+name);
  }
  for(const [name,bytes] of files)await writeFile(resolve(dest,name),bytes);
  return {dest,cards:Object.keys(config.teams).length,prints:Object.keys(config.prints).length,
    numbers:Object.values(config.prints).filter(p=>p.number!==null).length,sha256:digest(module),
    bytes:[...files.values()].reduce((n,b)=>n+b.length,0)};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2);
  if(args.length!==5)throw Error('Expected <r0006.glb> <tools> <Apache-2.0> <marks.json> <teams.json>');
  console.log(await stageRelease(await buildAppOpening(...args)));
}
