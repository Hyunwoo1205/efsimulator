// T059 · Original faceted stand-in for the camera study. Dimensions in mm,
// facing +Z. Foot contact is fixed. The demonstration has no skeletal rig.
const jersey = '#163149', panel = '#21435d', ink = '#0d2036', seam = '#264b60';
const mint = '#89f2d7', teal = '#3ba7a8', ice = '#e7fff8';
const linen = '#c6d3d9', stone = '#a6bdc8', white = '#f1f8f5';
const skin = '#bb8062', shadow = '#9c614c', hair = '#251d20';
const round = Math.PI * 2;
const clamp = x => Math.min(1, Math.max(0, x));
const mix = (a, b, f) => a + (b - a) * f;
const identity = p => p;

// A closed stack of sections. The colour on a row describes the band above it.
function sections(emit, sides, rows, shape = identity) {
  let bottom, prev;
  for (let j = 0; j < rows.length; j++) {
    const [y, cx, cz, rx, rz] = rows[j];
    const ring = [];
    for (let i = 0; i < sides; i++) {
      const a = i * round / sides;
      ring.push(shape([cx + rx * Math.sin(a), y, cz + rz * Math.cos(a)], a, j));
    }
    if (prev) {
      const band = rows[j - 1][5];
      for (let i = 0; i < sides; i++) {
        const k = (i + 1) % sides;
        const c = typeof band === 'function' ? band(i) : band;
        emit(prev[i], prev[k], ring[k], c);
        emit(prev[i], ring[k], ring[i], c);
      }
    } else bottom = ring;
    prev = ring;
  }
  for (let i = 1; i < sides - 1; i++) {
    emit(bottom[0], bottom[i + 1], bottom[i], rows[0][5]);
    emit(prev[0], prev[i], prev[i + 1], rows.at(-1)[5]);
  }
}

function quad(emit, a, b, c, d, colour) {
  emit(a, b, c, colour);
  emit(a, c, d, colour);
}

function boot(emit, side) {
  // The toes point out independently. Each boot has a shallow toe box,
  // sloped instep, dark heel counter, laces, sole plate and six studs.
  const turn = side * .19;
  const origin = side > 0 ? -56 : 52;
  const point = ([x, y, z]) => [
    side * 192 + x * Math.cos(turn) + z * Math.sin(turn), y,
    origin + z * Math.cos(turn) - x * Math.sin(turn),
  ];
  sections(emit, 14, [
    [8, 0, 55, 47, 128, ink],
    [15, 0, 55, 51, 131, mint],
    [21, 0, 55, 52, 131, linen],
    [35, 0, 55, 52, 132, white],
    [51, 0, 49, 49, 121, white],
    [61, 0, 27, 48, 97, white],
    [84, 0, 0, 45, 65, linen],
    [95, 0, -6, 43, 55, ink],
    [101, 0, -7, 42, 51, ink],
  ], ([x, y, z]) => point([x * (.84 + .21 * clamp((z + 50) / 130)), y, z]));
  for (const z of [-40, 72, 141]) {
    for (const x of [-24, 24]) {
      sections(emit, 5, [[0, x, z, 6, 7, ink], [10, x, z, 8, 9, ink]], point);
    }
  }
  for (let i = 0; i < 5; i++) {
    const z = 49 + i * 11, y = [95,89,84,80,76][i];
    for (const s of [-1,1]) {
      quad(emit, point([0,y+1,z-2]), point([16*s,y-4,z-2]),
        point([16*s,y-6,z+2]), point([0,y-1,z+2]), panel);
    }
  }
  const mark = (x,y,z) => point([x * side,y,z]);
  quad(emit, mark(47,38,10), mark(51,50,56), mark(53,45,87), mark(53,29,53), teal);
}

