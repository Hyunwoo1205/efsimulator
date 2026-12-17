import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleVenue } from '../opening-stage4/build-venue.mjs';
import { uniformBody } from '../opening-stage3/build.mjs';
import { encodeGLB } from '../opening-stage3/export.mjs';
import { validateMarks } from './marks.mjs';
import { cardMetadata } from './card-input.mjs';
import { findClub } from './uniforms.mjs';
import { splitAssets } from './web-assets.mjs';

const here=fileURLToPath(new URL('.',import.meta.url));
const json=data=>JSON.stringify(data).replaceAll('<','\\u003c');

// The release uses only IDs in the published packs. Project only the exact
// card's kit. Never ship a raw player record or infer a club from a name.
export function releaseTeams(mappings,teams){
  const table={};
  for(const {memberIds} of mappings){
    for(const id of memberIds){
      if(typeof id!=='string'||!/^\d+$/.test(id))throw Error('Expected a string card ID');
      const kit=findClub(teams[id]?.team);
      if(kit)table[id]={team:kit.club};
    }
  }
  if(!Object.keys(table).length)throw Error('No matching club kits');
  return table;
}

// Keep the print independent of the atlas. A country or an unlisted club
// still gets its own nameplate. Compare the raw team before alias resolution.
// Only the two display values, never the research sources, reach the browser.
export function releasePrints(mappings,teams,{cards,sources}){
  const prints={};
  for(const {memberIds} of mappings)for(const id of memberIds){
    if(typeof id!=='string'||!/^\d+$/.test(id))throw Error('Expected a string card ID');
    if(!Object.hasOwn(cards,id))continue;
    const [team,shirtName,number,basis,index]=cards[id];
    if(!team||team!==teams[id]?.team)throw Error('Print team mismatch for '+id);
    if(typeof shirtName!=='string'||!shirtName.trim()||shirtName.trim()!==shirtName||
       /[<>\p{Cc}\p{Cf}\p{Cs}]/u.test(shirtName)||Array.from(shirtName).length>36||
       !['shirt','roster','unverified'].includes(basis)||
       (number!==null&&(!Number.isInteger(number)||number<1||number>99))||
       (basis==='unverified'?number!==null:
         !Number.isInteger(index)||!sources[index]?.startsWith('https://')))
      throw Error('Invalid print for '+id);
    prints[id]={shirtName,number};
  }
  return prints;
}

// Keep both review pages and the raw inputs outside of the served tree.
export async function buildAppOpening(stadium,tools,license,marksFile,teamFile){
  const {config,code,notices}=await bundleVenue(stadium,tools,license,new URL('app-entry.mjs',import.meta.url));
  delete config.models;
  config.model=encodeGLB(uniformBody()).toString('base64');
  if(marksFile)config.marks=validateMarks(JSON.parse(await readFile(marksFile,'utf8')));
  const source=new URL('../../data/research/current-catalog-observations.json',import.meta.url);
  config.teams=cardMetadata(JSON.parse(await readFile(source,'utf8')));
  if(teamFile){
    const packs=new URL('../../data/research/catalog-sale-mappings.json',import.meta.url);
    const {mappings}=JSON.parse(await readFile(packs,'utf8'));
    const teams=JSON.parse(await readFile(teamFile,'utf8'));
    const book=new URL('shirt-prints.json',import.meta.url);
    config.teams=releaseTeams(mappings,teams);
    config.prints=releasePrints(mappings,teams,JSON.parse(await readFile(book,'utf8')));
  }
  const {config:web,files}=splitAssets(config);
  const module=code+'\nconst env={location:{href:import.meta.url},crypto:globalThis.crypto,'+
    'get caches(){return globalThis.caches},fetch:globalThis.fetch.bind(globalThis)};\n'+
    'const {prepare,preload}=venueApp.createRuntime({data:'+json(web)+',env,start:venueApp.start,preload:venueApp.preload});\n'+
    'export {prepare,preload};\n';
  if(teamFile)return {module,notices,files,config:web};
  const out=resolve(here,'../../artifacts/app-opening'),dir=resolve(out,'web/opening-3d');
  await mkdir(resolve(dir,'assets'),{recursive:true});
  for(const [name,bytes] of files)await writeFile(resolve(dir,'assets',name),bytes);
  await writeFile(resolve(dir,'scene.mjs'),module);
  await writeFile(resolve(dir,'NOTICE.txt'),notices);
  const local=createRequire(resolve(tools,'package.json'));
  const compiler=local('esbuild');
  const host=await compiler.build({
    stdin:{resolveDir:here,contents:
      "export {createOpeningInput, playOpening} from '../../services/efsimulator-app/lib/simulator/opening.mjs';"+
      "export {orderSimulatorResults} from '../../services/efsimulator-app/lib/simulator/result-order.mjs';"},
    platform:'browser',bundle:true,format:'iife',globalName:'appHost',write:false,minify:true,target:'es2022'
  });
  const template=await readFile(resolve(here,'app-preview.html'),'utf8');
  for(const key of ['/* DATA */','/* MODULES */','<!-- NOTICES -->']){
    if(template.split(key).length!==2)throw Error('Invalid preview placeholder: '+key);
  }
  function page(inline){
    const loader="const loadScene=()=>import('./opening-3d/scene.mjs');\n"+
      "const venueApp={createRuntime:()=>({preload:async()=> (await loadScene()).preload(),"+
      "prepare:async opts=>{const scene=await loadScene();opts.signal.throwIfAborted();return scene.prepare(opts)}})};\n";
    const js=host.outputFiles[0].text+'\n'+(inline?code:loader)+'\n';
    return template.replace('/* MODULES */',()=>js.replace(/<\/script/gi,'<\\/script'))
      .replace('/* DATA */',()=>json(inline?config:{}))
      .replace('<!-- NOTICES -->',()=>'<script type="text/plain" id="licenses">'+notices.replaceAll('<','&lt;')+'</script>');
  }
  await writeFile(resolve(out,'eFsimulator_C144.html'),page(true));
  await writeFile(resolve(out,'web/index.html'),page(false));
  return out;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const args=process.argv.slice(2);
  if(args.length<3||args.length>4)throw Error('Expected <r0006.glb> <tool-directory> <Apache-2.0> [kit-sheet.json]');
  console.log(await buildAppOpening(...args));
}
