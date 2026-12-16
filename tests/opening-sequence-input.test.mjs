import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cardMetadata, fromSnapshot, playerInput } from '../prototypes/opening-sequence/card-input.mjs';
import { resolveOpening } from '../prototypes/opening-sequence/card-uniform.mjs';

const source=JSON.parse(readFileSync(new URL('../data/research/current-catalog-observations.json',import.meta.url),'utf8'));
const sample=source.observations.flatMap(o=>o.verified_fields?.players_payload??[]);
const teams=cardMetadata(source);
const special=cardId=>({kind:'special',cardId});

test('T059 observed card keys carry the team alone and cover all position codes',()=>{
  assert.equal(Object.keys(teams).length,79);
  assert.equal(new Set(sample.map(p=>p.position)).size,13);
  for(const {id,name,position,team,overallRating} of sample){
    assert.deepEqual(teams[id],{team});
    const projected=playerInput({id,name,position,overallRating},teams);
    assert.equal(projected.club,team);
    assert.equal(projected.name,name);
    assert.equal(projected.position,position);
    assert.equal(projected.rating,overallRating);
    assert.equal(projected.number,null);
    assert.equal(projected.color,null);
  }
});

test('T059 reject conflicting team evidence and keep different cards for one name distinct',()=>{
  const a={id:'007',team:'First'},b={id:'7',team:'Second'};
  const table=cardMetadata({observations:[{verified_fields:{players_payload:[
    a,b,a,{id:'007',team:'National'},a,{id:'8',team:''},{id:7,team:'Other'},null
  ]}}]});
  assert.deepEqual(table,{'7':{team:'Second'}});
  const players=Object.freeze([a,b].map(({id})=>Object.freeze({id,name:'Kim'})));
  assert.equal(fromSnapshot({players},special('007'),table).club,'');
  assert.equal(fromSnapshot({players},special('7'),table).club,'Second');
  for(const result of [{kind:'standard'},special(7),special('77'),special(null),null]){
    assert.equal(fromSnapshot({players},result,table),null);
  }
  assert.equal(fromSnapshot({players:[...players,players[0]]},special('007'),table),null);
  assert.equal(fromSnapshot({players:[{id:'7'}]},special('7'),table),null);
  assert.equal(fromSnapshot(null,special('7')),null);
});

test('T059 per-card surface settings preserve the saved name, position, OVR and order',()=>{
  const player=Object.freeze({
    id:'90071992547409931',name:'한 결',slug:'han',position:'RMF',overallRating:103,
    playingStyle:null,playingStyleDefensive:null,imageUrl:'https://example.invalid/card.png',playerType:7
  });
  const snapshot=Object.freeze({players:Object.freeze([player])});
  const settings=Object.freeze({[player.id]:Object.freeze({
    team:'서울',shirtName:'Han',number:0,color:'#A7DFEB',name:'Other',position:'GK',rating:70
  })});
  assert.deepEqual(fromSnapshot(snapshot,special(player.id),settings),{
    name:'한 결',shirtName:'HAN',position:'RMF',rating:103,club:'서울',number:0,color:'#a7dfeb'
  });
  assert.equal(fromSnapshot(snapshot,special(player.id)).number,null);
});

test('T059 text is bounded by code points and invalid display values stay absent',()=>{
  const input=playerInput({name:'   Rene\u0301\t\u202e김\u0000 ',position:' rwf ',number:'09',rating:'100'});
  assert.deepEqual(input,{name:'René 김',shirtName:'RENÉ 김',position:'RWF',number:9,rating:100,club:'',color:null});
  const long=playerInput({name:'𠮷'.repeat(60),shirtName:'ß'.repeat(24)});
  assert.equal(long.name,'𠮷'.repeat(48));
  assert.equal(long.shirtName,'S'.repeat(36));
  for(const number of [NaN,true,'1.2','3A',-1,100,null,'']){
    assert.equal(playerInput({name:'A',number}).number,null);
  }
  assert.deepEqual(playerInput({name:'A',rating:201,position:'ATTACK',color:'red'}),
    {name:'A',shirtName:'A',position:null,rating:null,club:'',number:null,color:null});
  assert.equal(playerInput({name:'   '}),null);
});

const address='https://efimg.com/efootballhub22/images/player_cards/002_l.png';
const saved=(imageUrl=address)=>({players:[{id:'1',name:'Other'},{id:'002',name:'Selected',position:'LB',imageUrl}]});
const selected=special('002');
function shirt(){
  const data=new Uint8ClampedArray(20*20*4);
  for(let i=0;i<data.length;i+=4)data.set([34,92,214,255],i);
  return {data,width:20,height:20};
}