function leg(emit, s) {
  const ankle = s > 0 ? -56 : 52;
  const knee = s > 0 ? 3 : 84;
  sections(emit, 10, [
    [79, 194, ankle, 34, 37, ink],
    [108, 193, ankle, 37, 42, jersey],
    [136, 192, ankle - 2, 35, 42, panel],
    [153, 191, ankle - 3, 35, 43, jersey],
    [240, 186, ankle - 2, 42, 54, jersey],
    [320, 178, ankle, 57, 68, jersey],
    [363, 173, ankle + 4, 60, 69, jersey],
    [405, 169, ankle + 17, 56, 63, ink],
    [417, 168, ankle + 21, 57, 63, mint],
    [425, 167, ankle + 23, 56, 62, ink],
    [434, 166, ankle + 26, 55, 61, teal],
    [438, 165, ankle + 27, 55, 61, ink],
    [452, 164, ankle + 31, 54, 59, skin],
    [480, 160, knee - 7, 51, 54, skin],
    [512, 156, knee, 57, 62, skin],
    [541, 151, knee - 1, 59, 61, skin],
    [595, 141, knee - 5, 70, 72, skin],
    [676, 130, knee - 16, 78, 85, shadow],
    [755, 117, knee - 27, 81, 90, shadow],
  ], ([x,y,z]) => [x*s, y, z]);

  const sidePanel = i => i === 2 || i === 3 ? jersey : linen;
  sections(emit, 12, [
    [682, 127, knee - 17, 93, 103, jersey],
    [692, 126, knee - 18, 93, 104, mint],
    [697, 125, knee - 19, 93, 104, sidePanel],
    [740, 117, knee - 24, 97, 110, sidePanel],
    [830, 100, .34 * knee - 8, 103, 121, sidePanel],
    [897, 95, .12 * knee - 13, 103, 128, sidePanel],
    [955, 91, -14, 96, 115, stone],
  ], ([x,y,z],a,j) => [x*s, y + (j < 4 ? 15*Math.sin(a) : 0), z]);
}

function arm(emit, s, breath) {
  const lift = breath * 3, f = s === 1 ? 12 : -12;
  function shape([x,y,z]) {
    const w = clamp((1120 - y) / 187);
    return [s * x, y, z + w * f - s * 12];
  }
  sections(emit, 10, [
    [928, 349, 62, 29, 34, skin],
    [965, 348, 48, 28, 35, skin],
    [1016, 343, 30, 35, 41, skin],
    [1107, 330, 4, 46, 52, skin],
    [1150, 322, -3, 45, 51, skin],
    [1196, 312, -8, 40, 45, skin],
    [1240, 303, -5, 47, 52, skin],
    [1304, 289, -4, 53, 62, shadow],
    [1354, 277, -7, 54, 64, shadow],
  ], shape);
  if (s < 0) {
    sections(emit, 10, [
      [941,350,58,32,37,linen], [954,349,53,32,38,white],
      [972,348,46,32,39,white], [977,348,44,32,39,white],
    ], shape);
  }
  sections(emit, 12, [
    [1309,286,-7,64,75,ink],
    [1321,283,-7,65,76,mint],
    [1330,280,-7,65,76,teal],
    [1335,278,-7,65,76,jersey],
    [1391,261,-4,73,86,panel],
    [1443+lift,238,-7,75,86,panel],
    [1474+lift,216,-9,66,72,seam],
    [1498+lift,193,-10,44,53,seam],
  ], (p,a,j) => {
    const [x,y,z] = shape(p);
    return [x, y + (j < 4 ? 16 * Math.sin(a) : 0), z];
  });
  sections(emit, 8, [
    [848, 352, 79, 20, 39, skin],
    [869, 354, 76, 23, 45, skin],
    [910, 353, 71, 23, 43, skin],
    [943, 349, 57, 27, 32, skin],
  ], shape);
  // Loosely curled fingers and an opposing thumb.
  for (let i = 0; i < 4; i++) {
    const z = 50 + i*19, tip = [802,788,779,784][i];
    sections(emit, 6, [
      [tip,327,z+11,6,6,skin],
      [tip+11,337,z+8,8,8,skin],
      [819,349,z+5,9,9,skin],
      [868,353,z,10,10,skin],
    ], shape);
  }
  sections(emit, 6, [
    [837,326,130,8,8,skin],
    [866,329,126,12,13,skin],
    [899,339,103,14,16,skin],
    [917,348,94,12,12,skin],
  ], shape);
}

