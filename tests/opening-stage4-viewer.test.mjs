import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { pose } from '../prototypes/opening-stage3/player.mjs';
import { buildEntrance, buildViewer } from '../prototypes/opening-stage4/build.mjs';
import { framing4 } from '../prototypes/opening-stage4/scene.mjs';
import { identify } from '../prototypes/opening-stage4/build-venue.mjs';
import { venueCamera } from '../prototypes/opening-stage4/venue-camera.mjs';

const files = [buildEntrance(),buildEntrance(true)];
const html = await buildViewer(files);

test('T059 stage 4 inlines both entrance GLBs deterministically with no external runtime', async () => {
  assert.doesNotMatch(html,/\/\* (?:MODULES|MODELS) \*\/|\b(?:import |export |fetch\(|indexedDB|localStorage|XMLHttpRequest)|<script[^>]+src=/);
  const data = JSON.parse(html.match(/const files = (\[.*?\]);/)[1]);
  assert.deepEqual(data.map(s=>Buffer.from(s,'base64')),files);
  assert.equal(html,await buildViewer(files));
});

// Run the bundled UI, GLB decoder and scene. Intercept only the rasterizer
// to inspect the actual camera and skeletal pose without a canvas package.
function start(venue=null) {
  const ui = {}, events = {}, buttons = [], queue = new Map();
  let id = 0, last;
  const element = () => ({
    clientWidth:390,clientHeight:300,style:{setProperty(){}},
    setAttribute(k,v){this[k]=v;},getBoundingClientRect(){return {top:0};}
  });
  for (const [,name] of html.matchAll(/ id="(\w+)"/g)) ui[name]=element();
  for (const [,key,value] of html.matchAll(/ data-(\w+)="([^"]*)"/g)) {
    buttons.push({...element(),dataset:{[key]:value}});
  }
  ui.speed.value='1';
  const document = {
    hidden:false,getElementById:k=>ui[k],createElement:element,
    querySelectorAll:s=>buttons.filter(b=>s.slice(6,-1) in b.dataset),
    addEventListener(k,fn){events[k]=fn;},
    matchMedia:q=>q==='(prefers-reduced-motion: reduce)'?document:null
  };
  if (venue) document.body={classList:{add(){}}};
  const script = html.match(/<script>([\s\S]+)<\/script>/)[1];
  const source=venue?script.replace('mount(models,draw);',
    'mount(models,scene.createOpening(document.createElement,venue),venue);'):script;
  runInNewContext(source.replace(/const draw\s*=\s*createRenderer\(makeCanvas\);/,'const draw=record;'),{
    venue,document,window:document,TextDecoder,atob,console:{error(e){throw e;}},
    requestAnimationFrame(fn){queue.set(++id,fn);return id;},
    cancelAnimationFrame(i){queue.delete(i);},
    record(canvas,model,options){last={canvas,model,...options};}
  });
  function tick(ms) {
    assert.equal(queue.size,1);
    const fn=queue.values().next().value;
    queue.clear();
    fn(ms);
  }
  function check(t,view='arena',path='A',side='left') {
    const {canvas,model,frame,camera}=last;
    assert.equal(ui.now.textContent,t.toFixed(2));
    assert.deepEqual([...frame.points.flat()],pose(model,0,t).points.flat());
    const cameraFor=venue && ['arena','top','circle','bowl'].includes(view)?venue.camera:framing4;
    const expected=cameraFor(canvas.width,canvas.height,t,path,side,view);
    assert.deepEqual([...camera.project(.25,1,.15)],expected.project(.25,1,.15));
    if (view==='arena') {
      assert.deepEqual([camera.t,camera.path,camera.side,camera.reveal],[t,path,side,expected.reveal]);
    }
    return last;
  }
  const choose=(key,value)=>buttons.find(b=>b.dataset[key]===value).onclick();
  return {ui,events,document,queue,tick,check,choose};
}

