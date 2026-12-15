import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { buildViewer } from '../prototypes/opening-stage2/build.mjs';

test('T059 offline viewer embeds the complete scene without runtime imports or app access', async () => {
  const html=await buildViewer();
  assert.doesNotMatch(html,/\b(?:import |export |fetch\(|indexedDB|localStorage|XMLHttpRequest)|<script[^>]+src=|\/\* MODULES \*\//);
  assert.match(html,/function buildFigure\(/);
  assert.match(html,/function drawArena\(/);
  assert.equal(html,await buildViewer());
});

// Exercise the actual bundled control code with a deterministic animation clock.
// The render spy records the camera parameters, without requiring a browser.
test('T059 pause, seek, resize, replay and repeated skip preserve the mock reveal', async () => {
  const html=await buildViewer();
  const source=html.match(/<script>([\s\S]+)<\/script>/)[1];
  const events={},queue=new Map(),elements={},frames=[];
  let next=0,width=1280;
  for(const [,id] of html.matchAll(/ id="(\w+)"/g)){
    elements[id]={
      style:{ setProperty(){} },
      setAttribute(k,v){this[k]=v;},
      appendChild(el){el.parentNode=this;},
      getBoundingClientRect(){return {width,height:width*this.height/this.width};}
    };
  }
  const document={
    hidden:false, getElementById:id=>elements[id],
    addEventListener(name,fn){events[name]=fn;}
  };
  const sandbox={
    window:document, document, frames,
    requestAnimationFrame(fn){queue.set(++next,fn);return next;},
    cancelAnimationFrame(id){queue.delete(id);}
  };
  const step=now=>{
    assert.equal(queue.size,1);
    const callback=[...queue.values()][0];queue.clear();callback(now);
  };
  runInNewContext(source.replace('const render = scene.createStage(()=>document.createElement(\'canvas\'));',
    'const render = (_, ...args)=>frames.push(args);'),sandbox);
  const {play,restart,skip,seek,side,stage,dock,frame}=elements;
  assert.equal(queue.size,0);
  assert.deepEqual([...frames.at(-1)],[6,'A','left',false]);
  assert.equal(skip.parentNode,frame);
  play.onclick();step(0);step(1250);
  assert.equal(seek.value,'1.25');
  document.hidden=true;events.visibilitychange();
  assert.equal(queue.size,0);
  document.hidden=false;events.visibilitychange();step(100000);step(100250);
  assert.equal(seek.value,'1.50');
  play.onclick();assert.equal(queue.size,0);
  elements.B.onclick();side.onclick();elements.guide.onclick();elements.tablet.onclick();
  assert.deepEqual([...frames.at(-1)],[1.5,'B','right',true]);
  assert.equal(stage.width,960);
  elements.phone.onclick();assert.equal(side.disabled,true);
  assert.equal(skip.parentNode,dock);
  width=355;elements.wide.onclick();events.resize();
  assert.equal(skip.parentNode,dock);
  restart.onclick();step(50);step(500);
  seek.value='4.20';seek.oninput();
  assert.equal(queue.size,0);assert.equal(frames.at(-1)[0],4.2);
  play.onclick();events.keydown({key:'Escape'});skip.onclick();
  assert.equal(queue.size,0);
  assert.deepEqual([...frames.at(-1)],[6,'B','right',true]);
  restart.onclick();step(20);step(6050);
  assert.equal(queue.size,0);
  assert.deepEqual([...frames.at(-1)],[6,'B','right',true]);
});