function kit(emit, breath) {
  const chest = 4 * breath, lift = 3 * breath;
  sections(emit, 16, [
    [860,0,-10,179,114,stone], [913,0,-13,194,125,linen],
    [970,0,-7,184,117,stone], [1014,0,-4,173,111,stone],
  ]);
  const shirtside = i => [3,4,11,12].includes(i) ? panel : jersey;
  sections(emit, 16, [
    [981,0,0,190,130,ink],
    [993,0,0,191,130,teal],
    [997,0,0,191,130,jersey],
    [1028,0,-1,180,121,shirtside],
    [1056,0,1,174,118,shirtside],
    [1105,0,1,163,109,shirtside],
    [1170,0,1,164,112,shirtside],
    [1278,0,0,193,122+chest,shirtside],
    [1365,0,1,219,142+chest,shirtside],
    [1417+lift,0,-2,233,137+chest,jersey],
    [1467+lift,0,-4,237,111+chest,panel],
    [1492+lift,0,-7,203,96,panel],
    [1518+lift,0,-8,114,78,ink],
    [1528+lift,0,-9,81,73,ink],
  ]);
  sections(emit, 16, [
    [1504+lift,0,-7,97,88,teal],
    [1518+lift,0,-7,92,85,mint],
    [1527+lift,0,-7,85,80,ink],
    [1535+lift,0,-7,79,74,ink],
  ], ([x,y,z],a) => [x,y-23*Math.max(0,Math.cos(a))**4,z+8*Math.cos(a)]);

  // Chest embroidery follows the faceted front instead of using a texture.
  function patch(x,y) {
    const width = y < 1365 ? mix(193,219,(y-1278)/87) : mix(219,233,(y-1365)/(52+lift));
    const depth = y < 1365 ? mix(122,143,(y-1278)/87) : mix(143,135,(y-1365)/(52+lift));
    const q = Math.abs(x) / width, k = Math.sin(Math.PI / 8);
    const edge = q < k ? 1-q*.199 : Math.cos(Math.PI/8) - (q-k)*.668;
    return [x,y,(depth + chest)*edge+3];
  }
  const left = patch(73,1415), right = patch(120,1415);
  const tip = patch(96,1364), mid = patch(96,1393);
  quad(emit,left,right,patch(115,1385),patch(77,1385),mint);
  emit(patch(77,1385),patch(115,1385),tip,teal);
  emit(left,right,mid,ice);
  emit(patch(-124,1393),patch(-88,1411),patch(-101,1393),ice);
  emit(patch(-118,1384),patch(-83,1402),patch(-94,1384),teal);
  for (const sign of [1,-1]) {
    const face = (x,y) => {
      const d = y < 1278 ? mix(112,122,(y-1170)/108) : mix(122,142,(y-1278)/87);
      const radius = y < 1278 ? mix(164,193,(y-1170)/108) : mix(193,219,(y-1278)/87);
      const depth = d + chest * Math.min(1,(y-1170)/108);
      return [x * sign,y,sign*(depth * (1 - .199*Math.abs(x)/radius) + 3.5)];
    };
    for (const x of [-25, 25]) {
      const a = x-11, b = x+11;
      for (const [y0,y1] of [[1189,1278],[1278,1330]]) {
        quad(emit,face(a,y0),face(b,y0),face(b,y1),face(a,y1),ice);
      }
      quad(emit,face(a-13,1300),face(a,1306),face(a,1330),face(a-13,1322),mint);
    }
  }
}

