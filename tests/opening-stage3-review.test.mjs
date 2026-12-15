import { test } from 'node:test';
import assert from 'node:assert/strict';
import { review } from '../prototypes/opening-stage3/review.mjs';

const report = review();
const near = (value,expected)=>assert.ok(Math.abs(value-expected)<1e-4, value+' vs '+expected);
const minimum = (rows,key)=>Math.min(...rows.map(r=>r[key]));

test('T059 C120 excludes the B cut and samples the right wrist through the card reveal', () => {
  const [a,b] = report.cameras;
  assert.equal(report.hz,60);
  assert.deepEqual([a.intervals,b.intervals],[360,359]);
  near(a.peakMps,5.97379);
  near(b.peakMps,3.07734);
  assert.equal(report.models.length,2);
  const [full,lite] = report.models;
  assert.notEqual(full.sha256,lite.sha256);
  assert.deepEqual(full.wrist,lite.wrist);
  const {peak,marks} = full.wrist;
  assert.equal(peak.t,194/60);
  near(peak.heightM,1.44820);
  assert.deepEqual(marks.map(m=>m.t),[0,3.82,3.94,4.175,4.53,4.94,6]);
  near(marks[3].reveal,.5);
  assert.equal(marks[4].reveal,1);
  near(marks[4].heightM-marks[0].heightM,.03226);
});

test('T059 fixed-pose controls isolate finger overlap to a wide gesture and right card at 4:3', () => {
  const controls = report.holds.filter(r=>r.shift===0);
  assert.equal(controls.length,48);
  assert.equal(report.visibleSamples,131);
  assert.equal(report.reservedSamples,132);
  for (const [w,salute,flex] of [[1280,188.74062,119.27108],[960,63.62062,-5.84892],[540,110.04431,196.72365]]) {
    near(minimum(controls.filter(r=>r.w===w && r.poseS===2.85),'gapPx'),salute);
    near(minimum(controls.filter(r=>r.w===w && r.poseS===1.66),'gapPx'),flex);
  }
  const overlaps = controls.filter(r=>r.hits>0);
  assert.equal(overlaps.length,4);
  for (const r of overlaps) {
    assert.deepEqual([r.w,r.h,r.side,r.poseS,r.lastS],[960,720,'right',1.66,6]);
    assert.deepEqual([r.hits,r.firstS,r.part],r.path==='A'?[78,283/60,'index.L']:[87,274/60,'middle.L']);
  }
});

test('T059 opposite 3% shifts at 4:3 protect both poses and leave room at the outer edges', () => {
  const shifted = report.holds.filter(r=>r.shift===.03);
  assert.equal(shifted.length,16);
  assert.ok(shifted.every(r=>r.w===960 && r.h===720 && r.hits===0 && r.firstS===null && r.lastS===null));
  near(minimum(shifted,'gapPx'),51.75108);
  near(minimum(shifted,'reservedPx'),45.54494);
  near(minimum(shifted,'playerEdgeXPx'),72.56049);
  near(minimum(shifted,'cardEdgeXPx'),73.27059);
});
