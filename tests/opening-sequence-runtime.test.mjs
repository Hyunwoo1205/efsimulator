import test from 'node:test';
import assert from 'node:assert/strict';
import { createRuntime } from '../prototypes/opening-sequence/app-runtime.mjs';
import { releaseTeams,releasePrints } from '../prototypes/opening-sequence/build-app.mjs';
import { readFileSync } from 'node:fs';
import { composedCard } from '../prototypes/opening-sequence/composition.mjs';
import { createOpeningInput, playOpening } from '../services/efsimulator-app/lib/simulator/opening.mjs';

const id='9007199254740993',other='9007199254740992';
test('T059 names and numbers use the exact card and team, even without an atlas kit',()=>{
  const rows=[{memberIds:[id,other,'123']}];
  const teams={[id]:{team:'One'},[other]:{team:'Two'},'123':{team:'Two'}};
  const book={sources:['https://example.org/kit'],cards:{
    [id]:['One','A. XI',17,'shirt',0],[other]:['Two','XI',null,'unverified',null],
    '999':['Two','UNUSED',9,'roster',0]
  }};
  assert.deepEqual(releasePrints(rows,teams,book),{
    [id]:{shirtName:'A. XI',number:17},[other]:{shirtName:'XI',number:null}});
  assert.throws(()=>releasePrints(rows,{...teams,[id]:{team:'Two'}},book),/team mismatch/);
  assert.throws(()=>releasePrints([{memberIds:[Number(id)]}],teams,book),/string card ID/);
  for(const entry of [['One','',1,'shirt',0],['One','XI',100,'roster',0],['One','XI',3,'unverified',null],
    ['One','XI',3,'roster',8],['One','<XI>',3,'shirt',0]]){
    assert.throws(()=>releasePrints(rows,teams,{...book,cards:{[id]:entry}}),/Invalid print/);
  }
});

test('T059 published kit references remain valid and isolated from player data',()=>{
  const book=JSON.parse(readFileSync(new URL('../prototypes/opening-sequence/shirt-prints.json',import.meta.url),'utf8'));
  const teams=Object.fromEntries(Object.entries(book.cards).map(([id,[team]])=>[id,{team}]));
  const memberIds=Object.keys(teams);
  const prints=releasePrints([{memberIds}],teams,book);
  assert.ok(memberIds.length>=441);
  assert.equal(Object.keys(prints).length,memberIds.length);
  assert.deepEqual(prints['105877654846760'],{shirtName:'HAKIMI',number:2});
  assert.deepEqual(prints['105902082476859'],{shirtName:'ANGEL',number:7});
  for(const print of Object.values(prints))assert.deepEqual(Object.keys(print),['shirtName','number']);
});

test('release projects known kits by exact card ID and discards all unrelated fields',()=>{
  const rows=[{memberIds:[id,other]}];
  const records={[id]:{team:'Barcelona',name:'unused'},[other]:{team:'Unknown'},'12':{team:'Arsenal FC'}};
  assert.deepEqual(releaseTeams(rows,records),{[id]:{team:'FC Barcelona'}});
  assert.throws(()=>releaseTeams(rows,{}),/No matching/);
  assert.throws(()=>releaseTeams([{memberIds:[Number(id)]}],records),/string card ID/);
});
const players=[
  {id:other,name:'Player A',playerType:5,position:'GK',overallRating:99},
  {id,name:'Player B',playerType:7,position:'CF',overallRating:81},
];
const standards=n=>Array.from({length:n},()=>({kind:'standard'}));
const mixed={
  count:10,leaderId:id,players,
  results:[{kind:'special',cardId:other},...standards(8),{kind:'special',cardId:id}]
};
const single={count:1,leaderId:id,players:[players[1]],results:[mixed.results.at(-1)]};
const empty=count=>({count,leaderId:null,players:[],results:standards(count)});

