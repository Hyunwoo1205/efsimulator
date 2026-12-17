import { createPlaybackPanel } from '../prototypes/opening-sequence/playback-panel.mjs';
import test from 'node:test';
import { createFitting } from '../prototypes/opening-sequence/fitting.mjs';
import { samples, resolveUniform, solidKits, clubKits } from '../prototypes/opening-sequence/uniforms.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { reviewData } from '../prototypes/opening-sequence/review-packs.mjs';
import { createReview } from '../prototypes/opening-sequence/review.mjs';
import { playerGrade } from '../services/efsimulator-app/lib/catalog-order.mjs';
const archive=reviewData(JSON.parse(readFileSync(new URL('../data/research/current-catalog-observations.json',import.meta.url))));
const html = readFileSync(new URL('../prototypes/opening-sequence/viewer.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1].replace('/* DATA */', 'fixtures');

function node() {
  const listeners = new Map();
  const classes = new Set(),slots=new Map();
  return {
    hidden: false, style: { setProperty(k,v){this[k]=v;} }, matches: () => false,
    children: [], dataset: {}, append(child){this.children.push(child);},
    set textContent(value){this.children.length=0;this.text=value;},
    get textContent(){return this.text??'';},
    replaceChildren(...items){this.children=items;},
    removeAttribute(key){delete this[key];},
    cloneNode:()=>node(), querySelectorAll:()=>[],
    querySelector(selector){
      if(!slots.has(selector))slots.set(selector,node());
      return slots.get(selector);
    },
    focus(){this.focused=true;},
    click(){this.onclick?.();},
    showModal(){assert.ok(!this.open);this.open=true;this.opens=(this.opens??0)+1;},
    close(){this.open=false;},
    setAttribute(key, value) { this[key] = value; },
    addEventListener(key, fn) { listeners.set(key, fn); },
    removeEventListener(key, fn) { if (listeners.get(key) === fn) listeners.delete(key); },
    emit(key, e) { listeners.get(key)?.(e); },
    classList: {
      toggle(key) { if (!classes.delete(key)) classes.add(key); },
      contains: key => classes.has(key), remove: key => classes.delete(key),
    },
  };
}

// Run the shipped controls; substitute only the rendering context, DOM and clock.
function viewer({ reduced = false, deferred = false, batch, single = !!batch, data = archive, readImage } = {}) {
  const elements = Object.fromEntries([...html.matchAll(/ id="(\w+)"/g)].map(([, id]) => [id, node()]));
  const marks = [...html.matchAll(/<button data-at="([\d.]+)"><span>.*?<\/span>([^<]+)<\/button>/g)]
    .map(([, at, textContent]) => ({ ...node(), dataset: { at }, lastChild: { textContent } }));
  const neutral=[...html.matchAll(/<button data-cue="([\d.]+)"><span>.*?<\/span>([^<]+)<\/button>/g)]
    .map(([,cue,textContent])=>({...node(),dataset:{cue},lastChild:{textContent}}));
  const motion = { ...node(), matches: reduced };
  const document = { ...node(), getElementById: id => elements[id], createElement: node,
    querySelectorAll: selector => selector === '[data-at]' ? marks : selector === '[data-cue]' ? neutral : [] };
  const window = { ...node(), devicePixelRatio: 2, matchMedia: () => motion };
  Object.assign(elements.viewport, { clientWidth: 1440, clientHeight: 900 });
  elements.speed.value = '1';
  elements.result.textContent = html.match(/id="result" hidden>([^<]+)/)[1];
  elements.result.hidden = elements.failure.hidden = true;
  const queue = new Map(), draws = [], errors = [];
  let nextId = 1, mount, fail;
  runInNewContext(script, {
    document, window, fixtures:single?{...data,initialBatch:batch}:{}, console: { error: error => errors.push(error) },
    requestAnimationFrame(fn) { const id = nextId++; queue.set(id, fn); return id; },
    cancelAnimationFrame(id) { queue.delete(id); },
    venueApp: {
      createPlaybackPanel,
      createReview:data=>createReview(data,document,{readImage}),
      start(canvas) {
        assert.equal(canvas, elements.scene);
        return { then(fn) { mount = fn; return { catch(reject) { fail = reject; } }; } };
      },
    },
  });
  const ready = (features={}) => {
    function render(s,w,h,view,player,linked,preview){
      const frame={s,w,h,view,player};
      if(single)frame.preview=preview;
      draws.push(frame);return elements.scene;
    }
    render.configure=changed=>createFitting(changed,document);
    Object.assign(render,features);
    mount(render);
  };
  if (!deferred) ready();
  return {
    ...elements, document, window, chapters: marks, neutral, motion, errors, ready, mount, fail, queue, draws,
    frame() { return draws.at(-1); },
    at(s) { assert.ok(Math.abs(draws.at(-1).s - s) < 1e-8, 'expected ' + s + ', got ' + draws.at(-1).s); },
    key(key) { document.emit('keydown', { key, code: key === ' ' ? 'Space' : key, target: node(), preventDefault() {} }); },
    tick(ms) { const calls = [...queue.values()]; queue.clear(); for (const fn of calls) fn(ms); },
  };
}

test('T059 idle warm-up respects visibility, playback, reduced motion and preserves the first frame',async()=>{
  for(const reduced of [false,true]){
    const v=viewer({deferred:true,reduced});
    let pending=null,starts=0;
    v.window.requestIdleCallback=fn=>{pending=fn;return 1;};
    v.window.cancelIdleCallback=()=>{pending=null;};
    v.ready({prime:async()=>{starts++;return 3;},assets:{mode:'inline'}});
    assert.match(v.assetState.textContent,/내장 원본/);
    if(reduced){assert.equal(pending,null);continue;}
    const first=pending;
    assert.equal(typeof first,'function');
    v.document.hidden=true;
    v.document.emit('visibilitychange');
    assert.equal(pending,null);
    await first();
    assert.equal(starts,0);
    v.document.hidden=false;
    v.document.emit('visibilitychange');
    v.scene.onclick();
    assert.equal(pending,null);
    v.scene.onclick();
    const count=v.draws.length;
    await pending();
    assert.equal(starts,1);
    assert.equal(v.draws.length,count);
    assert.match(v.warmState.textContent,/3개와 재질 준비 완료/);
  }
});

test('opening sequence: 19 s playback opens paused on the first step and restarts there', () => {
  const v = viewer();
  assert.deepEqual(v.frame(), { s: 3, w: 1788, h: 796, view: 'film', player: resolveUniform(samples[0]) });
  assert.equal(v.queue.size, 0);
  assert.equal(v.chapter.textContent, '선수 입장');
  assert.equal(v.chapters[0]['aria-current'], 'true');
  assert.equal(v.now.textContent, '0.00');
  assert.equal(v.result.hidden, true);
  v.scene.onclick();
  v.at(3);
  assert.equal(v.frame().w, 1100);
  v.tick(100);
  v.tick(600);
  v.at(3.5);
  v.speed.value = '.5';
  v.speed.onchange();
  v.tick(610);
  v.tick(1010);
  v.at(3.7);
  v.speed.value = '.25';
  v.speed.onchange();
  v.tick(1020);
  v.tick(1420);
  v.at(3.8);
  v.key(' ');
  assert.equal(v.queue.size, 0);
  assert.equal(v.frame().w, 1788);
  v.viewport.clientWidth = 480;
  v.restart.onclick();
  v.at(3);
  assert.equal(v.frame().w, 900);
  v.tick(5000);
  v.tick(81000);
  v.at(22);
  assert.equal(v.queue.size, 0);
  assert.equal(v.now.textContent, '19.00');
  assert.equal(v.result.hidden, false);
  v.play.onclick();
  v.at(3);
  assert.equal(v.result.hidden, true);
});

test('opening sequence: ten marks and 50 Hz steps use elapsed time from the first shot', () => {
  const v = viewer();
  const shots = [3, 5.4, 6.89, 8.66, 9.44, 12.72, 14.08, 16.35, 16.63, 17.8];
  assert.equal(v.chapters.length, shots.length);
  v.play.onclick();
  for (const [i, mark] of v.chapters.entries()) {
    mark.onclick();
    v.at(shots[i]);
    assert.equal(v.queue.size, 0);
    assert.equal(mark['aria-current'], 'true');
    assert.equal(v.chapters.filter(m => m['aria-current'] === 'true').length, 1);
  }
  v.seek.value = '2.013';
  v.seek.oninput();
  v.seek.onchange();
  v.at(5.013);
  v.next.onclick();
  v.at(5.013 + 1 / 50);
  v.key('ArrowLeft');
  v.at(5.013);
  v.chapters[0].onclick();
  v.prev.onclick();
  v.at(3);
  v.key('ArrowRight');
  v.at(3 + 1 / 50);
  for (let i = 1; i < 950; i++) v.next.onclick();
  v.at(22);
  assert.equal(v.next.disabled, true);
  v.prev.onclick();
  v.at(21.98);
  v.key('Escape');
  v.next.onclick();
  v.at(22);
  assert.equal(v.skip.disabled, true);
});

test('opening sequence: scrub coalesces pointer moves, commits at full quality and cancels stale paints', () => {
  const v = viewer();
  v.play.onclick();
  const before = v.draws.length;
  for (const time of ['3.91', '5.669', '11.08']) {
    v.seek.value = time;
    v.seek.oninput();
  }
  assert.equal(v.queue.size, 1);
  assert.equal(v.draws.length, before);
  v.tick(400);
  v.at(14.08);
  assert.equal(v.chapter.textContent, '발리킥');
  assert.equal(v.frame().w, 894);
  assert.equal(v.queue.size, 0);
  v.seek.value = '13.63';
  v.seek.oninput();
  v.seek.onchange();
  assert.equal(v.queue.size, 0);
  v.at(16.63);
  assert.equal(v.frame().w, 1788);
  v.seek.value = '1.975';
  v.seek.oninput();
  v.skip.onclick();
  v.tick(900);
  v.at(22);
  assert.equal(v.queue.size, 0);
});

test('opening sequence: hidden tabs stay paused, skip and Escape produce the same final still', async () => {
  const v = viewer();
  v.play.onclick();
  v.tick(0);
  v.tick(300);
  v.document.hidden = true;
  v.document.emit('visibilitychange');
  v.document.hidden = false;
  v.document.emit('visibilitychange');
  v.tick(30000);
  v.at(3.3);
  assert.equal(v.queue.size, 0);
  v.play.onclick();
  v.skip.onclick();
  v.at(22);
  const last = v.frame();
  await v.fullscreen.onclick();
  assert.ok(v.cinema.classList.contains('expanded'));
  v.restart.onclick();
  v.key('Escape');
  v.tick(31000);
  assert.equal(v.cinema.classList.contains('expanded'), false);
  assert.deepEqual(v.frame(), last);
  assert.equal(v.result.hidden, false);
  assert.equal(v.queue.size, 0);
});

test('opening sequence: preparation skip and reduced motion bypass the entire clip', () => {
  for (const skip of [v => v.early.onclick(), v => v.key('Escape')]) {
    const v = viewer({ deferred: true });
    skip(v);
    assert.equal(v.result.hidden, false);
    v.ready();
    assert.equal(v.draws.length, 1);
    v.at(22);
  }
  const v = viewer({ reduced: true });
  v.key('ArrowLeft');
  v.key(' ');
  v.scene.onclick();
  assert.deepEqual(v.draws.map(d => d.s), [22]);
  assert.equal(v.play.disabled, true);
  assert.equal(v.marks.hidden, true);
  v.motion.emit('change', { matches: false });
  v.play.onclick();
  v.at(3);
  v.motion.emit('change', { matches: true });
  v.at(22);
  assert.equal(v.queue.size, 0);
});

test('opening sequence: setup and render failures keep the accessible result and browser guidance', () => {
  const error = new Error('context lost');
  for (const failsAtStart of [true, false]) {
    const v = viewer({ deferred: true });
    if (failsAtStart) v.fail(error);
    else {
      v.mount(s => { if (s === 3) throw error; });
      v.play.onclick();
    }
    assert.deepEqual(v.errors, [error]);
    assert.equal(v.controller.hidden, true);
    assert.equal(v.failure.hidden, false);
    assert.match(v.failure.textContent, /WebGL 2/);
    assert.equal(v.result.hidden, false);
    assert.equal(v.queue.size, 0);
  }
});

test('opening sequence: player inspection retains the action clock and skip restores the film',()=>{
  const v=viewer();
  v.chapters[4].onclick();
  for(const view of ['front','side','back','shirt','chest','board','face','portrait','profile','film']){
    v.view.value=view;
    v.view.onchange();
    v.at(9.44);
    assert.equal(v.frame().view,view);
  }
  v.view.value='face';
  v.view.onchange();
  v.skip.onclick();
  v.at(22);
  assert.equal(v.frame().view,'film');
  assert.equal(viewer({reduced:true}).view.hidden,true);
});

test('opening sequence: change the athlete without seeking or relaunching the scene',()=>{
  const v=viewer();
  v.chapters[4].onclick();
  v.view.value='back';
  v.view.onchange();
  const opening=v.frame();
  v.playerSelect.value='1';
  v.playerSelect.onchange();
  assert.deepEqual(v.frame(),{...opening,player:resolveUniform(samples[1])});
  v.skip.onclick();
  assert.match(v.result.textContent,/STUDIO XI.*96/);
  v.playerSelect.value='0';
  v.playerSelect.onchange();
  assert.deepEqual(v.frame().player,resolveUniform(samples[0]));
  v.at(22);
  assert.match(v.result.textContent,/Lamine Yamal.*RWF.*88/);
  assert.equal(v.queue.size,0);
  const reduced=viewer({reduced:true});
  reduced.playerSelect.value='1';
  reduced.playerSelect.onchange();
  reduced.at(22);
  assert.equal(reduced.queue.size,0);
});


test('opening sequence: change the print, gate, club or colour without seeking',()=>{
  const v=viewer();
  v.chapters[5].onclick();
  v.view.value='shirt';v.view.onchange();
  const check=()=>{
    const {s,view,player}=v.frame();
    assert.equal(s,12.72);assert.equal(view,'shirt');
    return player;
  };
  assert.equal(v.fitSolids.children.length,solidKits.length);
  assert.equal(v.fitClub.children.length,clubKits.length+1);
  v.fitName.value='한 이준';v.fitName.oninput({});
  v.fitPosition.value='DMF';v.fitPosition.onchange();
  v.fitNumber.value='0';v.fitNumber.oninput({});
  assert.equal(check().shirtName,'한 이준');
  assert.equal(check().rating,null);
  assert.equal(check().position,'DMF');
  assert.equal(check().number,0);
  for(const kit of clubKits){
    v.fitClub.value=kit.id;v.fitClub.onchange();
    assert.equal(check().kit.id,kit.id);
    assert.equal(check().club,kit.club);
  }
  v.fitModeSolid.onclick();
  for(const swatch of v.fitSolids.children){
    swatch.onclick();
    assert.equal(check().kit.id,swatch.dataset.kit);
    assert.equal(swatch['aria-pressed'],'true');
  }
  v.fitModeClub.onclick();
  assert.equal(check().kit.id,clubKits.at(-1).id);
  v.fitNumber.value='';v.fitNumber.oninput({});
  assert.equal(check().number,null);
  v.fitReset.onclick();
  assert.deepEqual(check(),resolveUniform(samples[0]));
  v.fitModeCard.onclick();
  assert.equal(check().source,'default');
  assert.equal(v.fitCards.hidden,false);
  v.playerSelect.value=String(samples.length-1);v.playerSelect.onchange();
  assert.equal(check().source,'color');
  assert.equal(v.fitImageBox.hidden,true);
});

test('opening sequence: protect names, number editing and IME input from shortcuts',()=>{
  const v=viewer();
  const original=v.frame();
  v.fitName.value='';v.fitName.oninput({});
  assert.equal(v.fitMessage.hidden,false);
  assert.equal(v.frame(),original);
  v.fitName.value='서';v.fitName.oninput({isComposing:true});
  const target={matches:()=>true};
  for(const key of ['Escape',' ','ArrowRight'])v.document.emit('keydown',{key,target});
  assert.equal(v.frame(),original);
  v.fitName.oncompositionend();
  assert.equal(v.frame().player.name,'서');
  const before=v.frame();
  v.fitNumber.value='-1';v.fitNumber.oninput({});
  assert.equal(v.fitMessage.hidden,false);
  assert.equal(v.frame(),before);
  v.fitNumber.value='13';v.fitNumber.oninput({});
  assert.equal(v.frame().player.number,13);
  assert.equal(v.fitMessage.hidden,true);
});

test('T059 the single opening selector keeps kit, player and final card tied to each archived ID',async()=>{
  const v=viewer({single:true});
  assert.equal(v.reviewCard.children.length,9);
  assert.equal(v.reviewCard.children.flatMap(g=>g.children).length,79);
  const seen=new Set();
  let printed=0,club=0;
  v.chapters[5].onclick();
  for(const pack of archive.packs){
    for(const row of pack.players){
      assert.equal(Object.keys(row).length,9);
      v.reviewCard.value=row.id;v.reviewCard.onchange();
      v.at(12.72);
      const {player}=v.frame();
      assert.equal(player.cardId,row.id);
      assert.equal(player.position,row.position);
      assert.equal(player.rating,row.overallRating);
      assert.equal(player.name,row.name);
      assert.equal(player.grade,playerGrade(row).label);
      assert.equal(v.reviewPack.textContent,pack.packTitle);
      if(player.number!=null)printed++;
      if(player.source==='club')club++;
      assert.equal(v.result.hidden,true);
      v.skip.onclick();
      assert.equal(v.result.dataset.card,row.id);
      assert.equal(v.result.dataset.reason,'skip');
      assert.ok(v.result.textContent.includes(row.name));
      seen.add(row.id);
      v.chapters[5].onclick();
    }
  }
  assert.deepEqual([seen.size,printed,club],[79,38,79]);
  await Promise.resolve();
  v.at(12.72);
});

test('T059 replay reuses a sampled kit without a second read, repaint or interrupted measurement',async()=>{
  // The archived clubs all have presets. Exercise the image fallback with
  // two unrecognised clubs and a synthetic swatch, without making requests.
  const first='106800804376628',other='52904333543847';
  const teams={...archive.teams,[first]:{team:'Studio A'},[other]:{team:'Studio B'}};
  const swatch={width:16,height:16,data:new Uint8ClampedArray(16*16*4).fill(255)};
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  const reads=[];
  let release;
  function readImage(url,signal){
    reads.push({url,signal});
    if(reads.length===1)return null;
    if(reads.length===3)return new Promise(resolve=>{release=resolve;});
    return swatch;
  }
  const v=viewer({single:true,data:{...archive,teams},readImage});
  await settle();
  assert.equal(v.frame().player.source,'default');
  v.reviewCard.onchange();await settle();
  const sampled=v.frame().player;
  assert.equal(sampled.source,'card');
  assert.equal(sampled.sampled,'#ffffff');
  assert.equal(reads.length,2);
  assert.equal(reads[0].url,reads[1].url);

  v.restart.click();v.tick(0);
  const count=v.draws.length;
  await settle();
  assert.equal(reads.length,2);
  assert.equal(v.draws.length,count);
  assert.equal(v.frame().player,sampled);
  assert.match(v.reviewKit.textContent,/카드 색상/);
  v.tick(19000);
  assert.equal(v.measurementCount.textContent,'1회 완료');
  assert.equal(v.result.dataset.reason,'complete');

  v.chapters[0].onclick();
  v.reviewCard.value=other;v.reviewCard.onchange();await settle();
  assert.equal(reads.length,3);
  assert.notEqual(reads[2].url,reads[1].url);
  v.reviewSize.value='10';v.reviewBatch.value='mixed';v.reviewSize.onchange();
  assert.equal(reads[2].signal.aborted,true);
  release(swatch);await settle();
  assert.equal(reads.length,3);
  assert.equal(v.frame().player,sampled);
  v.skip.click();
  assert.equal(v.result.dataset.card,first);
  assert.equal(v.result.dataset.reason,'skip');
  assert.equal(v.batchDialog.opens,1);
});

test('T059 preparation, context loss, late errors and reduced motion keep the selected result',()=>{
  const expected='106800804376628';
  for(const reason of ['escape','skip','reduced','error']){
    const v=viewer({deferred:true,single:true,reduced:reason==='reduced'});
    if(reason==='escape')v.key('Escape');
    if(reason==='skip')v.early.onclick();
    if(reason==='error')v.fail(Error('No WebGL'));
    assert.equal(v.result.dataset.card,expected);
    assert.equal(v.result.dataset.reason,reason);
    assert.match(v.result.textContent,/Raphinha.*CF.*85.*Show Time/);
    v.ready();
    if(reason!=='error')v.at(22);
    v.fail(Error('late'));
    assert.equal(v.result.dataset.reason,reason);
    assert.equal(v.result.hidden,false);
  }
  const v=viewer({single:true});
  v.play.onclick();v.tick(0);v.tick(4500);
  v.scene.emit('contextlost');
  v.key('Escape');v.tick(22000);
  assert.equal(v.result.dataset.reason,'error');
  assert.equal(v.result.dataset.card,expected);
  assert.equal(v.queue.size,0);
});

test('T059 one result per run, separate manual kit and no marking guessed for unknown cards',()=>{
  const v=viewer({single:true});
  const begin=v.frame().player;
  assert.equal(begin.shirtName,'RAPHINHA');
  assert.equal(begin.number,11);
  v.play.onclick();v.tick(0);v.tick(19000);
  assert.equal(v.result.dataset.reason,'complete');
  v.key('Escape');
  assert.equal(v.result.dataset.reason,'complete');
  v.restart.onclick();v.tick(0);v.tick(9900);
  v.reviewCard.value='52904333543847';v.reviewCard.onchange();
  v.at(12.9);
  assert.equal(v.frame().player.number,9);
  v.key('Escape');
  assert.equal(v.result.dataset.reason,'escape');
  assert.match(v.result.textContent,/Erling Haaland.*97.*Trend/);
  v.reviewMode.onclick();
  assert.equal(v.fitting.hidden,false);
  v.fitName.value='Edit';v.fitName.oninput({});
  assert.equal(v.result.dataset.card,'');
  v.reviewMode.onclick();
  assert.equal(v.fitting.hidden,true);
  assert.equal(v.frame().player.name,'Erling Haaland');
  v.reviewCard.value='105896176893674';v.reviewCard.onchange();
  assert.equal(v.frame().player.number,7);
  assert.equal(v.frame().player.source,'club');
  assert.equal(v.frame().player.kit.id,'VAL');
  assert.equal(v.reviewTeam.textContent,'Valencia BN → Valencia CF');
  assert.match(v.reviewKit.textContent,/25\/26 등번호 7/);
  v.reviewCard.value='105896176886332';v.reviewCard.onchange();
  assert.equal(v.frame().player.kit.id,'GEN');
  assert.equal(v.frame().player.number,null);
  assert.match(v.reviewKit.textContent,/등번호 미확인/);
});

test('T059 stage comparisons pause at the current time without changing the pack, card or final event',()=>{
  const v=viewer({single:true});
  const buttons=v.stageOptions.children;
  assert.equal(v.stageCompare.hidden,false);
  assert.deepEqual(buttons.map(b=>b.textContent),['자동','Big Time','Epic','Show Time','Trend','Highlight','미분류']);
  const original=v.frame().player;
  assert.equal(v.frame().preview,'auto');
  v.play.onclick();v.tick(100);v.tick(1200);
  for(const [i,key] of ['auto',7,5,8,3,6,'unknown'].entries()){
    if(!i)continue;
    buttons[i].onclick();
    v.tick(8900);
    v.at(4.1);
    assert.equal(v.queue.size,0);
    assert.equal(v.frame().preview,key);
    assert.equal(v.frame().player,original);
    assert.equal(v.reviewGrade.textContent,'Show Time');
    assert.equal(v.result.hidden,true);
    assert.deepEqual(buttons.filter(b=>b['aria-pressed']==='true'),[buttons[i]]);
  }
  v.skip.onclick();v.at(22);
  buttons[1].onclick();v.at(22);
  assert.equal(v.result.dataset.card,original.cardId);
  assert.equal(v.result.dataset.reason,'skip');
  assert.match(v.result.textContent,/Raphinha.*Show Time/);
  v.chapters[5].onclick();v.at(12.72);
  assert.equal(v.frame().preview,7);
  buttons[0].onclick();v.at(12.72);
  assert.equal(v.frame().preview,'auto');
});

test('T059 stage comparison resets for a different card or the editor and hides on reduced motion and failure',()=>{
  const v=viewer({single:true});
  v.stageOptions.children[1].onclick();
  v.reviewCard.value='52904333543847';v.reviewCard.onchange();
  assert.equal(v.frame().preview,'auto');
  assert.equal(v.reviewGrade.textContent,'Trend');
  v.stageOptions.children[2].onclick();
  v.reviewMode.onclick();
  assert.equal(v.stageCompare.hidden,true);
  v.reviewMode.onclick();
  assert.equal(v.stageCompare.hidden,false);
  assert.equal(v.frame().preview,'auto');
  v.motion.emit('change',{matches:true});
  assert.equal(v.stageCompare.hidden,true);
  v.motion.emit('change',{matches:false});
  assert.equal(v.stageCompare.hidden,false);
  v.scene.emit('contextlost');
  assert.equal(v.stageCompare.hidden,true);
  assert.equal(viewer({single:true,reduced:true}).stageCompare.hidden,true);
});

test('T059 four fixed tens use the same first card and immutable slot order for playback, skip and replay',()=>{
  for(const [batch,leader,expected] of [
    ['mixed','106800804376628',[7,4,1,0,2,3,5,6,8,9]],
    ['special','106802146570881',[8,4,6,2,5,0,1,7,9,3]],
    ['trend','52904333543847',[9,4,7,2,6,1,3,0,5,8]],
    ['standard','',[0,1,2,3,4,5,6,7,8,9]]
  ]){
    const v=viewer({batch});
    assert.equal(v.reviewSize.value,'10');
    assert.equal(v.reviewBatch.value,batch);
    const initial=v.batchGrid.children.map(t=>t.dataset.card??'');
    assert.equal(initial[0],leader);
    assert.equal(v.frame().player.cardId??'',leader);
    assert.equal(v.batchOpen.hidden,true);
    const verify=(reason,n)=>{
      assert.equal(v.batchDialog.open,true);
      assert.equal(v.batchDialog.opens,n);
      assert.equal(v.batchTop.focused,true);
      assert.equal(v.batchDialog.scrollTop,0);
      assert.equal(v.result.dataset.reason,reason);
      assert.equal(v.result.dataset.card,leader);
      assert.deepEqual(v.batchGrid.children.map(t=>t.dataset.card??''),initial);
      assert.deepEqual(v.batchGrid.children.map(t=>Number(t.dataset.index)),expected);
      assert.equal(v.queue.size,0);
    };
    v.play.onclick();v.tick(100);v.tick(25000);
    verify('complete',1);
    v.skip.onclick();v.key('Escape');v.tick(30000);verify('complete',1);
    v.batchBottom.onclick();
    assert.equal(v.batchDialog.open,false);
    v.batchDialog.scrollTop=310;
    v.batchOpen.onclick();verify('complete',2);
    v.batchReplay.onclick();v.at(3);
    assert.equal(v.batchOpen.hidden,true);
    v.tick(31000);v.tick(31350);v.skip.onclick();
    verify('skip',3);
    v.batchTop.onclick();
    v.prev.onclick();
    v.key('Escape');verify('escape',4);
  }
});

test('T059 all-standard timeline drops the previous face and controls, and restores the special timeline',()=>{
  const v=viewer({batch:'mixed'});
  v.play.onclick();v.tick(0);v.tick(18000);
  v.reviewBatch.value='standard';v.reviewBatch.onchange();
  v.at(3);
  assert.equal(v.queue.size,0);
  assert.equal(v.neutral.length,3);
  assert.equal(v.seek.max,'4.2');
  assert.equal(v.reviewTeam.textContent,'');
  assert.equal(v.reviewId.textContent,'');
  assert.equal(v.reviewIdentity.hidden,true);
  assert.equal(v.view.hidden,true);
  assert.equal(v.marks.hidden,true);
  assert.equal(v.stageCompare.hidden,true);
  assert.equal(v.standardHero.hidden,true);
  assert.deepEqual(v.frame().player,{standard:true});
  assert.equal(v.batchGrid.children.every(t=>t.dataset.kind==='standard'&&!t.dataset.card),true);
  v.neutral[2].onclick();v.at(5.88);
  assert.equal(v.standardHero.hidden,false);
  v.skip.onclick();v.at(7.2);
  assert.equal(v.result.textContent,'일반 선수 10장');
  v.batchTop.onclick();
  v.reviewBatch.value='trend';v.reviewBatch.onchange();
  v.at(3);
  assert.equal(v.standardHero.hidden,true);
  assert.equal(v.seek.max,'19');
  assert.equal(v.stageCompare.hidden,false);
  assert.equal(v.reviewTeam.textContent,'Manchester B → Manchester City');
  v.reviewSize.value='1';v.reviewSize.onchange();
  v.skip.onclick();
  assert.equal(v.batchDialog.open,false);
  assert.equal(v.batchGrid.children.length,0);
  assert.equal(v.batchOpen.hidden,true);
  assert.equal(v.result.dataset.card,'106800804376628');
  v.reviewSize.value='10';v.reviewSize.onchange();
  assert.equal(v.frame().player.cardId,'52904333543847');
  v.reviewMode.onclick();
  assert.equal(v.batchGrid.children.length,0);
  v.reviewMode.onclick();
  assert.equal(v.batchGrid.children.length,10);
});

test('T059 early skip, reduced motion and WebGL loss keep one gallery even under late failures',()=>{
  for(const batch of ['mixed','standard']){
    for(const reason of ['error','skip','escape','reduced']){
      const v=viewer({batch,deferred:true,reduced:reason==='reduced'});
      if(reason==='error')v.fail(Error('no WebGL'));
      if(reason==='skip')v.early.onclick();
      if(reason==='escape')v.key('Escape');
      const rows=v.batchGrid.children.map(t=>t.dataset.index);
      assert.equal(rows.length,10);
      v.ready();
      if(reason==='reduced')assert.equal(v.batchReplay.hidden,true);
      v.scene.emit('contextlost');v.fail(Error('late'));
      assert.equal(v.batchDialog.opens,1);
      assert.equal(v.result.dataset.reason,reason);
      assert.deepEqual(v.batchGrid.children.map(t=>t.dataset.index),rows);
      assert.equal(v.batchReplay.hidden,true);
    }
  }
});

test('T059 nominal clocks hit the reveal and close on the exact final tick in all 18 cases',()=>{
  for(const shape of ['16:9','4:3','9:16'])for(const fps of [30,60]){
    for(const batch of ['single','mixed','standard']){
      const v=viewer({batch:batch==='single'?undefined:batch,single:true});
      const [w,h]=shape.split(':').map(Number),standard=batch==='standard';
      v.viewport.clientWidth=w*60;v.viewport.clientHeight=h*60;
      v.aspect.value=shape;v.aspect.onchange();
      assert.ok(Math.abs(v.frame().w/v.frame().h-w/h)<.002);
      const total=Math.round(fps*(standard?4.2:19)),cue=standard?1.05:14.80;
      v.play.onclick();
      for(let i=0;i<=total;i++){
        v.tick(8276.349+1000*i/fps);
        v.at(3+i/fps);
        if(i===Math.ceil(cue*fps))assert.equal(v.chapter.textContent,'카드 공개');
        if(i<total)assert.equal(v.result.hidden,true);
      }
      assert.equal(v.result.dataset.reason,'complete');
      assert.equal(v.batchDialog.opens??0,batch==='single'?0:1);
      assert.equal(v.queue.size,0);
    }
  }
});

test('T059 aspect changes preserve a paused draw and 30/50/60 Hz arrow steps do not drift',()=>{
  const v=viewer({batch:'mixed'});
  v.seek.value='15.013';v.seek.onchange();
  for(const fps of [30,50,60]){
    v.cadence.value=String(fps);v.cadence.onchange();
    v.next.onclick();v.at(18.013+1/fps);
    v.prev.onclick();v.at(18.013);
    for(let i=0;i<fps;i++)v.next.onclick();
    v.at(19.013);
    for(let i=0;i<fps;i++)v.prev.onclick();
    v.at(18.013);
  }
  v.aspect.value='auto';
  for(const [width,height,key] of [[1280,720,'16:9'],[960,720,'4:3'],[540,960,'9:16']]){
    v.window.innerWidth=width;v.window.innerHeight=height;
    v.window.emit('resize');v.tick(20);
    assert.equal(v.format.textContent,key);
    assert.equal(v.frame().player.cardId,'106800804376628');
    v.at(18.013);
    assert.equal(v.batchDialog.opens,undefined);
  }
});

test('T059 backing resolution changes leave the frame, clock, card and single completion intact',()=>{
  const v=viewer({batch:'mixed'});
  v.aspect.value='9:16';v.aspect.onchange();
  v.play.onclick();v.tick(50);v.tick(14800);
  const {player,s}=v.frame();
  for(const [key,h] of [['high',900],['balanced',720],['low',540],['auto',900]]){
    v.quality.value=key;v.quality.onchange();
    assert.equal(v.frame().h,h);
    assert.equal(v.frame().s,s);
    assert.equal(v.frame().player,player);
    assert.equal(v.queue.size,1);
  }
  v.tick(19050);
  assert.equal(v.result.dataset.reason,'complete');
  assert.equal(v.batchDialog.opens,1);
  assert.equal(v.measurementCount.textContent,'0회 완료');
  assert.ok(v.saveStats.disabled);
});

test('T059 count only uninterrupted full openings, including one missed fade between callbacks',()=>{
  const v=viewer({single:true});
  v.aspect.value='16:9';v.aspect.onchange();
  for(const cancel of [
    ()=>v.play.onclick(),()=>v.skip.onclick(),()=>v.key('Escape'),
    ()=>v.chapters[2].onclick(),()=>v.speed.onchange(),()=>v.view.onchange(),
    ()=>v.quality.onchange(),()=>v.aspect.onchange(),()=>v.reviewCard.onchange(),
    ()=>{v.document.hidden=true;v.document.emit('visibilitychange');v.document.hidden=false;v.document.emit('visibilitychange');},
    ()=>{v.viewport.clientWidth=360;v.tick(2500);}
  ]){
    v.restart.onclick();v.tick(0);v.tick(500);cancel();v.tick(20000);
    assert.equal(v.measurementCount.textContent,'0회 완료');
  }
  v.restart.onclick();
  for(let i=0;i<=1140;i++)if(i<=882||i>=894)v.tick(i*1000/60);
  assert.equal(v.measurementCount.textContent,'1회 완료');
  assert.equal(v.revealGap.textContent,'200.0 ms');
  assert.equal(v.fadeCount.textContent,'0회');
  assert.match(v.meterState.textContent,/중간 프레임 없음/);
  assert.equal(v.lastP95.textContent,'16.7 ms');
  assert.equal(v.queue.size,0);
  v.skip.onclick();
  assert.equal(v.measurementCount.textContent,'1회 완료');
});

test('T059 background drops every callback and restores the same still exactly once',()=>{
  const v=viewer({batch:'mixed'});
  v.aspect.value='auto';
  v.restart.click();v.tick(200);v.tick(2860);
  const n=v.draws.length;
  v.document.hidden=true;
  v.document.emit('visibilitychange');v.window.emit('pagehide');v.document.emit('freeze');
  v.window.innerWidth=390;v.window.innerHeight=844;
  v.window.emit('resize');v.window.emit('pageshow');v.document.emit('resume');
  v.tick(19000);
  assert.equal(v.draws.length,n);
  assert.equal(v.queue.size,0);
  assert.equal(v.measurementCount.textContent,'0회 완료');
  v.document.hidden=false;
  v.window.emit('pageshow');v.document.emit('visibilitychange');v.document.emit('resume');
  assert.equal(v.draws.length,n+1);v.at(5.66);
  assert.equal(v.format.textContent,'9:16');
  assert.equal(v.play.title,'재생');
  v.seek.value='11.4';v.seek.oninput();v.window.emit('resize');
  assert.equal(v.queue.size,2);
  v.window.emit('pagehide');v.tick(21000);
  assert.equal(v.queue.size,0);assert.equal(v.draws.length,n+1);
  v.window.emit('pageshow');v.at(14.4);
  assert.equal(v.queue.size,0);
  assert.equal(v.batchDialog.opens,undefined);
});

function fullRun(v,n,gap=1000/30){
  const start=n*30000;
  for(let i=0;i<=Math.ceil(19000/gap);i++)v.tick(start+gap*i);
}

test('T059 the 21-run series keeps one animation clock, one final result and normal replay',()=>{
  const v=viewer({batch:'mixed'});
  v.aspect.value='9:16';v.aspect.onchange();
  const still=v.frame(),before=v.draws.length;
  v.heatStart.value='cool';v.repeatStart.click();
  assert.equal(v.draws.length,before+1);
  assert.ok(v.repeatStart.disabled&&v.heatStart.disabled);
  for(let n=1;n<=21;n++){
    assert.equal(v.queue.size,1);
    fullRun(v,n);
    assert.equal(v.repeatProgress.value,n);
    assert.equal(v.measurementCount.textContent,n+'회 완료');
    assert.equal(v.batchDialog.opens??0,n===21?1:0);
    if(n<21){
      v.at(3);
      assert.equal(v.result.hidden,true);
      assert.equal(v.frame().h,900);
      assert.equal(v.draws.at(-2).s,Number((22-1/30).toFixed(9)));
    }
  }
  assert.ok(still.h>900);
  assert.ok(v.draws.slice(before,-1).every(f=>f.h===900&&f.player===still.player));
  assert.equal(v.frame().h,still.h);
  v.at(22);
  assert.equal(v.result.dataset.reason,'complete');
  assert.equal(v.queue.size,0);
  assert.equal(v.repeatSave.disabled,false);
  assert.equal(v.heatEnd.disabled,false);
  assert.equal(v.repeatStart.disabled,true);
  v.batchReplay.click();v.skip.click();
  assert.equal(v.batchDialog.opens,2);
  assert.equal(v.result.dataset.reason,'skip');
  assert.equal(v.repeatProgress.value,21);
  v.repeatClear.click();
  assert.equal(v.repeatProgress.value,0);
  assert.equal(v.measurementCount.textContent,'21회 완료');
});

test('T059 replay moves straight to the new size and only a real pause requests a still',()=>{
  const v=viewer({batch:'mixed'});
  v.aspect.value='9:16';v.aspect.onchange();
  const paused=v.frame().h;
  v.repeatStart.click();
  fullRun(v,1,40);
  assert.equal(v.frame().h,720);
  assert.equal(v.draws.at(-2).h,900);
  fullRun(v,2,20);
  assert.equal(v.frame().h,720);
  fullRun(v,3,20);
  assert.equal(v.frame().h,900);
  assert.equal(v.draws.at(-2).h,720);
  v.tick(120000);v.tick(121000);
  v.repeatPause.click();
  assert.equal(v.frame().h,paused);v.at(4);
  assert.equal(v.queue.size,0);
  const count=v.draws.length;
  v.repeatStart.click();
  assert.equal(v.draws.length,count+1);v.at(3);
  v.skip.click();
  assert.equal(v.frame().h,paused);
  assert.equal(v.batchDialog.opens,1);
  assert.equal(v.result.dataset.reason,'skip');
});

test('T059 an undersampled round stops at the visible final still with all ten results',()=>{
  const v=viewer({batch:'mixed'});
  const paused=v.frame().w;
  v.repeatStart.click();
  fullRun(v,1,1000);
  assert.equal(v.measurementCount.textContent,'0회 완료');
  assert.equal(v.repeatProgress.value,0);
  assert.equal(v.queue.size,0);
  assert.equal(v.batchDialog.opens,1);
  assert.equal(v.batchGrid.children.length,10);
  assert.equal(v.result.dataset.reason,'complete');
  assert.equal(v.frame().w,paused);v.at(22);
  assert.equal(v.repeatStart.textContent,'이어서 측정');
  assert.ok(v.repeatSave.disabled);
});

test('T059 interrupted trials retain only finished rounds and require a matching explicit restart',()=>{
  const v=viewer({batch:'mixed'});
  v.aspect.value='9:16';v.aspect.onchange();
  v.repeatStart.click();fullRun(v,1,40);
  assert.equal(v.frame().h,720);
  v.tick(60000);v.tick(60300);
  v.document.hidden=true;v.document.emit('visibilitychange');
  v.window.emit('pagehide');
  assert.equal(v.repeatProgress.value,1);
  assert.equal(v.queue.size,0);
  v.document.hidden=false;v.document.emit('visibilitychange');
  assert.equal(v.queue.size,0);v.at(3.3);
  v.aspect.value='4:3';v.aspect.onchange();v.repeatStart.click();
  assert.match(v.repeatState.textContent,/이전과 같게/);
  assert.equal(v.queue.size,0);
  v.aspect.value='9:16';v.aspect.onchange();v.repeatStart.click();
  v.at(3);assert.equal(v.frame().h,720);
  assert.match(v.repeatState.textContent,/중단 1회/);
  fullRun(v,3,20);
  v.repeatPause.click();
  assert.equal(v.repeatProgress.value,2);
  assert.equal(v.queue.size,0);
  v.repeatStart.click();v.skip.click();
  assert.equal(v.queue.size,0);
  assert.equal(v.result.dataset.reason,'skip');
  assert.equal(v.repeatProgress.value,2);
  v.clearStats.click();assert.equal(v.repeatProgress.value,0);
});

test('T059 reduced motion, other modes and manual speed do not start a repeat test',()=>{
  for(const settings of [{batch:'special'},{batch:'standard'},{single:true},{batch:'mixed',reduced:true}]){
    const v=viewer(settings);
    v.repeatStart.click();assert.equal(v.queue.size,0);
    assert.equal(v.repeatProgress.value,0);
  }
  const v=viewer({batch:'mixed'});
  v.speed.value='.5';v.repeatStart.click();
  assert.equal(v.queue.size,0);
  v.speed.value='1';v.repeatStart.click();
  v.motion.emit('change',{matches:true});
  assert.equal(v.queue.size,0);
  assert.equal(v.batchDialog.opens,1);
  assert.equal(v.result.dataset.reason,'reduced');
});

test('T059 context loss ends a trial once and leaves saved rounds accessible',async()=>{
  const v=viewer({batch:'mixed'});
  v.repeatStart.click();fullRun(v,1);
  await v.fullscreen.click();
  assert.ok(v.cinema.classList.contains('expanded'));
  v.scene.emit('contextlost');v.scene.emit('contextlost');
  v.window.emit('pagehide');v.window.emit('pageshow');v.window.emit('resize');
  v.tick(100000);
  assert.equal(v.batchDialog.opens,1);
  assert.equal(v.result.dataset.reason,'error');
  assert.ok(!v.cinema.classList.contains('expanded'));
  assert.equal(v.repeatSave.disabled,false);
  assert.ok(v.repeatStart.disabled);
  assert.equal(v.repeatProgress.value,1);
  assert.equal(v.errors.length,1);
  assert.equal(v.queue.size,0);
});

test('T059 adaptive decision waits for replay and keeps standard results independent of a special opening',()=>{
  const v=viewer({batch:'standard'});
  v.aspect.value='16:9';v.aspect.onchange();
  v.play.onclick();
  for(let i=0;i<=105;i++){
    v.tick(40*i);
    if(i<105)assert.equal(v.frame().w,1100);
  }
  assert.equal(v.measurementCount.textContent,'1회 완료');
  assert.equal(v.lastP95.textContent,'40.0 ms');
  assert.equal(v.fadeCount.textContent,'—');
  assert.equal(v.volleyP95.textContent,'—');
  assert.equal(v.batchDialog.opens,1);
  v.batchReplay.onclick();
  assert.equal(v.frame().w,880);
  assert.equal(v.queue.size,1);
  v.scene.emit('contextlost');
  assert.equal(v.queue.size,0);
  assert.equal(v.batchDialog.opens,2);
  assert.equal(v.result.dataset.reason,'error');
  assert.equal(v.measurementCount.textContent,'1회 완료');
});
