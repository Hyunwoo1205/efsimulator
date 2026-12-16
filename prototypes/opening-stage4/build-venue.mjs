import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEntrance } from './build.mjs';

// Private inputs are supplied at build time only. Never fetch the stadium or
// put user-owned binary files or account identifiers in the source tree.
const variants = new Map([
  ['6b9646b9d563e305d27669e4be8a59f725b1521a16f8b4ef5b84fe5ae55ddfa2','경량형'],
  ['6d20a6d20e73b3d2d3f59a10b2da1d28ba3b18db87efa284dac7221f1e0a78fb','일반형']
]);
const digest=buffer=>createHash('sha256').update(buffer).digest('hex');
export function identify(bytes){
  const sha256=digest(bytes),detail=variants.get(sha256);
  if(!detail)throw Error('Expected r0006 stadium.glb or stadium_lod1.glb');
  return {label:'토트넘 홋스퍼 스타디움',detail,sha256};
}

export async function bundleVenue(source,tools,license,entry){
  const raw=await readFile(source);
  const venue=identify(raw);
  const local=createRequire(resolve(tools,'package.json'));
  const compiler=local('esbuild');
  const three=resolve(dirname(local.resolve('three')),'..');
  const version=JSON.parse(await readFile(resolve(three,'package.json'),'utf8')).version;
  if(version!=='0.180.0'||compiler.version!=='0.25.11')throw Error('Expected three 0.180.0 and esbuild 0.25.11');
  const apache=await readFile(license,'utf8');
  if(!apache.includes('Apache License')||!apache.includes('END OF TERMS AND CONDITIONS'))throw Error('Missing Apache 2.0 notice');
  const notices=await readFile(resolve(three,'LICENSE'),'utf8')+'\nGoogle Draco decoder\n'+apache;
  const js=await compiler.build({
    entryPoints:[fileURLToPath(entry)],
    nodePaths:[resolve(tools,'node_modules')],platform:'browser',bundle:true,format:'iife',
    globalName:'venueApp',write:false,minify:true,target:'es2022',legalComments:'inline'
  });
  const draco=resolve(three,'examples/jsm/libs/draco/gltf');
  const decoder={};
  for(const name of ['draco_wasm_wrapper.js','draco_decoder.wasm']){
    decoder[name]=(await readFile(resolve(draco,name))).toString('base64');
  }
  const config={venue,decoder,stadium:raw.toString('base64'),
    models:[false,true].map(low=>buildEntrance(low).toString('base64'))};
  return {config,notices,code:js.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')};
}

export async function buildVenue(source,tools,license){
  const {config,notices,code}=await bundleVenue(source,tools,license,new URL('venue.mjs',import.meta.url));
  const template=await readFile(new URL('viewer.html',import.meta.url),'utf8');
  const main=template.indexOf('/* STAGE4_START */'),end=template.lastIndexOf('</script>');
  if(main<0||end<=main||!template.includes('/* MODULES */'))throw Error('Stage 4 viewer template changed');
  const start='venueApp.start(mount,'+JSON.stringify(config)+');\n';
  return (template.slice(0,main)+start+template.slice(end))
    .replace('/* MODULES */',()=>code)
    .replace('<!-- VENUE_LOADING -->','<div id="venueLoading" role="status">경기장을 불러오는 중입니다…</div>')
    .replace(/<title>.*?<\/title>/,'<title>Studio XI · 토트넘 홋스퍼 스타디움</title>')
    .replace('</body>',()=>'<script type="text/plain" id="licenses">'+notices.replaceAll('<','&lt;')+'</script>\n</body>');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [source,tools,license='/usr/share/common-licenses/Apache-2.0']=process.argv.slice(2);
  if(!source||!tools)throw Error('Usage: node build-venue.mjs <r0006 GLB> <tools directory> [Apache-2.0 text]');
  const html=await buildVenue(source,tools,license);
  const dir=new URL('../../artifacts/stage4/',import.meta.url);
  await mkdir(dir,{recursive:true});
  const file=new URL('eFsimulator_Tottenham.html',dir);
  await writeFile(file,html);
  console.log(fileURLToPath(file),Buffer.byteLength(html),digest(html));
}
