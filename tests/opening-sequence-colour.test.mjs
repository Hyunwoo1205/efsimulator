import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearestShirt, sampleShirt } from '../prototypes/opening-sequence/shirt-colour.mjs';

function artwork(pixel,width=240,height=340){
  const data=new Uint8ClampedArray(4*width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const rgba=pixel(x,y);
    if(rgba)data.set(rgba,4*(y*width+x));
  }
  return {data,width,height};
}

test('T059 sky blue cloth dominates a busy card, exposed skin and a narrow stripe',()=>{
  const card=artwork((x,y)=>{
    if(y<93||y>245)return [253,225,33,255]; // header and nameplate
    if(y<152&&x>74&&x<175)return [186,114,70,255];
    if(y>=152&&x>68&&x<185){
      if(x>117&&x<138)return [17,29,51,255];
      if(y>179&&y<191)return [255,255,255,255]; // sponsor
      return y%8<3?[107,189,222,255]:[131,209,245,255];
    }
    return (x+y)%2?[206,46,78,255]:[253,225,33,255];
  });
  const sample=sampleShirt(card),palette=['#0b172c','#77c9ec','#ffdd22','#ca2e4a','#ffffff'];
  assert.equal(nearestShirt(sample,palette),'#77c9ec');
  assert.equal(sampleShirt(card),sample);
  assert.equal(sampleShirt(card,[.5,.58,.06,.1]),'#111d33');
});

test('T059 white and black shirts survive bright badges and transparent edges',()=>{
  for(const [rgb,expected] of [[[249,249,249],'#f9f9f9'],[[11,13,15],'#0b0d0f']]){
    const shirt=[...rgb,255];
    const card=artwork((x,y)=>{
      if(x<88||x>165||y<136||y>236)return [255,180,4,42];
      if(x>100&&x<141&&y>147&&y<176)return [242,45,73,255];
      return shirt;
    });
    assert.equal(sampleShirt(card),expected);
  }
});

test('T059 margin votes suppress solid backgrounds around a small torso',()=>{
  const card=artwork((x,y)=>x>=105&&x<150&&y>=135&&y<232?[229,35,54,255]:[19,29,36,255]);
  assert.equal(sampleShirt(card),'#e52336');
});

test('T059 explicit crop can select an off-centre jersey and skip transparency',()=>{
  const card=artwork((x,y)=>x>170&&y>190?[27,145,58,255]:null);
  assert.equal(sampleShirt(card),null);
  assert.equal(sampleShirt(card,[.75,.65,.25,.2]),'#1b913a');
});

test('T059 missing pixels, empty regions and skin-only samples have no shirt signal',()=>{
  const empty=artwork(()=>null),face=artwork(()=>[188,120,83,255]);
  for(const image of [null,{},empty,face,{width:12,height:2,data:empty.data}])
    assert.equal(sampleShirt(image),null);
  for(const crop of [[0,0,1],[0,0,-1,.3],[.01,0,1,1],[0,0,.001,1],[0,0,1,NaN]])
    assert.equal(sampleShirt(face,crop),null);
  assert.equal(sampleShirt(face,[0,0,1,1]),'#bc7853');
});

test('T059 perceptual palette matching preserves original colours and handles invalid entries',()=>{
  const palette=['#fcfaf9',null,'bad','#050911','#68CEF4','#3c1c9c'];
  assert.equal(nearestShirt('#6ac2ee',palette),'#68CEF4');
  assert.equal(nearestShirt('#f9f9f9',palette),'#fcfaf9');
  assert.equal(nearestShirt('#030509',palette),'#050911');
  assert.equal(nearestShirt('#123abc',['#123ABC','#123abc']),'#123ABC');
  assert.equal(nearestShirt('123456',palette),null);
  assert.equal(nearestShirt('#123456',[]),null);
  assert.equal(nearestShirt('#123456',null),null);
});
