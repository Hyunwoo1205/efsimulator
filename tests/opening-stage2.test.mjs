import test from 'node:test';
import assert from 'node:assert/strict';
import { CUT, DURATION, REVEAL, framing, shotAt } from '../prototypes/opening-stage2/camera.mjs';
import { buildFigure } from '../prototypes/opening-stage2/figure.mjs';

const hz = 60;
const sizes = [[1280, 720], [960, 720], [540, 960]];
const cameras = ['A', 'B'];
const sides = ['left', 'right'];

test('T059 camera A keeps one lens, B cuts once and both otherwise move continuously at 60 Hz', () => {
  assert.equal(DURATION, 6);
  assert.equal(CUT, 2.1);
  for (const camera of cameras) {
    let prev = shotAt(0, camera);
    assert.deepEqual(shotAt(-1, camera), prev);
    for (let i = 1; i <= DURATION * hz; i++) {
      const t = i / hz;
      const shot = shotAt(t, camera);
      if (camera === 'B' && t === CUT) {
        assert.ok(shot.distance > prev.distance * 3);
        assert.notEqual(shot.fov, prev.fov);
      } else {
        // Per-tick limits in metres and radians for the two authored paths.
        assert.equal(shot.fov, prev.fov);
        assert.ok(Math.abs(shot.distance - prev.distance) < .1);
        for (const key of ['height', 'aim', 'angle']) {
          assert.ok(Math.abs(shot[key] - prev[key]) < .02, camera + ' ' + key + ' @ ' + t);
        }
      }
      prev = shot;
    }
    assert.deepEqual(shotAt(DURATION + 1, camera), prev);
  }
});

function rect({ x, y, w, h }) {
  return { left: x, right: x + w, top: y, bottom: y + h };
}

function inset(box, w, h) {
  return Math.min(box.left, w - box.right, box.top, h - box.bottom);
}

test('T059 projection tracks aim, keeps +Y up and reserves a visible skip region for every frame', () => {
  for (const [w, h] of sizes) for (const camera of cameras) for (const side of sides) {
    let last = 0;
    for (let i = 0; i <= DURATION * hz; i++) {
      const frame = framing(w, h, i / hz, camera, side);
      const { shot, project, reveal, skip, card } = frame;
      const [x, y, depth] = project(0, shot.aim, 0);
      assert.ok(depth > 0 && Math.abs(x - frame.cx) < 1e-8 && Math.abs(y - frame.cy) < 1e-8);
      assert.ok(project(0, shot.aim + .1, 0)[1] < y);
      assert.ok(skip.w > 0 && skip.h > 0 && inset(rect(skip), w, h) > 0);
      assert.ok(reveal >= last && reveal <= 1);
      assert.equal(reveal > 0, i / hz > REVEAL);
      if (reveal > 0) {
        assert.ok(card.w > 0 && Math.abs(card.w / card.h - 240 / 340) < 1e-8);
        if (w < h) assert.equal(card.x + card.w / 2, w / 2);
        else assert.ok(side === 'left' ? card.x + card.w < x : card.x > x);
      }
      last = reveal;
    }
    assert.equal(last, 1);
  }
});

test('T059 both boots stay planted on y=0 through the entire six-second stand-in pose', () => {
  let initial;
  for (let i = 0; i <= DURATION * hz; i++) {
    const contact = new Set();
    let minY = Infinity, left = false, right = false;
    function sample([x, y, z]) {
      minY = Math.min(minY, y);
      if (y !== 0) return;
      contact.add(x + ',' + z);
      left ||= x < 0;
      right ||= x > 0;
    }
    buildFigure({ tri(a, b, c) { sample(a); sample(b); sample(c); } }, i / hz);
    assert.equal(minY, 0);
    assert.ok(left && right);
    initial ??= contact;
    assert.deepEqual(contact, initial);
  }
});

// Positive values mean separation along at least one screen axis.
function gap(a, b) {
  return Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);
}

function projectedBounds(vertices, project) {
  const empty = () => ({ left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });
  const body = empty(), head = empty(), hands = empty();
  function add(box, x, y) {
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y);
  }
  for (const [x, y, z] of vertices) {
    const [u, v, depth] = project(x, y, z);
    if (!(depth > 0)) assert.fail('Vertex behind camera');
    add(body, u, v);
    // The temporary geometry has no joints. Select the chin through the hair,
    // and include both wrists and fingertips outside the shorts, in metres.
    if (y >= 1.58) add(head, u, v);
    if (y >= .775 && y <= .98 && Math.abs(x) >= .3) add(hands, u, v);
  }
  for (const box of [body, head, hands]) {
    assert.ok(box.right > box.left && box.bottom > box.top);
  }
  return { body, head, hands };
}

test('T059 reveal keeps the head, hands, card and skip clear across 12 framing combinations', () => {
  for (let i = Math.floor(REVEAL * hz) + 1; i <= DURATION * hz; i++) {
    const t = i / hz;
    const vertices = [];
    buildFigure({ tri(a, b, c) { vertices.push(a, b, c); } }, t);
    for (const [w, h] of sizes) for (const camera of cameras) for (const side of sides) {
      const frame = framing(w, h, t, camera, side);
      const id = [camera, side, w, h, t].join(' ');
      const { body, head, hands } = projectedBounds(vertices, frame.project);
      // Reserve the whole card rectangle, even while the artwork scales in.
      const card = rect(frame.card), skip = rect(frame.skip);
      assert.ok(inset(body, w, h) > 20 && inset(card, w, h) > 20, id);
      assert.ok(gap(card, head) > 100 && gap(card, hands) > 50, id);
      assert.ok(gap(skip, body) > 35 && gap(skip, card) > 0, id);
      if (frame.reveal === 1) assert.ok(gap(skip, card) > 10, id);
      // Portrait deliberately places the card in front of the lower legs.
      if (w >= h) assert.ok(gap(card, body) > 50, id);
    }
  }
});
