import { Buffer } from 'node:buffer';

// The stage uses absolute rest positions in metres, +Y up and +Z forward.
// Each joint starts with identity rotation and scale. Export local translations
// for the node hierarchy and inverse world translations for the skin.
const FLOAT = 5126, U8 = 5121, U16 = 5123, U32 = 5125;
const VERTEX = 34962, INDEX = 34963;
const width = { SCALAR:1, VEC3:3, VEC4:4, MAT4:16 };
const align4 = n => Math.ceil(n / 4) * 4;

function check(valid, message) {
  if (!valid) throw new Error('GLB: ' + message);
}

function header(...values) {
  const bytes = Buffer.alloc(values.length * 4);
  values.forEach((v, i) => bytes.writeUInt32LE(v, i * 4));
  return bytes;
}

/** Pack the original Studio XI footballer into a self-contained glTF 2.0 GLB. */
export function encodeGLB({ bones, parts, clips = [], low = false }) {
  check(bones.length >= 1 && bones.length <= 256, 'invalid joint count');
  check(parts.length > 0, 'no geometry');
  const nodes = [], inverse = [], accessors = [], bufferViews = [], chunks = [];
  let cursor = 0;

  // One tightly packed stream per view. Padding is outside each view.
  function put(data, type, componentType = FLOAT, target, bounds = false) {
    const n = width[type], count = data.length / n;
    check(Number.isInteger(count) && count > 0, 'invalid ' + type + ' stream');
    const bytes = componentType === U8 ? 1 : componentType === U16 ? 2 : 4;
    const byteLength = data.length * bytes;
    const chunk = Buffer.alloc(align4(byteLength));
    const accessor = { bufferView:bufferViews.length, byteOffset:0, componentType, count, type };
    if (bounds) {
      accessor.min = Array(n).fill(Infinity);
      accessor.max = Array(n).fill(-Infinity);
    }
    for (let i = 0; i < data.length; i++) {
      const value = componentType === FLOAT ? Math.fround(data[i]) : data[i];
      check(Number.isFinite(value), 'nonfinite component');
      if (componentType === FLOAT) chunk.writeFloatLE(value, i * 4);
      else chunk.writeUIntLE(value, i * bytes, bytes);
      if (bounds) {
        const k = i % n;
        accessor.min[k] = Math.min(accessor.min[k], value);
        accessor.max[k] = Math.max(accessor.max[k], value);
      }
    }
    bufferViews.push({ buffer:0, byteOffset:cursor, byteLength, target });
    chunks.push(chunk);
    cursor += chunk.length;
    return accessors.push(accessor) - 1;
  }

  bones.forEach(({ name, parent, position }, i) => {
    check(i === 0 ? parent === -1 : Number.isInteger(parent) && parent >= 0 && parent < i,
      'expected one root and parent-first ordering');
    check(position.length === 3 && position.every(Number.isFinite), 'invalid rest position');
    const translation = Array.from(position, (x, j) => i ? x - bones[parent].position[j] : x);
    nodes.push({ name, translation });
    if (i) (nodes[parent].children ??= []).push(i);
    const [x, y, z] = position;
    inverse.push(1,0,0,0, 0,1,0,0, 0,0,1,0, -x,-y,-z,1);
  });
  const skin = {
    name:'Studio XI', skeleton:0, joints:bones.map((_, i) => i),
    inverseBindMatrices:put(inverse, 'MAT4')
  };
  const name = low ? 'Studio XI LOD1' : 'Studio XI LOD0';
  nodes.push({ name, mesh:0, skin:0 });

  const primitives = parts.map(({ name:part, positions, normals, colors, joints, weights, indices }) => {
    const n = positions.length / 3;
    check(Number.isInteger(n) && normals.length === 3*n && colors.length === 3*n &&
      joints.length === 4*n && weights.length === 4*n, 'mismatched attributes in ' + part);
    check(indices.length % 3 === 0 && indices.every(i => Number.isInteger(i) && i >= 0 && i < n),
      'invalid triangle indices in ' + part);
    check(colors.every(v => v >= 0 && v <= 1), 'invalid linear colour in ' + part);
    check(joints.every(i => Number.isInteger(i) && i >= 0 && i < bones.length),
      'invalid joint index in ' + part);
    check(weights.every(w => w >= 0 && w <= 1), 'invalid skin weight in ' + part);
    for (let i = 0; i < n * 4; i += 4) {
      const sum = weights[i] + weights[i+1] + weights[i+2] + weights[i+3];
      check(Math.abs(sum - 1) < 1e-6, 'skin weights must sum to one');
    }
    return {
      attributes:{
        POSITION:put(positions, 'VEC3', FLOAT, VERTEX, true),
        NORMAL:put(normals, 'VEC3', FLOAT, VERTEX),
        COLOR_0:put(colors, 'VEC3', FLOAT, VERTEX),
        JOINTS_0:put(joints, 'VEC4', U8, VERTEX),
        WEIGHTS_0:put(weights, 'VEC4', FLOAT, VERTEX)
      },
      // glTF reserves the largest representable index for primitive restart.
      indices:put(indices, 'SCALAR', n <= 65535 ? U16 : U32, INDEX),
      material:0, mode:4, extras:{ part }
    };
  });

  const animations = clips.map(({ name, times, tracks }) => {
    check(tracks.length > 0 && times.every((t, i) =>
      t >= 0 && (!i || Math.fround(t) > Math.fround(times[i-1]))), 'invalid animation times');
    const input = put(times, 'SCALAR', FLOAT, undefined, true);
    const channels = [], samplers = [], seen = new Set();
    for (const { bone, rotation, translation } of tracks) {
      // The entrance carries world travel on a single root channel. Older
      // rotation-only clips keep the exact same serialized bytes.
      if (translation !== undefined) {
        check(bone===0 && !rotation && !seen.has('root-position'), 'expected one root translation');
        check(translation.length===times.length*3, 'translation key count mismatch');
        seen.add('root-position');
        channels.push({ sampler:samplers.length, target:{ node:0, path:'translation' } });
        samplers.push({ input, output:put(translation, 'VEC3'), interpolation:'LINEAR' });
        continue;
      }
      check(Number.isInteger(bone) && bone >= 0 && bone < bones.length && !seen.has(bone),
        'invalid or repeated rotation channel');
      seen.add(bone);
      check(rotation.length === times.length * 4, 'rotation key count mismatch');
      for (let i = 0; i < rotation.length; i += 4) {
        const norm = Math.hypot(rotation[i], rotation[i+1], rotation[i+2], rotation[i+3]);
        check(Math.abs(norm - 1) < 1e-5, 'invalid unit quaternion');
      }
      channels.push({ sampler:samplers.length, target:{ node:bone, path:'rotation' } });
      samplers.push({ input, output:put(rotation, 'VEC4'), interpolation:'LINEAR' });
    }
    return { name, channels, samplers };
  });

  const json = Buffer.from(JSON.stringify({
    asset:{ version:'2.0', generator:'eFsimulator Studio XI', copyright:'eFsimulator Studio XI' },
    scene:0, scenes:[{ name, nodes:[0, bones.length] }], nodes,
    skins:[skin], meshes:[{ name, primitives }],
    materials:[{
      name:'Studio XI colours', doubleSided:true,
      pbrMetallicRoughness:{ metallicFactor:0, roughnessFactor:0.77 }
    }],
    animations:animations.length ? animations : undefined,
    buffers:[{ byteLength:cursor }], bufferViews, accessors
  }), 'utf8');
  const length = align4(json.length);
  return Buffer.concat([
    header(0x46546c67, 2, 28 + length + cursor),
    header(length, 0x4e4f534a), json, Buffer.alloc(length - json.length, 0x20),
    header(cursor, 0x004e4942), ...chunks
  ]);
}
