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
