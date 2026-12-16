import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cardURL,createCardFace } from '../prototypes/opening-sequence/card-face.mjs';
import { reviewData } from '../prototypes/opening-sequence/review-packs.mjs';
const source=JSON.parse(readFileSync(new URL('../data/research/current-catalog-observations.json',import.meta.url)));
const cards=reviewData(source).packs.flatMap(p=>p.players);

function fixture(){
  const elements={},images=[],timers=new Map();
  let redraws=0;
  const get=id=>elements[id]??={
    style:{},dataset:{},append(el){this.child=el;},click(){},
    setAttribute(name,value){this[name]=value;},removeAttribute(name){delete this[name];}
  };
  const face=createCardFace({
    getElementById:get,
    defaultView:{setTimeout(fn,ms){timers.set(fn,ms);return fn;},clearTimeout(fn){timers.delete(fn);}},
    createElement(tag){
      assert.equal(tag,'img');
      const img={naturalWidth:240,naturalHeight:340,removeAttribute(k){delete this[k];}};
      images.push(img);return img;
    }
  },()=>redraws++);
  return {face,images,timers,get,redraws:()=>redraws};
}

test('T059 the 79 linked backgrounds have one exact URL per card ID and load only on selection',()=>{
  const {face,images,get,timers}=fixture();
  assert.equal(images.length,0);
  const distinct=new Set();
  for(const [i,row] of cards.entries()){
    face.select(row);
    const img=images.at(-1);
    assert.equal(img.src,row.imageUrl);
    assert.equal(img.referrerPolicy,'no-referrer');
    distinct.add(img.src);
    assert.equal(get('cardFace').hidden,true);
    img.onload();
    face.select(row);
    assert.equal(images.length,i+1);
    assert.equal(timers.size,0);
    assert.equal(get('cardFace').dataset.card,row.id);
    assert.equal(get('cardPicture').child,img);
    assert.equal(get('cardOverall').textContent,row.overallRating);
    assert.equal(get('cardPosition').textContent,row.position);
    assert.equal(get('cardName').textContent,row.name);
  }
  assert.equal(distinct.size,79);
  const row=cards[0];
  for(const imageUrl of [cards[1].imageUrl,row.imageUrl+'?other',row.imageUrl.replace('efimg.com','efimg.com.test'),
    row.imageUrl.replace('com/','com:443/'),'data:image/svg+xml,xxx',null,undefined]){
    assert.equal(cardURL({...row,imageUrl}),null);
  }
  assert.equal(cardURL({...row,id:Number(row.id)}),null);
  assert.equal(cardURL({...row,id:'0'+row.id}),null);
});

test('T059 old successes, failures and timeouts cannot swap the selected face or revive it in editing mode',()=>{
  const {face,images,redraws,get,timers}=fixture();
  face.select(cards[0]);
  const {onload,onerror}=images[0];
  face.select(cards[1]);
  assert.equal(timers.size,1);
  assert.equal(images[0].src,undefined);
  onload();onerror();
  assert.equal(redraws(),0);
  assert.equal(get('cardFace').dataset.card,'');
  const expire=timers.keys().next().value;
  expire();
  assert.equal(get('cardStatus').dataset.state,'failed');
  assert.equal(face.place(22,'film',894),false);
  get('cardRetry').onclick();
  assert.equal(images[2].src,cards[1].imageUrl);
  images[2].naturalHeight=240;images[2].onload();
  assert.equal(get('cardStatus').dataset.state,'failed');
  get('cardRetry').onclick();
  images[3].onload();onload();onerror();
  assert.equal(get('cardFace').dataset.card,cards[1].id);
  assert.equal(face.place(22,'film',894),true);
  face.select(null);
  assert.equal(face.place(22,'film',894),false);
  assert.equal(get('cardFace').hidden,true);
});

test('T059 the film layer follows the camera clock and hides on closeups, rewind and failed requests',()=>{
  const {face,images,get}=fixture();
  face.select(cards[0]);images[0].onload();
  const name=get('cardName');
  name.getComputedTextLength=()=>310;
  assert.equal(face.place(17.70,'film',894),false);
  assert.equal(face.place(17.72,'film',894),true);
  assert.ok(+get('cardFace').style.opacity<1);
  assert.equal(name.textLength,'227');
  assert.equal(face.place(22,'film',894),true);
  assert.match(get('cardFace').style.transform,/translate\(-140px,-12px\) rotate\(0deg\)/);
  assert.equal(get('cardWindow').style.height,'398px');
  assert.equal(face.place(22,'board',894),false);
  assert.equal(face.place(22,'film',447),true);
  assert.equal(get('cardWindow').style.height,'199px');
  assert.equal(face.place(3,'film',447),false);
  face.select(cards[1]);
  images[1].onerror();
  assert.equal(face.place(22,'film',447),false);
  assert.equal(get('cardRetry').hidden,false);
  get('cardRetry').onclick();
  face.showStill();
  images[2].onload();
  assert.equal(get('cardStill').child,get('cardFace'));
  assert.equal(get('cardFace').hidden,false);
});

