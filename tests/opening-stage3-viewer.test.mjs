import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { buildGLB, buildViewer } from '../prototypes/opening-stage3/build.mjs';
import { deform, pose } from '../prototypes/opening-stage3/player.mjs';
import { orbit } from '../prototypes/opening-stage3/render.mjs';

const files = [buildGLB(),buildGLB(true)];
const html = await buildViewer(files);

test('T059 stage 3 embeds both unmodified GLBs and has no network or storage dependencies', async () => {
  assert.doesNotMatch(html, /\/\* (?:MODULES|MODELS) \*\/|\b(?:import |export |fetch\(|indexedDB|localStorage|XMLHttpRequest)|<script[^>]+src=/);
  const models = JSON.parse(html.match(/const files = (\[.*?\]);/)[1]);
  assert.deepEqual(models.map(s=>Buffer.from(s,'base64')),files);
  assert.equal(html,await buildViewer(files));
});

// Run the actual offline script with its GLB reader. Replace only the canvas
// draw call so the synchronization test also runs on a clean Node installation.
function start() {
  const elements = {}, buttons = [], events = {}, queue = new Map(), draws = [];
  let id = 0;
  const element = () => ({
    style:{setProperty(){}}, classList:{toggle(){}}, addEventListener(){},
    setAttribute(name,value){this[name]=value;},
    getBoundingClientRect(){return {top:0};}, clientWidth:195, clientHeight:343,
  });
  for (const [,name] of html.matchAll(/ id="(\w+)"/g)) elements[name]=element();
  for (const [,key,value] of html.matchAll(/ data-(\w+)="([^"]*)"/g)) {
    buttons.push({...element(),dataset:{[key]:value}});
  }
  elements.speed.value='1';
  const document = {
    hidden:false, getElementById:key=>elements[key], createElement:element,
    querySelectorAll:sel=>buttons.filter(b=>sel.slice(6,-1) in b.dataset),
    addEventListener(name,fn){events[name]=fn;}
  };
  const context = {
    document, window:document, TextDecoder, atob, console:{error(e){throw e;}},
    requestAnimationFrame(fn){queue.set(++id,fn);return id;},
    cancelAnimationFrame(i){queue.delete(i);},
    record(canvas,model,options){draws.push({canvas,model,...options});return {soleY:0};}
  };
  const script = html.match(/<script>([\s\S]+)<\/script>/)[1];
  runInNewContext(script.replace('mount(models,draw);','mount(models,record);'),context);
  function choose(key,value) {
    buttons.find(b=>b.dataset[key]===String(value)).onclick();
  }
  function tick(t) {
    assert.equal(queue.size,1);
    const cb=queue.values().next().value;
    queue.clear();
    cb(t);
  }
  function lastPair() {
    const [a,b]=draws.slice(-2);
    assert.equal(a.canvas,elements.fullView);
    assert.equal(b.canvas,elements.liteView);
    assert.ok(a.model.triangles>b.model.triangles);
    for (const k of ['clip','t','time','path','side','rig','yaw','zoom','aim','focusZ']) assert.equal(a[k],b[k],k);
    return a;
  }
  return {choose,tick,lastPair,draws,elements,queue,document,events};
}

test('T059 studio controls preserve a shared pose and keep the four-second clip off the card clock', () => {
  const {choose,tick,lastPair,draws,elements:ui,queue,document,events}=start();
  assert.equal(lastPair().t,2.85);
  choose('clip',-1);
  assert.equal(lastPair().t,0);
  assert.ok(ui.play.disabled);
  choose('mark','knee');
  assert.equal(ui.seek.max,'4');
  choose('model','lite');
  ui.rig.onclick();
  assert.equal(draws.at(-1).canvas,ui.liteView);
  choose('model','both');
  choose('angle',180);
  ui.plus.onclick();
  assert.ok(lastPair().rig && lastPair().zoom>2);
  assert.equal(lastPair().yaw,Math.PI);
  assert.equal(lastPair().t,1.66);
  assert.equal(lastPair().time,0);
  ui.play.onclick();
  tick(0);tick(300);
  document.hidden=true;events.visibilitychange();
  assert.equal(queue.size,0);
  document.hidden=false;events.visibilitychange();
  tick(90000);tick(90040);
  assert.equal(lastPair().t,2);
  ui.seek.value='3.33';ui.seek.oninput();
  assert.equal(queue.size,0);
  ui.nextFrame.onclick();
  assert.equal(lastPair().t,100/30);
  choose('scene','A');
  assert.equal(ui.seek.max,'6');
  assert.equal(lastPair().t,2.85);
  ui.seek.value='4.53';ui.seek.oninput();
  choose('scene','B');
  ui.side.onclick();
  choose('aspect','4:3');
  assert.equal(lastPair().path,'B');
  assert.equal(lastPair().side,'right');
  assert.equal(lastPair().time,4.53);
  assert.equal(lastPair().t,4.53);
  choose('aspect','9:16');
  assert.equal(ui.side.disabled,true);
  choose('clip',1);
  assert.equal(lastPair().path,'');
  assert.equal(lastPair().t,100/30);
  ui.restart.onclick();tick(0);tick(4050);
  assert.equal(lastPair().t,4);
  assert.equal(queue.size,0);
  ui.repeat.onclick();ui.speed.value='.5';
  ui.play.onclick();tick(0);tick(8300);
  assert.ok(Math.abs(lastPair().t-.15)<1e-10);
  ui.reset.onclick();
  assert.equal(queue.size,0);
  assert.equal(lastPair().rig,false);
});

test('T059 inspection marks keep the target parts in narrow and wide split panes', () => {
  const {choose,draws}=start();
  for (const [mark,match] of [
    ['arm',/^(arm|hand|thumb|index|middle|ring|pinky)\.R$/],
    ['knee',/^(shorts|leg\.L)$/], ['return',/^boot\./], ['foot',/^boot\./]
  ]) {
    choose('mark',mark);
    for (const {model,clip,t,yaw,zoom,aim,focusZ} of draws.slice(-2)) {
      const parts=deform(model,pose(model,clip,t)).filter(p=>match.test(p.name));
      assert.ok(parts.length);
      for (const [w,h] of [[160,282],[195,343],[373,574],[562,674],[1024,480]]) {
        const camera=orbit(w,h,yaw,zoom,aim,focusZ);
        for (const {positions:p} of parts) for(let j=0;j<p.length;j+=3) {
          const [x,y]=camera.project(p[j],p[j+1],p[j+2]);
          assert.ok(x>0&&x<w&&y>0&&y<h,mark+' clipped at '+w+' × '+h);
        }
      }
    }
  }
});
