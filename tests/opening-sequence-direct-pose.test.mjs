import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pose,poseFromJoints} from '../prototypes/opening-stage3/player.mjs';

function rig(){
  const bones=[
    {name:'root',parent:-1,local:[0,.9,0]},
    {name:'spine',parent:0,local:[0,.3,0]},
    {name:'head',parent:1,local:[0,.4,.015]},
    {name:'foot',parent:0,local:[-.1,-.86,.06]}
  ];
  const inverse=new Float32Array(bones.length*16);
  for(let i=0;i<bones.length;i++){
    inverse.set([1,0,0,0,0,1,0,0,0,0,1,0,-.01*i,-.91+.1*i,.05*i,1],i*16);
  }
  const tracks=[
    {id:0,path:'translation',keys:[1,2,3,3,4,5]},
    {id:1,path:'rotation',keys:new Float32Array([0,0,0,1,0,1,0,0])}
  ];
  return {bones,inverse,clips:[{times:[0,1],duration:1,tracks}]};
}

// Reference the previous duplicate-key path through real GLB clip evaluation.
function withClip(model,travel,joints){
  const tracks=[{id:0,path:'translation',keys:[...travel,...travel]}];
  model.bones.forEach(({name},id)=>{
    const q=joints[name];
    if(q)tracks.push({id,path:'rotation',keys:Float64Array.from([...q,...q])});
  });
  return pose({...model,clips:[{times:[0,1],duration:1,tracks}]},0);
}

test('T059 direct joint evaluation matches duplicate keys with sparse rotations, signs and arbitrary norms',()=>{
  const model=rig();
  for(const root of [[-0,0,-0,1],[.123,-.456,.055,-.6],[1,2,3,4],[0,0,0,-1]]){
    const travel=[-0,1.087,-0];
    const joints={root,head:[.1,-.2,0,.92],foot:new Float32Array([.03,0,.025,.97])};
    const original=structuredClone(joints);
    const actual=poseFromJoints(model,travel,joints);
    assert.deepEqual(actual,withClip(model,travel,joints));
    assert.deepEqual(actual.points[0],[-0,1.087,-0]);
    const [x,y,z,w]=root.map(v=>v/Math.hypot(...root));
    assert.equal(actual.skin[0][1],2*(x*y-w*z));
    assert.deepEqual(joints,original);
  }
  assert.deepEqual(poseFromJoints(model,model.bones[0].local,{}),pose(model));
});

test('T059 arbitrary seeks and subsequent authored clip sampling leave previous poses and inputs intact',()=>{
  const model=rig(),original=structuredClone(model);
  const before=pose(model,0,.5),saved=structuredClone(before);
  assert.deepEqual(before.points[0],[2,3,4]);
  const initial=poseFromJoints(model,[1,2,3],{root:[0,1,0,0]});
  const retained=structuredClone(initial);
  for(const t of [3,6.89,8.66,12.36,15.27,17.711,18.89,22,3,12.36]){
    const travel=[Math.sin(t),.9,t/10];
    const joints={spine:[0,Math.sin(t),0,Math.cos(t)],foot:[t/100,.01,-.02,.99]};
    assert.deepEqual(poseFromJoints(model,travel,joints),withClip(model,travel,joints));
  }
  assert.deepEqual(before,saved);
  assert.deepEqual(initial,retained);
  assert.deepEqual(pose(model,0,.5),saved);
  assert.deepEqual(model,original);
});