function head(emit) {
  sections(emit, 12, [
    [1485,0,-8,72,68,skin], [1555,0,-10,59,63,shadow],
    [1623,0,-13,61,66,shadow], [1653,0,-12,61,67,shadow],
  ]);
  // A broad brow and flattened cheek plane give the silhouette a distinct
  // front, side and three-quarter view even when very little light is present.
  sections(emit, 16, [
    [1582,0,40,27,34,shadow], [1594,0,23,48,68,skin],
    [1611,0,13,62,79,skin], [1632,0,6,70,88,skin],
    [1665,0,3,79,94,skin], [1687,0,2,80,91,skin],
    [1707,0,1,78,95,skin], [1718,0,0,79,101,skin],
    [1755,0,-1,80,98,skin], [1784,0,-5,75,87,hair],
    [1807,0,-8,52,60,hair],
  ], ([x,y,z],a) => [x,y,z+8*Math.max(0,Math.sin(2*a)**2)*Math.max(0,Math.cos(a))]);
  for (const s of [-1,1]) {
    sections(emit, 8, [
      [1650,78*s,0,7,8,shadow], [1665,81*s,0,11,16,skin],
      [1697,85*s,-4,11,18,skin], [1708,83*s,-4,7,12,skin],
    ]);
    const pt = (x,y,z) => [s*x,y,z];
    emit(pt(11,1691,96),pt(46,1695,88),pt(28,1682,92),shadow);
    quad(emit,pt(15,1690,96),pt(30,1687,94),pt(45,1693,87),pt(31,1696,94),'#ead8c5');
    quad(emit,pt(25,1688,96),pt(34,1688,94),pt(35,1696,94),pt(25,1696,96),hair);
    quad(emit,pt(10,1704,99),pt(42,1710,94),pt(38,1716,97),pt(12,1711,101),hair);
    emit(pt(38,1716,97),pt(55,1707,85),pt(42,1710,94),hair);
    emit(pt(0,1711,100),pt(0,1659,117),pt(16,1653,96),skin);
    emit(pt(16,1653,96),pt(0,1659,117),pt(0,1649,101),shadow);
    emit(pt(0,1631,98),pt(24,1628,92),pt(0,1626,99),'#6a423b');
    emit(pt(0,1626,99),pt(24,1628,92),pt(0,1621,98),'#a06250');
  }
  sections(emit, 16, [
    [1670,0,-9,80,100,'#463236'], [1690,0,-8,84,104,hair],
    [1778,0,-8,87,108,hair], [1803,-5,-4,88,108,'#302328'],
    [1823,-10,-1,72,87,hair], [1839,-12,-6,40,47,hair],
  ], ([x,y,z],a,j) => {
    const fringe = Math.min(1,Math.max(0,(Math.cos(a)+.15)*1.72));
    const lift = j < 2 ? 20 + 66*fringe - 35*Math.max(-Math.cos(a),0) : 0;
    return [x,y+lift+(j < 5 ? 5*Math.sin(a*5)+3*Math.sin(a*3) : 0),z];
  });
}

/** Emit triangle vertices in metres. t is an absolute playback time in seconds. */
export function buildFigure(mesh, t = 0) {
  const breath = Math.sin(t * 1.85 - .6);
  const weight = Math.sin(t * 1.2) * 8;
  const look = .11*Math.sin(1.08*t-.95);
  function vertex([x,y,z]) {
    const u = clamp((y-520)/920), h = clamp((y-1540)/65);
    const angle = h * look;
    const px = Math.cos(angle)*x + Math.sin(angle)*z + weight*u;
    const pz = Math.cos(angle)*z - Math.sin(angle)*x + 2*breath*u;
    return [px*.001,y*.001,pz*.001];
  }
  const emit = (a,b,c,colour) => mesh.tri(vertex(a),vertex(b),vertex(c),colour);
  for (const s of [-1,1]) {
    boot(emit,s);
    leg(emit,s);
    arm(emit,s,breath);
  }
  kit(emit,breath);
  head(emit);
}
