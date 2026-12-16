import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { buildShow } from '../prototypes/opening-stage5/build.mjs';
import { buildEntrance } from '../prototypes/opening-stage4/build.mjs';
import { lightingAt, grades, effects, sample, PEAK } from '../prototypes/opening-stage5/timeline.mjs';

test('T059 six named palettes share one rear light peak and independent effect channels',()=>{
  assert.deepEqual(['7','5','8','3','6','unknown'].map(i=>grades[i].name),
    ['Big Time','Epic','Show Time','Trend','Highlight','Unclassified']);
  assert.equal(lightingAt(4,{grade:'invalid'}).palette,grades.unknown);
  for(const grade of Object.keys(grades))for(const lighting of ['soft','show']){
    let previous=0,peaks=0;
    for(let i=0;i<=6000;i++){
      const t=i/1000,b=lightingAt(t,{grade,lighting});
      assert.ok(t<=PEAK?b.pulse>=previous:b.pulse<=previous);
      if(b.pulse===1)peaks++;
      previous=b.pulse;
      for(const k of effects)assert.ok(b[k]>=0&&b[k]<=1);
      if(t>=3.82)assert.equal(b.title,0);
    }
    assert.equal(peaks,1);
    for(const key of effects){
      const t=key==='title'?2.88:3.94;
      const normal=lightingAt(t,{grade,lighting});
      const off=lightingAt(t,{grade,lighting,disabled:[key]});
      assert.ok(normal[key]>0);
      assert.deepEqual(off,{...normal,[key]:0});
    }
  }
  for(const key of ['pulse','front','jets','title'])assert.equal(lightingAt(3.64,{reduced:true})[key],0);
});

const html=await buildShow();
test('T059 stage 5 simple viewer needs neither private stadium nor external runtime',async()=>{
  assert.equal(html,await buildShow());
  assert.doesNotMatch(html,/\/\* (?:DATA|SAMPLE|MODULES) \*\/|\b(?:import |export |fetch\(|localStorage|indexedDB|XMLHttpRequest)|<script[^>]+src=/);
  const data=JSON.parse(html.match(/venueApp.start\(mount,(\{.*\})\);/)[1]);
  assert.deepEqual(data.models.map(s=>Buffer.from(s,'base64')),[buildEntrance(false),buildEntrance(true)]);
  assert.deepEqual(Object.keys(data),['models']);
});

// Use the actual inline decoder, camera, software renderer and controls.
// Only browser primitives that produce pixels or time events are stubbed.
function start(reduced=false){
  const ui={},buttons=[],toggles=[],events={},raf=new Map();
  const labels=[],images=[];
  const element=()=>({
    style:{setProperty(){}},clientWidth:320,clientHeight:180,add(){},
    setAttribute(k,v){this[k]=v;},getContext(){return ctx;}
  });
  const ctx=new Proxy({
    createImageData(w,h){return {data:new Uint8ClampedArray(4*w*h)};},
    createRadialGradient(){return {addColorStop(){}};},
    createLinearGradient(){return {addColorStop(){}};},
    fillText(s){labels.push(s);},drawImage(...a){images.push(a);}
  },{get:(obj,k)=>obj[k]??(()=>{})});
  for(const [,id] of html.matchAll(/ id="(\w+)"/g))ui[id]=element();
  ui.speed.value='1';
  for(const [,key,value] of html.matchAll(/ data-(\w+)="([^"]+)"/g)){
    buttons.push({...element(),dataset:{[key]:value}});
  }
  for(const [,value] of html.matchAll(/type="checkbox" value="(\w+)"/g))toggles.push({...element(),value});
  assert.deepEqual(toggles.map(x=>x.value),effects);
  const doc={createElement:element,getElementById:id=>ui[id],
    querySelectorAll:s=>s==='#switches input'?toggles:buttons.filter(b=>('mark' in b.dataset)===(s==='[data-mark]')),
    addEventListener(k,fn){events[k]=fn;},removeEventListener(k){delete events[k];}};
  let id=0;
  runInNewContext(html.match(/<script>([\s\S]+?)<\/script>/)[1],{
    window:doc,document:doc,devicePixelRatio:1,TextDecoder,atob,Option:class{},ResizeObserver:class{observe(){}},
    matchMedia:()=>({...doc,matches:reduced}),console:{error(e){throw e;}},
    requestAnimationFrame(fn){raf.set(++id,fn);return id;},cancelAnimationFrame(i){raf.delete(i);}
  });
  function tick(t){
    assert.equal(raf.size,1);const fn=raf.values().next().value;raf.clear();fn(t);
  }
  function at(t){
    assert.equal(ui.now.textContent,t.toFixed(3));assert.equal(raf.size,0);
  }
  const pick=(key,value)=>buttons.find(b=>b.dataset[key]===value).onclick();
  return {pick,at,tick,ui,labels,images,doc,events,toggles};
}

test('T059 still and moving views use the same fictional card, switch at identical times and skip safely',()=>{
  const {pick,at,tick,ui,labels,images,doc,events,toggles}=start();
  at(4.53);
  for(const label of ['OVR',String(sample.ovr),sample.name,'BIG TIME'])assert.ok(labels.includes(label));
  const art=images.at(-1)[0];
  pick('mark','4.09');
  const width=images.at(-1)[3];pick('preset','classic');
  assert.ok(images.at(-1)[3]<width);
  assert.equal(images.at(-1)[0],art);
  pick('lighting','show');pick('path','B');pick('side','right');
  pick('model','lite');pick('aspect','9:16');at(4.09);
  assert.ok(ui.sides.hidden);
  assert.equal(ui.canvas.width/ui.canvas.height,9/16);
  ui.toggleAll.onclick();assert.ok(toggles.every(b=>!b.checked));
  ui.grade.value='5';ui.grade.onchange();ui.skip.onclick();at(6);
  assert.ok(ui.status.textContent.includes('Epic') && labels.includes('EPIC'));
  ui.restart.onclick();tick(0);tick(1850);
  doc.hidden=true;events.visibilitychange();at(1.85);doc.hidden=false;
  ui.play.onclick();tick(90000);tick(90100);
  events.keydown({key:'Escape'});at(6);
  ui.restart.onclick();tick(0);tick(6010);at(6);
  ui.reset.onclick();at(4.53);
  ui.play.onclick();tick(0);tick(1630);events.change({matches:true});at(6);
  assert.ok(ui.play.disabled && ui.seek.disabled);
  assert.ok(ui.status.textContent.includes('Big Time'));
});

test('T059 reduced motion starts on the final frame without scheduling playback',()=>{
  const {ui,at}=start(true);
  at(6);assert.ok(ui.play.disabled);ui.restart.onclick();at(6);
});