test('T059 marks and exact 60 Hz steps preserve pose through B cut, camera, rig and model changes', () => {
  const {check,choose,ui,queue}=start();
  const initial=check(4.53);
  assert.equal(queue.size,0);
  for (const t of [1.4,2.1,3.75,4.53,5.6,.8]) {
    choose('mark',t.toFixed(2));
    check(t);
  }
  choose('path','B');
  for (let i=0;i<78;i++) ui.nextFrame.onclick();
  check(2.1,'arena','B');
  ui.prev.onclick();
  check(125/60,'arena','B');
  ui.nextFrame.onclick();
  choose('side','right');
  choose('aspect','4:3');
  choose('model','lite');
  ui.rig.onclick();
  const lite=check(2.1,'arena','B','right');
  assert.ok(lite.rig && lite.model.triangles<initial.model.triangles);
  assert.equal(ui.canvas.width/ui.canvas.height,4/3);
  for (const view of ['front','side','rear','feet']) {
    choose('view',view);
    check(2.1,view);
    assert.ok(ui.sides.hidden);
  }
  choose('path','A');
  assert.equal(ui.sides.hidden,false);
  choose('aspect','9:16');
  assert.ok(ui.sides.hidden);
  assert.equal(ui.canvas.width/ui.canvas.height,9/16);
  check(2.1,'arena','A','right');
});

test('T059 playback stops on hide, reduced motion, manual seek, pause, end and reset', () => {
  const {ui,queue,events,document,check,tick,choose}=start();
  const stopped=t=>{assert.equal(queue.size,0);check(t);};
  ui.restart.onclick();
  tick(0);tick(800);
  document.hidden=true;events.visibilitychange();
  document.hidden=false;events.visibilitychange();
  stopped(.8);
  ui.play.onclick();tick(90000);
  ui.speed.value='.5';ui.speed.onchange();tick(90010);tick(91210);
  events.change({matches:true});
  stopped(1.4);
  ui.play.onclick();ui.seek.value='3.82';ui.seek.oninput();
  stopped(3.82);
  ui.play.onclick();ui.play.onclick();stopped(3.82);
  ui.play.onclick();choose('mark','5.60');stopped(5.6);
  ui.play.onclick();tick(92000);tick(93000);stopped(6);
  assert.ok(ui.nextFrame.disabled);
  ui.play.onclick();check(0);
  assert.ok(ui.prev.disabled);
  ui.rig.onclick();ui.reset.onclick();stopped(4.53);
  assert.equal(check(4.53).rig,false);
  assert.equal(ui.speed.value,'1');
});

test('T059 private venue starts wide, shares the stage clock, and resets without altering the simple viewer',()=>{
  // The offline venue adapter can be exercised without the owner's GLB or a GPU.
  const venue={camera:venueCamera,draw(){},label:'Test ground',detail:'Test'};
  const {ui,queue,tick,choose,check}=start(venue);
  assert.equal(ui.venueName.textContent,venue.label);
  assert.equal(ui.play['aria-label'],'개봉 재생');
  assert.equal(check(0,'bowl').camera.drawArena,venue.draw);
  assert.equal(queue.size,0);
  ui.play.onclick();
  check(0);
  tick(0);tick(1250);
  ui.play.onclick();check(1.25);
  for (const view of ['top','circle','bowl']) {
    choose('view',view);
    const {camera}=check(1.25,view);
    assert.equal(camera.view,view);
    assert.equal(camera.reveal,0);
  }
  choose('path','B');choose('mark','4.53');
  check(4.53,'arena','B');
  choose('view','top');check(4.53,'top','B');
  ui.reset.onclick();
  check(0,'bowl');
  assert.equal(start().check(4.53).camera.drawArena,undefined);
});

test('T059 venue allowlist rejects player files and malformed input before bundling',()=>{
  for(const bad of [...files,Buffer.from('glTF')])assert.throws(()=>identify(bad),/Expected r0006/);
});