test('T059 only an unlisted shirt without a local option needs the card image',async()=>{
  let calls=0;
  const readImage=async()=>{calls++;return shirt();};
  const resolve=options=>resolveOpening(saved(),selected,{readImage,...options});
  assert.equal((await resolve({metadata:{'002':{team:'Madrid Chamartin B'}}})).kit.club,'Real Madrid');
  assert.equal((await resolve({kitId:'BAR'})).source,'manual');
  assert.equal((await resolve({metadata:{'002':{color:'#225cd6'}}})).source,'color');
  assert.equal((await resolve({color:'#225cd6'})).source,'color');
  assert.equal((await resolve({image:shirt()})).source,'card');
  assert.equal((await resolve({image:{},color:'#225cd6'})).source,'color');
  assert.equal(await resolveOpening(saved(),{kind:'standard'},{readImage}),null);
  assert.equal(await resolveOpening(saved(),special('2'),{readImage}),null);
  assert.equal(calls,0);
  const profile=await resolve({});
  assert.equal(calls,1);
  assert.equal(profile.sampled,'#225cd6');
  assert.equal(profile.kit.main,'#225cd6');
});

test('T059 untrusted card URLs never reach the reader and failed reads keep the same player',async()=>{
  const calls=[];
  const readImage=async url=>{calls.push(url);throw Error('CORS');};
  for(const url of [null,'','http://efimg.com/x','https://efimg.com.example/x','https://efimg.com@example.org/x',
    'https://example.org@efimg.com/x','https://a:b@efimg.com/x','https://efimg.com:443/x',
    'https://efimg.com:9000/x','data:image/png;base64,AA==',address]){
    const profile=await resolveOpening(saved(url),selected,{readImage});
    assert.equal(profile.source,'default');
    assert.equal(profile.name,'Selected');
  }
  assert.deepEqual(calls,[address]);
});

test('T059 cancellation and timeout settle even if a pending image reader ignores abort',async()=>{
  let active,calls=0;
  const readImage=(_url,signal)=>{active=signal;calls++;return new Promise(()=>{});};
  const controller=new AbortController();
  const options={readImage,signal:controller.signal};
  const opening=resolveOpening(saved(),selected,options);
  controller.abort();
  assert.equal(await opening,null);
  assert.ok(active.aborted);
  assert.equal(await resolveOpening(saved(),selected,options),null);
  assert.equal(calls,1);
  const timed=await resolveOpening(saved(),selected,{readImage,timeoutMs:5});
  assert.equal(timed.source,'default');
  assert.ok(active.aborted);
});

test('T059 an in-flight image stays attached to the original selection and honours the shirt crop',async()=>{
  const snapshot=saved(),image=shirt();
  for(let row=0;row<20;row++)for(let x=0;x<10;x++)image.data.set([246,101,170,255],(20*row+x)*4);
  const box=[0,0,.5,1];
  const opening=resolveOpening(snapshot,selected,{
    readImage:async()=>image,box,metadata:{'002':{number:19,shirtName:'A'}}
  });
  snapshot.players[1].name='Changed';
  box[0]=.5;
  const profile=await opening;
  assert.equal(profile.name,'Selected');
  assert.equal(profile.shirtName,'A');
  assert.equal(profile.number,19);
  assert.equal(profile.sampled,'#f665aa');
});

test('T059 browser image reads omit credentials, block redirects and release downsampled surfaces',async t=>{
  const requests=[],draws=[];
  let closed=0,redirected=false;
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    requests.push({url,...options});
    return {ok:true,redirected,blob:async()=>new Blob([],{type:'image/png'})};
  });
  const previous={};
  for(const key of ['document','createImageBitmap'])previous[key]=Object.getOwnPropertyDescriptor(globalThis,key);
  t.after(()=>{
    for(const [key,desc] of Object.entries(previous)){
      if(desc)Object.defineProperty(globalThis,key,desc);
      else delete globalThis[key];
    }
  });
  globalThis.createImageBitmap=async()=>({width:600,height:900,close(){closed++;}});
  globalThis.document={createElement:()=>({getContext:()=>({
    drawImage:(_bitmap,...args)=>draws.push(args),getImageData:shirt
  })})};
  assert.equal((await resolveOpening(saved(),selected)).source,'card');
  assert.equal(requests[0].url,address);
  assert.equal(requests[0].mode,'cors');
  assert.equal(requests[0].credentials,'omit');
  assert.equal(requests[0].referrerPolicy,'no-referrer');
  assert.equal(requests[0].redirect,'error');
  assert.deepEqual(draws,[[0,0,160,240]]);
  assert.equal(closed,1);
  redirected=true;
  assert.equal((await resolveOpening(saved(),selected)).source,'default');
  assert.equal(closed,1);
});