function fixture(paint=()=>true){
  const win=Object.assign(new EventTarget(),{devicePixelRatio:3});
  const doc=Object.assign(new EventTarget(),{defaultView:win,hidden:false});
  const canvas=Object.assign(new EventTarget(),{ownerDocument:doc,clientWidth:360,clientHeight:640});
  const badges=[],target={};
  const layer={style:{setProperty(k,v){this[k]=v;}},
    querySelector:k=>k==='[data-trend-crest]'?target:null};
  const data={teams:{[id]:{team:'Arsenal FC'}},prints:{[id]:{number:10,shirtName:'B. XI'},[other]:{number:3}}};
  const env={};
  const frames=[],disposals=[],starts=[];
  const runtime=createRuntime({
    data,env,preload:(input,source)=>{assert.equal(input,data);assert.equal(source,env);return 123;},
    start:async(surface,input,options)=>{
      assert.equal(surface,canvas);assert.equal(input,data);assert.equal(options.env,env);
      starts.push(options.signal);
      const render=(s,w,h,view,profile,linked,preview,aspect,film)=>{
        frames.push({s,w,h,view,profile,linked,preview,aspect,film});
      };
      render.paintCrest=(club,element)=>{
        badges.push([club,element===target]);return paint();
      };
      render.dispose=()=>disposals.push(options.signal);
      return render;
    }
  });
  const prepare=(input=mixed,signal=new AbortController().signal)=>runtime.prepare({input,canvas,layer,signal});
  return {runtime,prepare,win,doc,canvas,layer,style:layer.style,frames,disposals,starts,badges};
}

test('T059 only Big Time, Epic and Show Time keep the volley after the same pullback',async()=>{
  for(const playerType of [7,5,8,6,999,undefined]){
    const {prepare,frames,style,badges}=fixture();
    const run=await prepare({...single,players:[{...players[1],playerType}]});
    const kick=[7,5,8].includes(playerType);
    assert.equal(run.durationMs,kick?19000:16910);
    for(const ms of [0,9360,10560,11079]){
      run.draw(ms);assert.equal(frames.at(-1).s,3+ms/1000);
    }
    run.draw(11080);assert.ok(Math.abs(frames.at(-1).s-(kick?14.08:16.17))<1e-9);
    const cue=kick?14711:12621;
    run.draw(cue-1);assert.equal(style.visibility,'hidden');
    run.draw(cue+1);assert.equal(style.visibility,'visible');
    run.draw(run.durationMs);assert.equal(frames.at(-1).s,22);
    assert.deepEqual(badges,[]);run.dispose();
  }
});

test('T059 Trend builds the three clues on one Standard card, skipping unavailable crests',async()=>{
  for(const [leaderId,paint,linked] of [[id,()=>true,true],[other,()=>true,false],
    [id,()=>false,false],[id,()=>{throw Error('missing bitmap')},false]]){
    const {prepare,frames,style,badges}=fixture(paint);
    const count=linked?10:1;
    const input={count,leaderId,players:[{...players[1],id:leaderId,playerType:3}],
      results:[...standards(count-1),{kind:'special',cardId:leaderId}]};
    const run=await prepare(input);
    assert.equal(run.durationMs,linked?4200:3380);
    assert.deepEqual(badges,leaderId===id?[['ARS',true]]:[]);
    const check=(t,...expected)=>{
      run.draw(t);
      assert.equal(style.visibility,'visible');
      assert.deepEqual(['rating','position','team'].map(k=>Number(style['--trend-'+k])),expected);
    };
    run.draw(1000);assert.equal(style.visibility,'hidden');
    check(1700,0,0,0);check(2150,1,0,0);check(2650,1,0,0);
    check(2880,1,1,0);check(3380,1,1,0);
    if(linked){check(3610,1,1,1);check(4200,1,1,1);}
    for(const {profile} of frames)assert.deepEqual(profile,
      {cardId:leaderId,trend:true,playerType:3,teamId:leaderId===id?'ARS':null});
    run.dispose();
  }
});