test('T059 a complete local image belongs only to its chosen ID and never receives duplicate labels',()=>{
  const {face,images,get}=fixture();
  face.select(cards[0]);
  const file=new Blob(['test'],{type:'image/png'});
  const pick=()=>{get('cardChoose').onclick();get('cardFile').files=[file];return get('cardFile').onchange;};
  const stale=pick();
  face.select(cards[1]);stale();
  assert.equal(images.length,2);
  pick()();
  assert.match(images[2].src,/^blob:/);
  images[2].onload();
  assert.equal(get('cardLabels').hidden,true);
  face.select(cards[0]);
  assert.equal(images[3].src,cards[0].imageUrl);
  images[3].onload();
  assert.equal(get('cardLabels').hidden,false);
  face.select(cards[1]);
  assert.match(images[4].src,/^blob:/);
  get('cardRestore').onclick();
  assert.equal(images[5].src,cards[1].imageUrl);
  images[5].onload();
  assert.equal(get('cardRestore').hidden,true);
  assert.equal(get('cardLabels').hidden,false);
});

test('T059 builds the catalogue faces byte for byte and leaves the original label rules intact',async()=>{
  const {portraitCSS}=await import('../prototypes/opening-sequence/build.mjs');
  const site=new URL('../services/efsimulator-app/',import.meta.url);
  const original=readFileSync(new URL('app/globals.css',site),'utf8');
  const embedded=await portraitCSS();
  const fonts=[...embedded.matchAll(/data:font\/woff;base64,([a-zA-Z0-9+/=]+)/g)];
  assert.equal(fonts.length,2);
  let restored=embedded;
  for(const [i,file] of ['eFootballStencil-Regular.woff','eFootballSans-Bold.woff'].entries()){
    const bytes=readFileSync(new URL('public/fonts/'+file,site));
    assert.deepEqual(Buffer.from(fonts[i][1],'base64'),bytes);
    restored=restored.replace(fonts[i][0],'/fonts/'+file);
  }
  for(const line of restored.split('\n'))assert.ok(original.includes(line),line);
  for(const selector of ['.card-labels','.card-overall','.card-position','.card-name',
    '.portrait-fallback','.portrait-fallback>span','.portrait.featured .portrait-fallback']){
    assert.ok(embedded.includes(selector+'{'),selector);
  }
});

test('T059 the opening uses the catalogue SVG coordinates, anchoring and name compression',()=>{
  const site=readFileSync(new URL('../services/efsimulator-app/app/components/catalog-ui.tsx',import.meta.url),'utf8');
  const html=readFileSync(new URL('../prototypes/opening-sequence/viewer.html',import.meta.url),'utf8');
  const tags=src=>src.match(/<svg class="card-labels"[^>]*>[\s\S]*?<\/svg>/)[0].match(/<(?:svg|text) [^>]*>/g);
  assert.equal(html.split('/* PORTRAIT */').length,2);
  const underlay='class="portrait-fallback">ef<span>.</span></span>';
  assert.ok(site.replaceAll('className=','class=').includes(underlay));
  assert.ok(html.slice(html.indexOf('id="cardLabels"'),html.indexOf('class="card-labels"')).includes(underlay));
  assert.deepEqual(tags(html.replace(/ id="card(?:Name|Overall|Position)"/g,'')),
    tags(site.replaceAll('className=','class=').replaceAll('textAnchor=','text-anchor=').replace(' ref={nameRef}','')));
  assert.match(site,/getComputedTextLength\(\) > 227/);
});

test('T059 the site fonts are requested before reveal and late measurements fit only the current name',async()=>{
  const elements={},loads=[];
  let finish,loaded;
  const ready=new Promise(done=>{finish=done;});
  const get=id=>elements[id]??={
    style:{},dataset:{},append(){},setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];}
  };
  const img={naturalWidth:240,naturalHeight:340};
  const face=createCardFace({
    getElementById:get,createElement:()=>img,
    fonts:{load:async font=>{loads.push(font);},ready,addEventListener(key,cb){assert.equal(key,'loadingdone');loaded=cb;}}
  },()=>{});
  assert.deepEqual(loads,['400 47px eFootballStencil','800 28.125px eFootballSans']);
  const name=get('cardName');
  let width=227;
  name.getComputedTextLength=()=>width;
  face.select(cards[0]);img.onload();face.place(22,'film',894);
  assert.equal(name.textLength,undefined);
  width=227.1;
  finish();await ready;
  assert.equal(name.textLength,'227');
  face.select({...cards[1],overallRating:null,position:null});img.onload();
  assert.equal(get('cardOverall').textContent,'—');
  assert.equal(get('cardPosition').textContent,'—');
  face.showStill();
  assert.equal(name.textLength,'227');
  width=129;loaded();
  assert.equal(name.textContent,cards[1].name);
  assert.equal(name.textLength,undefined);
  face.select(null);loaded();
});
