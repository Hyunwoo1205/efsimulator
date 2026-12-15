import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGLB } from '../prototypes/opening-stage3/build.mjs';

// Inspect the serialized GLB bytes independently of the viewer and exporter.
const models = new Map();
const index = (i, n) => Number.isInteger(i) && i >= 0 && i < n;
function near(actual, expected, tolerance = 2e-6) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
}

function inspect(low) {
  if (models.has(low)) return models.get(low);
  const file = buildGLB(low);
  assert.ok(Buffer.isBuffer(file));
  assert.equal(file.toString('ascii', 0, 4), 'glTF');
  assert.equal(file.readUInt32LE(4), 2);
  assert.equal(file.readUInt32LE(8), file.length);
  let offset = 12;
  function chunk(type) {
    const length = file.readUInt32LE(offset);
    assert.equal(length % 4, 0);
    assert.equal(file.readUInt32LE(offset + 4), type);
    offset += length + 8;
    assert.ok(offset <= file.length);
    return file.subarray(offset - length, offset);
  }
  const doc = JSON.parse(chunk(0x4e4f534a).toString('utf8'));
  const bin = chunk(0x004e4942);
  assert.equal(offset, file.length);
  assert.equal(doc.asset.version, '2.0');
  assert.equal(doc.buffers.length, 1);
  assert.equal(doc.buffers[0].uri, undefined);
  const used = doc.buffers[0].byteLength;
  assert.ok(Number.isInteger(used) && used <= bin.length && bin.length - used < 4);
  const data = doc.accessors.map(a => {
    const view = doc.bufferViews[a.bufferView];
    assert.equal(view.buffer, 0);
    const size = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const [width, read] = {
      5121: [1, 'readUInt8'], 5123: [2, 'readUInt16LE'],
      5125: [4, 'readUInt32LE'], 5126: [4, 'readFloatLE'],
    }[a.componentType];
    const base = view.byteOffset ?? 0, start = a.byteOffset ?? 0;
    const stride = view.byteStride ?? width * size;
    assert.ok(Number.isInteger(a.count) && a.count > 0);
    assert.ok(base >= 0 && start >= 0 && base + view.byteLength <= used);
    assert.equal(base % 4, 0);
    assert.equal((base + start) % width, 0);
    assert.ok(stride >= size * width && stride % width === 0);
    assert.ok(start + (a.count - 1) * stride + size * width <= view.byteLength);
    if (a.normalized) assert.ok([5121, 5123].includes(a.componentType));
    const divisor = a.normalized ? 2 ** (width * 8) - 1 : 1;
    const rows = Array.from({ length: a.count }, (_, i) =>
      Array.from({ length: size }, (_, k) => bin[read](base + start + i * stride + k * width) / divisor));
    assert.ok(rows.every(row => row.every(Number.isFinite)));
    return rows;
  });
  function read(id, type, types = [5126]) {
    const a = doc.accessors[id];
    assert.equal(a.type, type);
    assert.ok(types.includes(a.componentType));
    return data[id];
  }
  const skinned = doc.nodes.filter(node => node.skin !== undefined);
  assert.equal(skinned.length, 1);
  const skin = doc.skins[skinned[0].skin], mesh = doc.meshes[skinned[0].mesh];
  const model = { doc, skin, mesh, read, bytes: file.length };
  models.set(low, model);
  return model;
}

test('T059 GLB joint trees are reachable, share a rig and invert every bind transform', () => {
  function skeleton({ doc, skin, read }) {
    const world = new Map(), parents = new Map();
    function visit(i, parent, origin) {
      assert.ok(index(i, doc.nodes.length) && !world.has(i), 'cycle or duplicate parent');
      const node = doc.nodes[i];
      assert.equal(node.matrix, undefined);
      assert.deepEqual(node.rotation ?? [0, 0, 0, 1], [0, 0, 0, 1]);
      assert.deepEqual(node.scale ?? [1, 1, 1], [1, 1, 1]);
      const pos = origin.map((p, k) => p + (node.translation ?? [0, 0, 0])[k]);
      assert.ok(pos.every(Number.isFinite));
      world.set(i, pos);
      parents.set(i, parent);
      for (const child of node.children ?? []) visit(child, i, pos);
    }
    for (const i of doc.scenes[doc.scene].nodes) visit(i, null, [0, 0, 0]);
    assert.equal(world.size, doc.nodes.length);
    assert.equal(new Set(skin.joints).size, skin.joints.length);
    const names = skin.joints.map(i => doc.nodes[i].name);
    assert.ok(names.every(name => typeof name === 'string' && name.length > 0));
    assert.equal(new Set(names).size, names.length);
    const roots = skin.joints.filter(i => !skin.joints.includes(parents.get(i)));
    assert.deepEqual(roots, [skin.skeleton]);
    const inverse = read(skin.inverseBindMatrices, 'MAT4');
    assert.equal(inverse.length, skin.joints.length);
    return skin.joints.map((i, k) => {
      const [x, y, z] = world.get(i);
      const expected = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1];
      inverse[k].forEach((v, axis) => near(v, expected[axis]));
      return [doc.nodes[i].name, skin.joints.indexOf(parents.get(i)), x, y, z];
    });
  }
  assert.deepEqual(skeleton(inspect(false)), skeleton(inspect(true)));
});

