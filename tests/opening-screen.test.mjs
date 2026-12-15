import {test} from 'node:test';
import assert from 'node:assert/strict';
import data from '../data/research/opening-screen-T059.json' with {type:'json'};

const values = data.rows.map(row => Object.fromEntries(data.fields.map((f,i)=>[f,row[i]])));
const inRun = pass => values.filter(r=>r.pass===pass);

test('T059 E pause times are ordered per pass and are not frame IDs', () => {
  assert.equal(data.rows.length,603);
  assert.equal(new Set(values.map(r=>r.t)).size,602);
  assert.equal(new Set(values.map(r=>r.imageGroup)).size,475);
  for (const [i,r] of values.entries()) {
    assert.equal(data.rows[i].length,data.fields.length);
    assert.ok(r.t>=0 && r.t<data.publicPreviewSec && r.pass in data.runs);
    for (const [k,v] of Object.entries(r)) {
      if (k.endsWith('Pct')) assert.ok(v===null || (Number.isFinite(v) && v>=0 && v<=100));
    }
    const prev=values[i-1];
    if (prev?.pass===r.pass) assert.ok(r.t>prev.t);
    if (!prev || prev.pass!==r.pass || r.pass==='Z' || r.t-prev.t>=.3) assert.equal(r.mae,null);
  }
  const intervals=['P','Q'].flatMap(pass=>{
    const rows=inRun(pass).filter(r=>r.t>=8.5 && r.t<=19.15);
    return rows.slice(1).map((r,i)=>r.t-rows[i].t);
  }).sort((a,b)=>a-b);
  assert.equal(intervals.length,317);
  assert.equal(Math.round(intervals[158]*1e5),3310);
  assert.equal(intervals.filter(dt=>dt<=.034).length,170);
});

test('T059 E camera cues, card position and repeated passes can be cross-checked', () => {
  const p=inRun('P'), q=inRun('Q');
  assert.equal(p.filter(r=>r.diameter!==null).length,21);
  const gate=p.filter(r=>r.tilt!==null);
  assert.equal(gate.length,54);
  for (const r of gate) {
    const degrees=Math.atan2(r.gateRY-r.gateLY,r.gateRX-r.gateLX)*180/Math.PI;
    assert.ok(Math.abs(r.tilt-degrees)<.001);
  }
  const card=q.filter(r=>r.right!==null);
  assert.equal(card.length,75);
  assert.deepEqual([card[0].t,card[0].left,card[0].right],[17.727967,null,199]);
  assert.equal(Math.min(...card.slice(1).map(r=>r.shirtL-r.right)),42);
  assert.equal(card.at(-1).t,21.976675);
  assert.ok(card.filter(r=>r.t>=20.2894).every(r=>r.left===210 && [403,404].includes(r.right)));
  for (const left of [158,179,193]) {
    const a=card.find(r=>r.left===left), b=inRun('R').find(r=>r.left===left);
    assert.equal(a.right,b.right);
    assert.ok(a.t-b.t>.029 && a.t-b.t<.050);
  }
});

test('T059 E manual landmark rates only join samples in the same pass', () => {
  const {observations,relative_motion}=data.landmarks;
  assert.equal(observations.length,17);
  for (const r of observations) assert.ok(inRun(r.pass).some(s=>s.t===r.t));
  for (const m of relative_motion) {
    const [a,b]=[m.start,m.end].map(t=>observations.find(r=>r.t===t));
    assert.equal(a.pass,b.pass);
    function offset({xy}) {
      const base=m.reference==='hands'
        ? xy.handL.map((v,i)=>(v+xy.handR[i])/2) : xy[m.reference];
      return xy[m.point].map((v,i)=>v-base[i]);
    }
    assert.deepEqual(offset(a),m.from_px);
    assert.deepEqual(offset(b),m.to_px);
    const speed=(m.to_px[1]-m.from_px[1])/(b.t-a.t);
    assert.ok(Math.abs(speed-m.mean_dy_px_s)<.051);
  }
});
