import test from 'node:test';
import assert from 'node:assert/strict';
import { REVEAL, DURATION } from '../prototypes/opening-stage2/camera.mjs';
import { decode, pose, deform } from '../prototypes/opening-stage3/player.mjs';
import { buildEntrance } from '../prototypes/opening-stage4/build.mjs';
import { venueCamera } from '../prototypes/opening-stage4/venue-camera.mjs';
import { cardFrame, lightingAt, titleFrame } from '../prototypes/opening-stage5/timeline.mjs';

const sizes = [[1280,720],[960,720],[540,960]];
const paths = ['A','B'], sides = ['left','right'], variants = ['classic','quick'];
const lock = 4.53;
const inset = (C,b) => Math.min(b.x,b.y,C.w-b.x-b.w,C.h-b.y-b.h);

// Measure clipping throughout the transition separately from overlap
// with the player. Alpha and width are visual cues, not a user reading test.
test('T059 stage 5 card entry, first usable size and final lock agree across camera paths', t => {
  for (const [w,h] of sizes) {
    const onset = {};
    for (const path of paths) for (const side of sides) for (const variant of variants) {
      let positiveAlpha, visible, inside, usable;
      for (let ms=REVEAL*1000;ms<=lock*1000;ms++) {
        const C=venueCamera(w,h,ms/1000,path,side), card=cardFrame(C,variant);
        const id=[w,path,side,variant,ms].join(' ');
        assert.ok(card.alpha>=0 && card.alpha<=1 && card.h>0 && card.w>0,id);
        assert.ok(Math.abs(card.w/card.h-240/340)<1e-8,id);
        assert.ok(inset(C,card)>20,id);
        if (card.alpha>0) {
          positiveAlpha??=ms;
          if (card.x<C.w && card.x+card.w>0 && card.y<C.h && card.y+card.h>0) visible??=ms;
        }
        if (card.alpha>0 && inset(C,card)>=0) inside??=ms;
        else assert.equal(inside,undefined,id);
        if (inside!==undefined && card.alpha>=.95 && card.w>=.9*C.card.w) usable??=ms;
        else assert.equal(usable,undefined,id);
      }
      assert.ok(usable<=lock*1000 && usable>=inside && inside>=visible && visible>=positiveAlpha);
      onset[variant]??={positiveAlpha,visible,inside,usable};
      assert.deepEqual({positiveAlpha,visible,inside,usable},onset[variant]);
    }
    assert.equal(onset.classic.inside,onset.classic.positiveAlpha);
    assert.equal(onset.quick.inside,onset.quick.positiveAlpha);
    assert.ok(onset.quick.usable<onset.classic.usable);
    t.diagnostic(JSON.stringify({w,h,onsetMs:onset}));
  }
});

// Positive depths bound every projected triangle by its vertices. Landscape
// reserves the entire body. In portrait the card may cover the lower legs.
function measure(mesh,C,verticalSign=1) {
  let edge=Infinity,depth=Infinity;
  const extent={body:-Infinity,head:-Infinity,hands:-Infinity};
  for (const {name,positions:p} of mesh) {
    let limit=-Infinity;
    for (let i=0;i<p.length;i+=3) {
      const [x,y,d]=C.project(p[i],p[i+1],p[i+2]);
      depth=Math.min(depth,d);
      edge=Math.min(edge,x,C.w-x,y,C.h-y);
      limit=Math.max(limit,C.portrait?verticalSign*y:C.side==='left'?-x:x);
    }
    extent.body=Math.max(extent.body,limit);
    if (/^(head|ear|eye|brow|lip|hair)$/.test(name)) extent.head=Math.max(extent.head,limit);
    if (/^(hand|thumb|index|middle|ring|pinky)\.[LR]$/.test(name)) extent.hands=Math.max(extent.hands,limit);
  }
  assert.ok(depth>0 && Object.values(extent).every(Number.isFinite));
  return {edge,...extent};
}

