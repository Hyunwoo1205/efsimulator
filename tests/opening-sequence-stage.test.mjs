import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stageFor } from '../prototypes/opening-sequence/stage.mjs';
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