test('T059 both GLBs preserve scale, two boot contacts, normals, colors and skin weights', () => {
  function check({ doc, skin, mesh, read }) {
    let minY = Infinity, maxY = -Infinity, triangles = 0, blended = 0;
    const contacts = new Set();
    for (const primitive of mesh.primitives) {
      assert.equal(primitive.mode ?? 4, 4);
      const attr = primitive.attributes;
      const vertices = read(attr.POSITION, 'VEC3');
      const normals = read(attr.NORMAL, 'VEC3');
      const joints = read(attr.JOINTS_0, 'VEC4', [5121, 5123]);
      const weights = read(attr.WEIGHTS_0, 'VEC4', [5121, 5123, 5126]);
      const color = doc.accessors[attr.COLOR_0];
      assert.ok(['VEC3', 'VEC4'].includes(color.type));
      const colors = read(attr.COLOR_0, color.type, [5121, 5123, 5126]);
      for (const rows of [normals, joints, weights, colors]) assert.equal(rows.length, vertices.length);
      const indices = read(primitive.indices, 'SCALAR', [5121, 5123, 5125]);
      assert.equal(indices.length % 3, 0);
      triangles += indices.length / 3;
      for (const [i] of indices) assert.ok(index(i, vertices.length));
      const bounds = doc.accessors[attr.POSITION];
      for (let k = 0; k < 3; k++) {
        const axis = vertices.map(v => v[k]);
        near(Math.min(...axis), bounds.min[k]);
        near(Math.max(...axis), bounds.max[k]);
      }
      vertices.forEach(([x, y], i) => {
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
        if (Math.abs(y) < 1e-6 && Math.abs(x) > .1) contacts.add(Math.sign(x));
        near(Math.hypot(...normals[i]), 1, 1e-4);
        assert.ok(colors[i].every(c => c >= 0 && c <= 1));
        assert.ok(joints[i].every(j => index(j, skin.joints.length)));
        assert.ok(weights[i].every(w => w >= 0 && w <= 1));
        near(weights[i].reduce((a, b) => a + b), 1);
        if (weights[i].filter(w => w > 0).length > 1) blended++;
      });
    }
    near(minY, 0);
    near(maxY, 1.839, .004);
    assert.deepEqual(contacts, new Set([-1, 1]));
    assert.ok(blended > 0);
    return triangles;
  }
  const full = inspect(false), light = inspect(true);
  assert.ok(check(full) > check(light));
  assert.ok(full.bytes > light.bytes);
});

test('T059 GLB diagnostic clips target joints with increasing times and unit quaternions', () => {
  for (const low of [false, true]) {
    const { doc, skin, read } = inspect(low);
    assert.ok(doc.animations.length > 0);
    for (const clip of doc.animations) {
      const targets = new Set();
      let moves = false;
      for (const { sampler, target } of clip.channels) {
        assert.ok(skin.joints.includes(target.node) && !targets.has(target.node));
        targets.add(target.node);
        assert.equal(target.path, 'rotation');
        const { input, output, interpolation = 'LINEAR' } = clip.samplers[sampler];
        assert.equal(interpolation, 'LINEAR');
        const times = read(input, 'SCALAR').flat();
        const quaternions = read(output, 'VEC4');
        assert.equal(quaternions.length, times.length);
        assert.ok(times[0] >= 0 && times.every((t, i) => i === 0 || t > times[i - 1]));
        near(times[0], doc.accessors[input].min[0]);
        near(times.at(-1), doc.accessors[input].max[0]);
        for (const q of quaternions) {
          near(Math.hypot(...q), 1, 1e-5);
          const dot = q.reduce((s, v, i) => s + v * quaternions[0][i], 0);
          moves ||= Math.abs(dot) < 1 - 1e-6;
        }
      }
      assert.ok(moves, 'expected at least one animated joint in ' + clip.name);
    }
  }
});