test('T059 private runtime uses the stored Big Time leader and only its exact shirt metadata',async()=>{
  const {runtime,prepare,frames,style,canvas}=fixture();
  assert.equal(runtime.preload(),123);
  const before=structuredClone(mixed);
  const run=await prepare();
  assert.equal(run.durationMs,19000);
  run.draw(0);
  assert.equal(style.visibility,'hidden');
  const {profile,s,linked,view,preview}=frames[0];
  assert.equal(s,3);assert.equal(linked,true);assert.equal(view,'film');assert.equal(preview,'auto');
  assert.equal(profile.cardId,id);
  assert.equal(profile.name,'Player B');assert.equal(profile.grade,'Big Time');
  assert.equal(profile.number,10);assert.equal(profile.source,'club');
  assert.equal(profile.shirtName,'B. XI');
  assert.deepEqual(mixed,before);
  run.draw(14710);assert.equal(style.visibility,'hidden');
  run.draw(14800);assert.equal(style.visibility,'visible');
  const card=composedCard(17.8,canvas.clientWidth/canvas.clientHeight);
  assert.equal(Number(style.opacity),card.opacity);
  assert.ok(Number(style.opacity)>0&&Number(style.opacity)<1);
  assert.match(style.transform,/rotate\(.*deg\) scale\(/);
  run.draw(19040);run.draw(19500);
  assert.equal(frames.at(-1).s,22);
  assert.equal(frames.length,4);
  run.dispose();assert.equal(style.visibility,'hidden');
});

test('T059 printing changes only the shirt, including during the original pullback',async()=>{
  const {prepare,frames,canvas}=fixture();
  canvas.clientWidth=390;canvas.clientHeight=844;
  for(const player of players){
    const run=await prepare({count:1,leaderId:player.id,players:[player],
      results:[{kind:'special',cardId:player.id}]});
    for(const ms of [0,9359,9360,10000,10559,10560,19000])run.draw(ms);
    run.dispose();
  }
  assert.equal(frames[3].profile.shirtName,'PLAYER A');
  assert.equal(frames[3].profile.number,3);
  assert.equal(frames[10].profile.shirtName,'B. XI');
  assert.equal(frames[10].profile.number,10);
  for(let i=0;i<7;i++){
    const {profile:a,...before}=frames[i],{profile:b,...after}=frames[i+7];
    assert.deepEqual(before,after);
    assert.equal(before.film.aspect,9/16);
    assert.ok(!('showShirt' in a)&&!('showShirt' in b));
  }
});

test('T059 single and ten anonymous cards share a neutral stage and finite reveal',async()=>{
  for(const n of [1,10]){
    const {prepare,frames,style}=fixture();
    const run=await prepare(empty(n));
    assert.equal(run.durationMs,4200);
    run.draw(0);run.draw(1049);
    assert.equal(style.visibility,'hidden');
    run.draw(1150);assert.equal(style.visibility,'visible');
    assert.match(style.transform,/perspective/);
    assert.ok(Number(style.opacity)>0&&Number(style.opacity)<1);
    run.draw(4200);
    assert.equal(style.opacity,'1');
    assert.equal(style['--glint'],'130%');
    for(const frame of frames)assert.deepEqual(frame.profile,{standard:true});
    run.dispose();assert.equal(style.visibility,'hidden');
  }
});

test('T059 unavailable or inconsistent leaders fail before starting, unknown types stay neutral',async()=>{
  const {prepare,frames,starts}=fixture();
  for(const invalid of [{...mixed,leaderId:other},{...single,players:[]},
    {...single,players:[...single.players,...single.players]},{...single,count:2},
    {...single,leaderId:null}]){
    await assert.rejects(prepare(invalid));assert.equal(starts.length,0);
  }
  const run=await prepare({...single,players:[{...players[1],playerType:999}]});
  run.draw(0);assert.equal(frames[0].profile.grade,'등급 미확인');
  assert.equal(frames[0].profile.playerType,999);
  run.dispose();
});

test('T059 early and late aborts release only their own renderer without hiding a later reveal',async()=>{
  const {prepare,starts,frames,style,disposals}=fixture();
  const ac=new AbortController();
  ac.abort();
  await assert.rejects(prepare(single,ac.signal),{name:'AbortError'});
  assert.equal(starts.length,0);
  const late=new AbortController(),pending=prepare(single,late.signal);
  late.abort();
  await assert.rejects(pending,{name:'AbortError'});
  assert.deepEqual(disposals,[late.signal]);
  const live=new AbortController(),first=await prepare(single,live.signal);
  first.draw(0);first.draw(17000);live.abort();
  assert.equal(style.visibility,'hidden');
  const second=await prepare(single);
  second.draw(0);second.draw(17000);
  first.dispose();first.draw(18000);
  assert.equal(style.visibility,'visible');
  assert.equal(frames.length,4);
  assert.deepEqual(disposals,[late.signal,live.signal]);
  second.dispose();second.dispose();assert.equal(disposals.length,3);
});

test('T059 adaptive size applies only to later, comparable complete plays',async()=>{
  const {prepare,frames,canvas,doc,win}=fixture();
  const round=async({gap=40,input=single,interrupt,limit}={})=>{
    const run=await prepare(input);
    run.draw(0);
    const height=frames.at(-1).h;
    if(interrupt)interrupt();
    const end=limit??run.durationMs;
    for(let ms=gap;ms<end;ms+=gap)run.draw(ms);
    run.draw(end);
    run.dispose();return height;
  };
  assert.equal(await round({limit:18000}),900);
  assert.equal(await round({interrupt:()=>doc.dispatchEvent(new Event('visibilitychange'))}),900);
  assert.equal(await round({interrupt:()=>win.dispatchEvent(new Event('pagehide'))}),900);
  assert.equal(await round({interrupt:()=>{canvas.clientWidth=400;}}),900);
  canvas.clientWidth=360;
  assert.equal(await round({gap:1000}),900);
  assert.equal(await round(),900);
  assert.equal(await round({input:empty(1),gap:20}),900);
  assert.equal(await round({gap:20}),720);
  assert.equal(await round({gap:20}),720);
  assert.equal(await round({gap:20}),900);
});

test('T059 app controller and private runtime complete one saved result despite late skip',async()=>{
  for(const batch of [single,mixed,empty(1),empty(10)]){
    const {runtime,win,doc,canvas,layer,frames,disposals}=fixture();
    const input=createOpeningInput(batch,batch.players);
    const phases=[],reduced=new EventTarget();
    let reveals=0,frame=null,timer=null;
    Object.assign(win,{
      document:doc,matchMedia:()=>reduced,performance:{now:()=>0},
      requestAnimationFrame(fn){frame=fn;return 1;},cancelAnimationFrame(){frame=null;},
      setTimeout(fn){timer=fn;return 2;},clearTimeout(){timer=null;}
    });
    const session=playOpening({input,canvas,layer,env:win,load:async()=>runtime,
      onPhase:phase=>phases.push(phase),onResults:()=>{reveals++;}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(phases,['loading','3d']);
    assert.equal(timer,null);
    assert.equal(frames[0].profile.cardId??null,batch.leaderId);
    frame(0);
    frame(batch.leaderId?15000:1500);
    assert.equal(layer.style.visibility,'visible');
    assert.equal(reveals,0);
    frame(batch.leaderId?19000:4200);
    session.skip();session.dispose();
    assert.equal(layer.style.visibility,'hidden');
    assert.equal(reveals,1);
    assert.equal(disposals.length,1);
    assert.equal(disposals[0].aborted,true);
  }
});

test('publication controls the leader shirt and profile even for clubs without licensed artwork',async()=>{
  const kit={club:'Japan',pattern:'piping',main:'#12161b',second:'#f6f8ff',accent:'#818891',shorts:'#161821',socks:'#121212'};
  const overlay={id,team:'Japan',shirtName:'EXAMPLE',number:23,kit};
  for(const input of [single,mixed]){
    const {prepare,frames}=fixture();
    const play=await prepare({...input,shirt:overlay});play.draw(0);
    const p=frames[0].profile;
    assert.equal(p.club,'Japan');assert.equal(p.kit.id,'CAT');assert.equal(p.kit.main,kit.main);
    assert.equal(p.shirtName,'EXAMPLE');assert.equal(p.number,23);assert.equal(p.cardId,id);
    play.dispose();
  }
  const {prepare,frames}=fixture();
  const play=await prepare({...single,shirt:{...overlay,id:other}});play.draw(0);
  assert.equal(frames[0].profile.number,10);play.dispose();
  const trend=fixture();
  const reveal=await trend.prepare({...single,players:[{...players[1],playerType:3}],shirt:{...overlay,team:'FC Barcelona',kit:null}});
  assert.deepEqual(trend.badges,[['BAR',true]]);reveal.dispose();
});
