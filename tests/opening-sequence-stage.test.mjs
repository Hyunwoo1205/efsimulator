import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stageFor,stageTints } from '../prototypes/opening-sequence/stage.mjs';
import { grades } from '../prototypes/opening-stage5/timeline.mjs';
import { playerGrade } from '../services/efsimulator-app/lib/catalog-order.mjs';

test('T059 automatic stage and visible name follow the exact numeric source type, never pack text',()=>{
  for(const playerType of [7,5,8,3,6]){
    const row=Object.freeze({playerType,packTitle:'Big Time & Epic',grade:'Other'});
    const stage=stageFor(row);
    assert.equal(stage,grades[playerType]);
    assert.equal(stage.name,playerGrade(row).label);
  }
  for(const playerType of ['7','5','__proto__',{},null,undefined,9,NaN]){
    assert.equal(stageFor({playerType,grade:'Big Time'}),grades.unknown);
  }
  assert.equal(stageFor(null),grades.unknown);
});

test('T059 six distinct preview palettes leave the underlying grade intact',()=>{
  const row=Object.freeze({playerType:8});
  const stages=[7,5,8,3,6,'unknown'].map(key=>stageFor(row,key));
  assert.equal(new Set(stages.map(s=>s.warm)).size,6);
  assert.equal(new Set(stages.map(s=>s.accent)).size,6);
  for(const [index,stage] of stages.entries()){
    assert.ok(stage.strength>0&&stage.strength<=1);
    if(index)assert.ok(stage.strength<stages[index-1].strength);
  }
  for(const invalid of ['auto',0,null,'constructor','5',false])assert.equal(stageFor(row,invalid),grades[8]);
});

test('T059 Trend recolours the empty pitch, beams and stadium without leaking to Standard',()=>{
  const expected={
    beam:[.12,.86,.68],flare:[.67,.89,1],
    grassA:[.016,.087,.084],grassB:[.021,.128,.105],distanceTint:[.016,.046,.067],
    ledBase:[.012,.092,.115],ledGlow:[.13,.77,.49],stars:[1,1,1],halos:[.66,.88,1]
  };
  const lights=stageTints(...Object.keys(expected)),independent=stageTints('ledGlow');
  const values=()=>Object.fromEntries(Object.entries(lights.uniforms).map(([key,u])=>[key,u.value]));
  const hex=v=>'#'+v.map(c=>Math.round(255*c).toString(16).padStart(2,'0')).join('');
  const original=lights.uniforms.beam;
  assert.deepEqual(values(),expected);
  lights.select(true);
  const trend=values();
  assert.equal(hex(trend.beam),grades[3].warm);
  assert.equal(hex(trend.flare),grades[3].accent);
  assert.deepEqual(trend.ledGlow,trend.beam);
  assert.deepEqual(trend.halos,trend.flare);
  for(const rgb of Object.values(trend)){
    assert.ok(rgb[2]>rgb[1]&&rgb[1]>rgb[0]);
    assert.ok(rgb.every(c=>c>=0&&c<=1));
  }
  assert.deepEqual(independent.uniforms.ledGlow.value,expected.ledGlow);
  lights.select(true);assert.deepEqual(values(),trend);
  lights.select();assert.deepEqual(values(),expected);
  lights.select(true);lights.select(false);
  assert.deepEqual(values(),expected);
  assert.equal(lights.uniforms.beam,original);
});
