import test from 'node:test';
import assert from 'node:assert/strict';
import { CUT, DURATION, REVEAL, framing } from '../prototypes/opening-stage2/camera.mjs';
import { decode, pose, deform } from '../prototypes/opening-stage3/player.mjs';
import { buildEntrance } from '../prototypes/opening-stage4/build.mjs';
import { framing4 } from '../prototypes/opening-stage4/scene.mjs';

const sizes = [[1280,720],[960,720],[540,960]];
const paths = ['A','B'], sides = ['left','right'];
const hz = 60, complete = 4.53;
const times = Array.from({length:DURATION*hz+1}, (_,i)=>i/hz);
const models = [false,true].map(low=>decode(buildEntrance(low)));

test('T059 entrance preserves the single B cut, shared reveal clock and opposing 4:3 offsets', () => {
  const timeline = [...times,REVEAL,complete].sort((a,b)=>a-b);
  for (const [w,h] of sizes) for (const path of paths) for (const side of sides) {
    const shift = w*3===h*4 ? w*.03*(side==='left'?1:-1) : 0;
    let last, locked;
    for (const t of timeline) {
      const id = [w,path,side,t].join(' ');
      const base = framing(w,h,t,path,side);
      const c = framing4(w,h,t,path,side);
      const {x,y,w:cw,h:ch} = c.card;
      assert.equal(c.reveal,base.reveal,id);
      assert.equal(c.reveal===1,t>=complete,id);
      assert.ok(Math.abs(x-base.card.x+shift)<1e-6 && y===base.card.y,id);
      assert.ok(cw===base.card.w && ch===base.card.h && Math.min(x,y,w-x-cw,h-y-ch)>20,id);
      if (t>=complete) {
        locked ??= {...c.card};
        assert.deepEqual(c.card,locked,id);
      }
      // Lift the landscape composition with the slide. The horizon and stage
      // must follow the same offset so the studs stay attached to the pitch.
      const lift = w>=h ? h*.008*base.slide : 0;
      assert.ok(Math.abs(c.cy-base.cy+lift)<1e-6 && Math.abs(c.horizon-base.horizon+lift)<1e-6,id);
      // An off-axis reference also detects accidental changes in camera rotation.
      const [u,v] = c.project(.25,1,.15), [u0,v0] = base.project(.25,1,.15);
      assert.ok(Math.abs(u-u0-shift*base.slide)<1e-6 && Math.abs(v-v0+lift)<1e-6,id);
      if (last) {
        const move = Math.hypot(...c.eye.map((a,j)=>a-last.eye[j]));
        const cut = path==='B' && t===CUT;
        assert.ok(cut ? move>5 : move<.11,id);
        assert.equal(c.shot.fov!==last.shot.fov,cut,id);
      }
      last=c;
    }
  }
});

// Reserve the final card size even during its scale-in. This also bounds every
// triangle between the tested vertices since all their camera depths are positive.
function measure(parts, {w,h,project,portrait,card,side}) {
  let gap=Infinity, edge=Infinity, depth=Infinity;
  for (const {positions:p} of parts) {
    for (let i=0;i<p.length;i+=3) {
      const [x,y,z] = project(p[i],p[i+1],p[i+2]);
      const distance = portrait ? card.y-y : side==='left' ? x-card.x-card.w : card.x-x;
      gap = Math.min(gap,distance);
      edge = Math.min(edge,x,w-x,y,h-y);
      depth = Math.min(depth,z);
    }
  }
  return {gap,edge,depth};
}

for (const [i,model] of models.entries()) test('T059 moving '+(i?'lite':'full')+' entrance clears the card and viewport', t => {
  const cache = [];
  const results = sizes.map(([w,h])=>({w,h,gap:Infinity,edge:Infinity}));
  for (const part of ['head','hand.L','hand.R','index.L','index.R']) {
    assert.ok(model.parts.some(p=>p.name===part),part);
  }
  // Include the exact onset in addition to the 131 visible 60 Hz samples.
  const reveal = [REVEAL,...times.filter(s=>s>REVEAL)];
  assert.equal(reveal.length,132);
  for (const s of reveal) {
    const frame = pose(model,0,s), mesh = deform(model,frame,cache);
    // In portrait the lower legs are intentionally behind the card.
    const protectedParts = mesh.filter(p=>/^(head|hair|eye|ear|brow|lip|hand|thumb|index|middle|ring|pinky)/.test(p.name));
    for (const result of results) for (const path of paths) for (const side of sides) {
      const {w,h} = result;
      const camera = framing4(w,h,s,path,side);
      const {gap,edge,depth} = measure(w<h?protectedParts:mesh,camera);
      const id = [w,path,side,s].join(' ');
      assert.ok(depth>0 && Number.isFinite(depth),id);
      assert.ok(gap>45,id+' card gap '+gap);
      assert.ok(edge>20,id+' edge '+edge);
      result.gap=Math.min(result.gap,gap);
      result.edge=Math.min(result.edge,edge);
    }
  }
  t.diagnostic(JSON.stringify(results));
});
