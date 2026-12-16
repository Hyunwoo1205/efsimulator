import { validateMarks } from './marks.mjs';
import { reviewData } from './review-packs.mjs';
import { encodeGLB } from '../opening-stage3/export.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { uniformBody } from '../opening-stage3/build.mjs';
import { bundleVenue } from '../opening-stage4/build-venue.mjs';

// Local, self-contained study. Stadium and decoder are supplied only at build time.
export async function buildSequence(source,tools,license='/usr/share/common-licenses/Apache-2.0',marksFile){
  const {config,code,notices}=await bundleVenue(source,tools,license,new URL('scene.mjs',import.meta.url));
  // The viewer computes its pose at the requested time. Keep offline
  // animation tracks in the portable export only.
  delete config.models;
  config.model=encodeGLB(uniformBody()).toString('base64');
  const sourceFile=new URL('../../data/research/current-catalog-observations.json',import.meta.url);
  if(marksFile)config.marks=validateMarks(JSON.parse(await readFile(marksFile,'utf8')));
  Object.assign(config,reviewData(JSON.parse(await readFile(sourceFile,'utf8'))));
  const page=await readFile(new URL('viewer.html',import.meta.url),'utf8');
  if(!['/* DATA */','/* MODULES */','<!-- NOTICES -->'].every(key=>page.split(key).length===2)){
    throw Error('Unexpected sequence template');
  }
  return page.replace('/* MODULES */',()=>code).replace('/* DATA */',()=>JSON.stringify(config).replaceAll('<','\\u003c'))
    .replace('<!-- NOTICES -->',()=>'<script type="text/plain" id="licenses">'+notices.replaceAll('<','&lt;')+'</script>');
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const [, , stadium,tools,...args]=process.argv;
  const index=args.indexOf('--marks');
  const marks=index<0?undefined:args.splice(index,2)[1];
  if((index>=0&&!marks)||args.length>1)throw Error('Expected --marks <kit-sheet.json>');
  if(!stadium||!tools)throw Error('Usage: node build.mjs <r0006 GLB> <tool directory> [Apache-2.0 text] [--marks <kit-sheet.json>]');
  const html=await buildSequence(stadium,tools,args[0],marks);
  const dir=new URL('../../artifacts/sequence/',import.meta.url);
  await mkdir(dir,{recursive:true});
  const file=new URL('eFsimulator_Sequence.html',dir);
  await writeFile(file,html);
  console.log(fileURLToPath(file),Buffer.byteLength(html));
}
