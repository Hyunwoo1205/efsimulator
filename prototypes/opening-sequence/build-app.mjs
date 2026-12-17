import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleVenue } from '../opening-stage4/build-venue.mjs';
import { uniformBody } from '../opening-stage3/build.mjs';
import { encodeGLB } from '../opening-stage3/export.mjs';
import { validateMarks } from './marks.mjs';
import { cardMetadata } from './card-input.mjs';
import { splitAssets } from './web-assets.mjs';

const here=fileURLToPath(new URL('.',import.meta.url));
const json=data=>JSON.stringify(data).replaceAll('<','\\u003c');

// Generate the private module and both review pages outside of the app's
// public directory. Keep fictitious preview entries out of the app module.
export async function buildAppOpening(stadium,tools,license,marksFile){
  const {config,code,notices}=await bundleVenue(stadium,tools,license,new URL('app-entry.mjs',import.meta.url));
  delete config.models;
  config.model=encodeGLB(uniformBody()).toString('base64');
  if(marksFile)config.marks=validateMarks(JSON.parse(await readFile(marksFile,'utf8')));
  const source=new URL('../../data/research/current-catalog-observations.json',import.meta.url);
  config.teams=cardMetadata(JSON.parse(await readFile(source,'utf8')));
  const {config:web,files}=splitAssets(config);
  const out=resolve(here,'../../artifacts/app-opening'),dir=resolve(out,'web/opening-3d');
  await mkdir(resolve(dir,'assets'),{recursive:true});
  for(const [name,bytes] of files)await writeFile(resolve(dir,'assets',name),bytes);
  const module=code+'\nconst env={location:{href:import.meta.url},crypto:globalThis.crypto,'+
    'get caches(){return globalThis.caches},fetch:globalThis.fetch.bind(globalThis)};\n'+
    'const {prepare,preload}=venueApp.createRuntime({data:'+json(web)+',env,start:venueApp.start,preload:venueApp.preload});\n'+
    'export {prepare,preload};\n';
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
