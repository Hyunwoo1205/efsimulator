import { validateMarks } from './marks.mjs';
import { reviewData } from './review-packs.mjs';
import { encodeGLB } from '../opening-stage3/export.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { uniformBody } from '../opening-stage3/build.mjs';
import { bundleVenue } from '../opening-stage4/build-venue.mjs';
import { writeWebBuild } from './web-assets.mjs';

const site=new URL('../../services/efsimulator-app/',import.meta.url);

// Use the live catalogue's portrait rules verbatim. Only the two local
// font URLs change for file:// playback. Never copy the site's layout CSS.
export async function portraitCSS(){
  const css=await readFile(new URL('app/globals.css',site),'utf8');
  const selectors=['.portrait','.portrait img,.portrait .card-labels','.portrait img',
    '.portrait .card-labels','.card-overall','.card-position','.card-name'];
  const rules=css.split(/\r?\n/).filter(line=>selectors.includes(line.split('{',1)[0]));
  if(rules.length!==selectors.length||rules.some((rule,i)=>!rule.startsWith(selectors[i]+'{')||!rule.endsWith('}'))){
    throw Error('Check the catalogue Portrait stylesheet before building the opening');
  }
  const faces=await Promise.all(['eFootballStencil-Regular.woff','eFootballSans-Bold.woff'].map(async file=>{
    const url='/fonts/'+file;
    const face=css.match(/@font-face\s*\{[^}]+\}/g)?.find(rule=>rule.includes(url));
    const bytes=await readFile(new URL('public'+url,site));
    if(!face||bytes.toString('ascii',0,4)!=='wOFF')throw Error('Invalid catalogue font '+file);
    return face.replace(url,'data:font/woff;base64,'+bytes.toString('base64'));
  }));
  // Some PNGs have partial alpha. The same small ef. fallback behind the
  // picture is visible through those pixels even after a successful load.
  const fallback=['.portrait-fallback','.portrait-fallback>span','.portrait.featured .portrait-fallback'].map(selector=>{
    const rule=css.split('}').map(s=>s.trim()).find(s=>s.startsWith(selector+'{'));
    if(!rule)throw Error('Missing catalogue rule '+selector);
    return rule+'}';
  });
  return [...faces,...rules,...fallback].join('\n');
}

// Local, self-contained study. Stadium and decoder are supplied only at build time.
export async function buildSequence(source,tools,license='/usr/share/common-licenses/Apache-2.0',marksFile,webDirectory){
  const {config,code,notices}=await bundleVenue(source,tools,license,new URL('scene.mjs',import.meta.url));
  // The viewer computes its pose at the requested time. Keep offline
  // animation tracks in the portable export only.
  delete config.models;
  config.model=encodeGLB(uniformBody()).toString('base64');
  const sourceFile=new URL('../../data/research/current-catalog-observations.json',import.meta.url);
  if(marksFile)config.marks=validateMarks(JSON.parse(await readFile(marksFile,'utf8')));
  Object.assign(config,reviewData(JSON.parse(await readFile(sourceFile,'utf8'))));
  config.initialBatch='mixed';
  const page=await readFile(new URL('viewer.html',import.meta.url),'utf8');
  if(!['/* DATA */','/* MODULES */','/* PORTRAIT */','<!-- NOTICES -->'].every(key=>page.split(key).length===2)){
    throw Error('Unexpected sequence template');
  }
  const css=await portraitCSS();
  const fonts=await readFile(new URL('public/fonts/README.md',site),'utf8');
  const renderPage=payload=>page.replace('/* PORTRAIT */',()=>css).replace('/* MODULES */',()=>code)
    .replace('/* DATA */',()=>JSON.stringify(payload).replaceAll('<','\\u003c'))
    .replace('<!-- NOTICES -->',()=>'<script type="text/plain" id="licenses">'+(notices+'\n'+fonts).replaceAll('<','&lt;')+'</script>');
  if(webDirectory)await writeWebBuild(webDirectory,config,renderPage);
  return renderPage(config);
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const [, , stadium,tools,...args]=process.argv;
  const split=args.indexOf('--web');
  if(split>=0)args.splice(split,1);
  const index=args.indexOf('--marks');
  const marks=index<0?undefined:args.splice(index,2)[1];
  if((index>=0&&!marks)||args.length>1)throw Error('Expected --marks <kit-sheet.json>');
  if(!stadium||!tools)throw Error('Usage: node build.mjs <r0006 GLB> <tool directory> [Apache-2.0 text] [--marks <kit-sheet.json>] [--web]');
  const dir=new URL('../../artifacts/sequence/',import.meta.url);
  const html=await buildSequence(stadium,tools,args[0],marks,split>=0?fileURLToPath(new URL('web/',dir)):undefined);
  await mkdir(dir,{recursive:true});
  const file=new URL('eFsimulator_Sequence.html',dir);
  await writeFile(file,html);
  console.log(fileURLToPath(file),Buffer.byteLength(html));
}
