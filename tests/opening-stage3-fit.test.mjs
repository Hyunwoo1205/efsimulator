import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGLB } from '../prototypes/opening-stage3/build.mjs';
import { decode, pose, deform } from '../prototypes/opening-stage3/player.mjs';

function triangles({positions, indices}) {
  const list = [];
  for (let i = 0; i < indices.length; i += 3) {
    const points = [0, 1, 2].map(j => {
      const k = 3 * indices[i + j];
      return [positions[k], positions[k + 1], positions[k + 2]];
    });
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    list.push({points, left: Math.min(...xs), right: Math.max(...xs),
      bottom: Math.min(...ys), top: Math.max(...ys)});
  }
  return list;
}

// Clip in world XY, carrying the original print Z to every new edge vertex.
// Over the overlap of two projected triangles, the depth gap is affine:
// its minimum occurs at one of these vertices, not necessarily a mesh vertex.
function area(a, b, p) {
  return (b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0]);
}
function clip(poly, a, b, direction) {
  const result = [];
  let prev = poly.at(-1);
  for (const p of poly) {
    const d = direction * area(a, b, prev), e = direction * area(a, b, p);
    if ((d < 0) !== (e < 0)) {
      const t = d / (d - e);
      result.push(prev.map((v, i) => v + t * (p[i] - v)));
    }
    if (e >= 0) result.push(p);
    prev = p;
  }
  return result;
}

function clearance(print, shirt) {
  let min = Infinity;
  for (const ink of print) {
    const side = Math.sign(ink.points[0][2]);
    let projected = false;
    for (const fabric of shirt) {
      if (ink.left > fabric.right || ink.right < fabric.left ||
          ink.top < fabric.bottom || ink.bottom > fabric.top) continue;
      const [a, b, c] = fabric.points;
      const det = area(a, b, c);
      if (Math.abs(det) < 1e-12) continue;
      const dir = Math.sign(det);
      let overlap = clip(ink.points, a, b, dir);
      overlap = clip(overlap, b, c, dir);
      overlap = clip(overlap, c, a, dir);
      for (const p of overlap) {
        const z = (a[2]*area(b,c,p) + b[2]*area(c,a,p) + c[2]*area(a,b,p)) / det;
        if (side * z <= 0) continue;
        projected = true;
        min = Math.min(min, side * (p[2] - z));
      }
    }
    assert.ok(projected, 'print triangle has no corresponding jersey surface');
  }
  return min;
}

for (const lite of [false, true]) test('T059 jersey graphics clear the ' +
  (lite ? 'Lite' : 'full') + ' shirt through both clips', () => {
  const model = decode(buildGLB(lite)), cache = [];
  for (const [clip, times] of [[0, [0, 1.07, 1.85, 2.85, 4.97]], [1, [1.43, 1.66, 2.05, 3.33]]]) {
    for (const t of times) {
      const mesh = deform(model, pose(model, clip, t), cache);
      const part = name => triangles(mesh.find(p => p.name === name));
      const gap = clearance(part('print'), part('kit'));
      assert.ok(gap > 0, 'clip ' + clip + ' at ' + t + 's, print gap ' + gap + 'm');
    }
  }
});

// A strict edge crossing excludes shared edges and tangencies. Restrict this
// regression to the right arm during the largest flexion.
function volume(a, b, c, d) {
  const [x, y, z] = b.map((v, i) => v - a[i]);
  const [u, v, w] = c.map((n, i) => n - a[i]);
  return (y*w-z*v)*(d[0]-a[0]) + (z*u-x*w)*(d[1]-a[1]) + (x*v-y*u)*(d[2]-a[2]);
}
function crosses(p, q, [a, b, c]) {
  const start = volume(a,b,c,p), end = volume(a,b,c,q);
  if (start * end >= 0 || Math.min(Math.abs(start), Math.abs(end)) < 1e-12) return false;
  const x = volume(p,q,a,b), y = volume(p,q,b,c), z = volume(p,q,c,a);
  return Math.min(x,y,z) > 1e-12 || Math.max(x,y,z) < -1e-12;
}

test('T059 the raised right elbow does not fold through itself', () => {
  for (const lite of [false, true]) {
    const model = decode(buildGLB(lite));
    const arm = deform(model, pose(model, 0, 2.85)).find(p => p.name === 'arm.R');
    const facets = triangles(arm);
    for (const face of facets) for (const other of facets) {
      if (face === other || face.left > other.right || face.right < other.left ||
          face.bottom > other.top || face.top < other.bottom) continue;
      const [a,b,c] = face.points;
      assert.ok(!crosses(a,b,other.points) && !crosses(b,c,other.points) &&
                !crosses(c,a,other.points), 'elbow crossing, Lite=' + lite);
    }
  }
});

test('T059 shorts remain one closed surface at rest, during knee flexion and on return', () => {
  for (const low of [false, true]) {
    const model = decode(buildGLB(low));
    for (const [clip, time] of [[-1, 0], [0, 2.85], [1, 1.66], [1, 3.33]]) {
      const { positions, indices } = deform(model, pose(model, clip, time)).find(p => p.name === 'shorts');
      // Colours split the same geometric point into multiple GLB vertices.
      const vertices = new Map(), edges = new Map();
      function vertex(i) {
        const key = positions.subarray(i*3, i*3+3).join(',');
        if (!vertices.has(key)) vertices.set(key, vertices.size);
        return vertices.get(key);
      }
      for (let i = 0; i < indices.length; i += 3) {
        for (let j = 0; j < 3; j++) {
          const a = vertex(indices[i+j]), b = vertex(indices[i+(j+1)%3]);
          assert.notEqual(a, b);
          const key = Math.min(a,b)+','+Math.max(a,b);
          const mask = edges.get(key) ?? 0, direction = a < b ? 1 : 2;
          assert.equal(mask & direction, 0, 'duplicate directed edge');
          edges.set(key, mask | direction);
        }
      }
      assert.ok([...edges.values()].every(mask => mask === 3), 'open seam');
      assert.equal(vertices.size - edges.size + indices.length/3, 2);
    }
  }
});

test('T059 wrist wrap keeps skin behind its outer band in the knee check', () => {
  const model = decode(buildGLB(true));
  const mesh = deform(model, pose(model, 1, 1.66));
  const part = name => triangles(mesh.find(p => p.name === name));
  // Loft appends the two caps last. Their centres sit inside the wrist.
  const band = part('tape.R').slice(0, -2 * 9);
  for (const skin of [...part('arm.R'), ...part('hand.R')]) {
    for (const wrap of band) {
      for (const [a, b] of [[skin, wrap], [wrap, skin]]) {
        const [u,v,w] = a.points;
        assert.ok(!crosses(u,v,b.points) && !crosses(v,w,b.points) && !crosses(w,u,b.points));
      }
    }
  }
});