test('T059 both stage 5 reveals keep the head, fingers and full landscape figure clear of the card', t => {
  const times=[REVEAL,3.94,lock];
  for (let i=Math.ceil(REVEAL*60);i<=DURATION*60;i++) times.push(i/60);
  assert.equal(new Set(times).size,134);
  const result=sizes.map(([w,h])=>({w,h,playerEdge:Infinity,
    classic:{gap:Infinity,head:Infinity,hands:Infinity,cardEdge:Infinity},
    quick:{gap:Infinity,head:Infinity,hands:Infinity,cardEdge:Infinity}}));
  let states=0;
  for (const lite of [false,true]) {
    const model=decode(buildEntrance(lite)),cache=[];
    for (const time of times) {
      const mesh=deform(model,pose(model,0,time),cache);
      for (const row of result) for (const path of paths) for (const side of sides) {
        const C=venueCamera(row.w,row.h,time,path,side);
        const person=measure(mesh,C);
        row.playerEdge=Math.min(row.playerEdge,person.edge);
        for (const variant of variants) {
          const card=cardFrame(C,variant), data=row[variant];
          const id=[lite,row.w,path,side,variant,time].join(' ');
          const boundary=C.portrait?card.y:side==='left'?-card.x-card.w:card.x;
          const gap=boundary-(C.portrait?Math.max(person.hands,person.head):person.body);
          assert.ok(gap>45 && person.edge>20,id);
          data.gap=Math.min(data.gap,gap);
          data.head=Math.min(data.head,boundary-person.head);
          data.hands=Math.min(data.hands,boundary-person.hands);
          if (time>=lock) {
            for (const key of ['x','y','w','h']) assert.ok(Math.abs(card[key]-C.card[key])<1e-6,id);
            assert.equal(card.alpha,1,id);
            data.cardEdge=Math.min(data.cardEdge,inset(C,card));
            assert.ok(data.cardEdge>20,id);
          }
          states++;
        }
      }
    }
  }
  assert.equal(states,6432);
  t.diagnostic(JSON.stringify({states,minPx:result}));
});

// The title is on the same side as the card in landscape, but above the
// player in portrait. Reserve the complete title frame through both fades.
test('T059 the grade title clears the entire posed mesh on both sides of each camera', t => {
  const times=new Set([2.17,2.65,3.24,3.72]);
  for (let i=Math.ceil(2.17*60);i<=3.72*60;i++) times.add(i/60);
  assert.equal(times.size,96);
  const rows=sizes.map(([w,h])=>({w,h,edge:Infinity,body:Infinity,head:Infinity,hands:Infinity,visible:Infinity}));
  let states=0;
  for (const lite of [false,true]) {
    const model=decode(buildEntrance(lite)),cache=[];
    for (const time of times) {
      const mesh=deform(model,pose(model,0,time),cache);
      for (const row of rows) for (const path of paths) for (const side of sides) {
        const C=venueCamera(row.w,row.h,time,path,side);
        const title=titleFrame(C), person=measure(mesh,C,-1);
        const boundary=C.portrait?-title.y-title.h:side==='left'?-title.x-title.w:title.x;
        const id=[lite,row.w,path,side,time].join(' ');
        assert.ok(title.w>0 && title.h>0 && inset(C,title)>20,id);
        row.edge=Math.min(row.edge,inset(C,title));
        for (const part of ['body','head','hands']) {
          const gap=boundary-person[part];
          assert.ok(gap>0,id+' '+part+' gap '+gap);
          row[part]=Math.min(row[part],gap);
        }
        if (lightingAt(time).title>0) row.visible=Math.min(row.visible,boundary-person.body);
        states++;
      }
    }
  }
  assert.equal(states,2304);
  for (const row of rows) assert.ok(Number.isFinite(row.visible));
  t.diagnostic(JSON.stringify({states,minPx:rows}));
});
