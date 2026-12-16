import { makeHomeKit } from './kit.mjs';

// Original uniform and athletic body for the T059 reference rig.
// Coordinates are millimetres, with +Y up and the player's left at +X.
// The two detail levels retain the same joint centres and sole contacts.
const navy = '#163149', ink = '#0a1b30', midnight = '#102840', blue = '#21435d';
const teal = '#269e9c', mint = '#81f3ca', frost = '#e5fff5';
const white = '#f1f8f5', shorts = '#d7e5eb', stone = '#b8ccd7', lace = '#dce6ec';
const skin = '#bb8062', shadow = '#985e47', nail = '#d89d81';
const tau = Math.PI * 2;
const clamp = x => Math.min(1, Math.max(0, x));
const mix = (a, b, f) => a + (b - a) * f;
const identity = p => p;
const bell = (x,r) => Math.exp(-(x*x)/(r*r));

// Insert rings before sculpting so that the ridges are in the mesh and
// follow the same bone field as the surrounding fabric. Keep tint breaks
// on the original seam rows.
function refine(rows, spacing) {
  const out=[];
  for (let i=0; i<rows.length; i++) {
    const a=rows[i], b=rows[i+1];
    out.push(a);
    if (!b) break;
    const n=Math.ceil((b[0]-a[0])/spacing);
    for (let j=1; j<n; j++) {
      const row=a.slice(0,5).map((v,k)=>mix(v,b[k],j/n));
      out.push([...row,a[5]]);
    }
  }
  return out;
}

function quad(draw, a, b, c, d, color) {
  draw(a, b, c, color);
  draw(a, c, d, color);
}

// Rows ascend from the soles to the shoulders. Columns are height, x/z
// centre, x/z radii, fabric on the following band and optional detail flag.
function loft(draw, low, sides, rows, deform = identity, spacing = 0, dye = null) {
  if (spacing) rows=refine(rows,spacing);
  const n = sides[low ? 1 : 0];
  const out = [];
  let last;
  for (const [y, cx, cz, rx, rz, tint, detail] of rows) {
    if (low && detail) continue;
    const ring = Array.from({length:n}, (_, i) => {
      const a = tau * i / n;
      return deform([cx + rx * Math.sin(a), y, cz + rz * Math.cos(a)], a, y);
    });
    if (last) {
      const tint = last.tint;
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        const color = typeof tint === 'function' ? tint(tau * (i + .5) / n) : tint;
        quad(draw, last.ring[i], last.ring[k], ring[k], ring[i], color);
      }
    }
    last = {ring, tint:dye?.(y) ?? tint};
    out.push(last);
  }
  for (const end of [out[0], out.at(-1)]) {
    const {ring, tint} = end;
    const mid = [0,1,2].map(j => ring.reduce((sum, p) => sum + p[j], 0) / n);
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      const color = typeof tint === 'function' ? tint(tau * (i + .5) / n) : tint;
      if (end === out[0]) draw(mid, b, a, color);
      else draw(mid, a, b, color);
    }
  }
}

function boot(draw, low, z0) {
  const turn = .19, c = Math.cos(turn), s = Math.sin(turn);
  const point = ([x,y,z]) => [192 + x*c + z*s, y, z0 + z*c - x*s];
  // Rounded forefoot, narrow heel, darker outsole and instep lining.
  loft(draw,low,[22,12],[
    [8,0,53,46,128,ink], [12,0,54,50,131,teal,1],
    [16,0,54,52,132,mint], [21,0,55,53,132,stone],
    [24,0,56,53,132,white,1], [35,0,56,53,132,white],
    [46,0,51,51,126,white,1], [54,0,42,49,113,white],
    [64,0,26,46,94,white,1], [75,0,10,45,77,white],
    [84,0,1,44,66,lace,1], [93,0,-4,43,57,navy],
    [98,0,-7,43,52,ink,1], [102,0,-7,42,50,ink],
  ], ([x,y,z]) => point([x * (.82 + .24 * clamp((z + 47) / 120)), y, z]));
  for (const z of [-40,72,141]) {
    for (const x of [-24,24]) {
      loft(draw,low,[6,4],[
        [0,x,z,6,7,ink], [3,x,z,6,7,navy,1], [10,x,z,8,9,navy]
      ],point);
    }
  }
  // Crossed lacing over the inclined tongue.
  const tongue = (x,z,h) => point([x,123 - .50*z + h - .012*x*x,z]);
  for (let i = 0; i < (low ? 3 : 6); i++) {
    const z = 48 + i * (low ? 20 : 10);
    for (const sign of [-1,1]) {
      const left = z - sign*5, right = z + sign*5;
      const h = sign > 0 ? 2 : 0;
      quad(draw,tongue(-17,left-2,h),tongue(-17,left+2,h),
        tongue(17,right+2,h),tongue(17,right-2,h),sign > 0 ? navy : teal);
    }
  }
  // A pair of angular, wraparound inserts on the outer quarter.
  const shell = (x,y,z) => point([x,y,z]);
  quad(draw,shell(46,26,3),shell(48,54,16),shell(55,42,68),shell(56,28,83),navy);
  draw(shell(57,32,64),shell(55,46,66),shell(54,30,108),teal);
}

function leg(part, low, ankle, knee, detail) {
  const shin = (x,z,rx,rz,y,color,detail) => [y,x,ankle+z,rx,rz,color,detail];
  loft(part('sock'),low,[detail?24:18,10],[
    shin(194,0,34,37,79,ink), shin(193,0,37,42,106,navy),
    shin(193,-1,36,41,120,midnight,1), shin(192,-2,35,42,136,navy),
    shin(191,-3,36,43,153,navy,1), shin(188,-3,38,47,201,navy,1),
    shin(186,-2,42,54,240,navy), shin(182,-1,50,62,283,navy,1),
    shin(178,0,57,68,320,navy), shin(175,2,60,69,344,navy,1),
    shin(173,4,60,69,363,navy), shin(170,12,57,65,391,navy,1),
    shin(169,17,56,63,405,ink), shin(168,21,57,63,417,mint),
    shin(167,23,56,62,425,ink), shin(166,26,55,61,434,teal,1),
    shin(165,27,55,61,438,ink,1), shin(164,31,54,59,452,ink),
  ], ([x,y,z],a) => {
    const calf = Math.sin(clamp((y-144)/280)*Math.PI);
    if (detail) {
      const c=Math.cos(a),s=Math.sin(a);
      // The two gastrocnemius heads sit at different heights. A narrow
      // tendon and a flatter shin separate the ankle from the calf.
      const belly=9*bell(y-332,54)*bell(s+.46,.44)+7*bell(y-357,50)*bell(s-.58,.39);
      const crease=y+9*s+5*Math.sin(3*a+.2);
      const bunch=2.9*bell(crease-148,8)-1.7*bell(crease-160,8)+2.8*bell(crease-176,10);
      const rib=2.8*bell(y-392-6*s,9)-1.4*bell(y-404-6*s,7);
      const fold=bunch+rib+clamp(-c)*belly+2.2*bell(y-298,87)*Math.max(c,0)**8;
      x+=s*(fold-3*bell(y-215,51));
      z+=c*fold;
    }
    return [x-4*calf, y, z-6*calf*Math.max(0,-Math.cos(a))**2];
  },detail?12:0);
  // Extra loops at the kneecap and flexion crease soften knee bends.
  loft(part('leg'),low,[detail?22:18,10],[
    [432,165,ankle+27,51,56,shadow], [457,163,ankle+33,52,55,skin],
    [481,160,knee-7,51,54,skin], [495,158,knee-3,54,57,skin,1],
    [512,156,knee,57,60,skin], [526,153,knee,58,60,skin,1],
    [541,151,knee-1,59,61,skin], [566,146,knee-4,61,65,skin,1],
    [595,141,knee-5,70,72,skin], [627,137,knee-10,74,79,skin,1],
    [663,131,knee-15,77,84,detail?skin:shadow], [703,125,knee-19,80,87,shadow,1],
    [755,117,knee-27,81,90,shadow],
  ], ([x,y,z],a) => {
    const patella = Math.exp(-(((y-513)/27)**2));
    const vastus = Math.exp(-(((y-590)/54)**2));
    if (detail) {
      const c=Math.cos(a),s=Math.sin(a);
      // Offset the teardrop above the inner knee from the outer quad.
      const medial=bell(y-565,32)*bell(s+.68,.33)*clamp(2*c);
      const outer=bell(y-636,67)*bell(s-.8,.36);
      const tendon=bell(y-481,22)*clamp(c)**5;
      const hollow=bell(y-524,22)*clamp(-c)**3;
      const relief=6*medial+6*outer+3*tendon-5*hollow
        +4*bell(y-636,58)*clamp(c)**7-2.6*bell(y-543,17)*clamp(c)**4;
      x+=s*relief;
      z+=c*relief;
    }
    return [x-6*vastus*Math.max(0,-Math.sin(a))**3, y,
      z+6*patella*Math.max(0,Math.cos(a))**5+3*vastus*Math.sin(a*2)];
  },detail?14:0);
}

// One fabric surface: each leg grows into a half ellipse. The remaining
// quarter of each leg loop meets its mirror along a shared crotch seam.
// The seam and waistband use identical vertices on both sides at x = 0.
function makeShorts(draw, low, detail) {
  const n = low ? 16 : detail ? 40 : 24, outer = n * 3 / 4;
  // Pin the edges of both coloured strips at the same angles at each LOD.
  const column = i => {
    if (i > outer) return i;
    const mid = outer/2, d = Math.abs(i-mid);
    const width = n/11;
    return mid + Math.sign(i-mid) * (d <= 2 ? d*width/2 : mix(width,mid,(d-2)/(mid-2)));
  };
  const seam = i => {
    const angle = Math.PI * column(i) / outer;
    if (i <= outer) return [198*Math.sin(angle), 877, -11+134*Math.cos(angle)];
    const a = Math.PI * (i-outer)/(n-outer);
    return [0, 877-53*Math.sin(a), -11-134*Math.cos(a)];
  };
  const stripe = i => {
    const d = Math.abs(i+.5-outer/2);
    return d < 1 ? navy : d < 2 ? stone : shorts;
  };
  for (const sign of [1,-1]) {
    const knee = sign > 0 ? 3 : 84;
    const mirror = ([x,y,z]) => [-x,y,z];
    const face = sign > 0 ? draw : (a,b,c,color) => draw(mirror(a),mirror(c),mirror(b),color);
    let last;
    function band(ring, color) {
      for (let i = 0; i < ring.length; i++) {
        const j = (i+1)%ring.length;
        if (last) quad(face,last[i],last[j],ring[j],ring[i],color(i));
        else face([127,682,knee-17],ring[j],ring[i],navy);
      }
      last = ring;
    }
    const hem = [
      [682,127,knee-17,93,103,navy], [689,126,knee-18,93,104,mint],
      [695,125,knee-19,93,104], [713,122,knee-22,93,105], [740,117,knee-24,97,110]
    ];
    // Taper the tension ridges before the crotch seam. Keeping the
    // seam samples fixed makes the two halves close under hip rotation.
    function pleat(a,y) {
      const s=Math.sin(a),c=Math.cos(a),slope=y+44*s-16*sign*c;
      const ridges=5*bell(slope-778,17)-4*bell(slope-800,15)
                   +3*bell(slope-821,12);
      return ridges*c*c+3.6*Math.sin(7*a+.013*y+sign)*bell(y-752,82)
             +2.8*Math.sin(12*a-.01*y)*bell(y-720,45);
    }
    let color;
    for (const [y,cx,cz,rx,rz,tint] of detail?refine(hem,13):hem) {
      if (low && y === 713) continue;
      band(Array.from({length:n}, (_, i) => {
        const a = tau*column(i)/n - Math.PI/4;
        const fold = Math.sin(a*8+(y-690)*.012)*3 + Math.sin(a*5)*2+(detail?pleat(a,y):0);
        return [cx+(rx+fold)*Math.sin(a), y+clamp((810-y)/90)*(15*Math.sin(a)+3*Math.cos(a*3)),
          cz+(rz+fold)*Math.cos(a)];
      }), color);
      color=tint ? () => tint : stripe;
    }
    const base = last;
    const steps = low ? 3 : detail ? 10 : 5;
    for (let j = 1; j <= steps; j++) {
      const t = j/steps;
      band(base.map((p,i) => {
        const a = tau*column(i)/n - Math.PI/4;
        const [x,y,z] = seam(i), round = 4*t*(1-t);
        const fold=detail?round*pleat(a,mix(p[1],y,t)):0;
        return [mix(p[0],x,t)+5*round*Math.max(0,Math.sin(a))+fold*Math.sin(a),mix(p[1],y,t),
          mix(p[2],z,t)+(6*round+fold)*Math.cos(a)];
      }),stripe);
    }
    for (const [y,cz,rx,rz,color] of [[913,-13,194,132,stripe],[945,-9,189,124,stripe],
      [970,-7,184,117,stripe],[1014,-4,173,111,()=>stone]]) {
      const ring = Array.from({length:outer+1},(_,i)=>{
        const a = Math.PI*column(i)/outer;
        const fold=detail?Math.sin(a)*bell(y-927,43)*(4.5*Math.sin(a*10+.04*y)+2*Math.sin(16*a)):0;
        return [(rx+fold)*Math.sin(a),y,cz+(rz+fold)*Math.cos(a)];
      });
      for (let i=0; i<outer; i++) {
        quad(face,last[i],last[i+1],ring[i+1],ring[i],color(i));
        if (y===1014) face([0,y,cz],ring[i],ring[i+1],stone);
      }
      last=ring;
    }
  }
}

function hand(part, low, detail) {
  loft(part('hand'),low,[detail?16:12,8],[
    [852,352,79,19,39,skin], [865,354,78,21,45,skin],
    [882,354,75,22,45,skin,1], [903,353,72,23,43,skin],
    [922,351,65,26,37,skin,1], [944,349,57,27,32,skin],
    [956,349,53,26,31,skin,1],
  ], ([x,y,z],a) => {
    if (detail) {
      const back=clamp(Math.sin(a)), palm=clamp(-Math.sin(a));
      const tendon=1.6*bell(y-890,34)*Math.cos((z-51)*tau/19)*back;
      x+=back*tendon+3*palm*bell(z-76,20)-3*palm*bell(z-105,17);
      y+=clamp((883-y)/31)*(4*bell(z-48,16)-3*bell(z-89,19));
    }
    return [x-4*Math.max(0,-Math.sin(a))**2*Math.cos(a*2),y,z];
  },detail?9:0);
  for (const [i,name] of ['pinky','ring','middle','index'].entries()) {
    const z = 50 + i*19, tip = [802,788,779,784][i], bend = [835,826,821,824][i];
    const radius = [8,9,9.5,9][i], draw = part(name);
    // Graduated finger curl and slight spreading toward the tips keep
    // the relaxed silhouette from reading as four identical cylinders.
    function curl([x,y,depth],a) {
      const distal=clamp((bend-y)/(bend-tip));
      const flex=(3+(i-1.5)*1.8)*distal*distal;
      const spread=(i-1.5)*2.2*clamp((860-y)/(860-tip));
      const knuckle=bell(y-bend,4)*.9+bell(y-tip-18,4)*.65;
      return [x+flex+knuckle*Math.sin(a),y,depth+spread+knuckle*Math.cos(a)];
    }
    loft(draw,low,[detail?12:8,5],[
      [tip,detail?328:325,z+10,4,4,skin], [tip+4,330,z+10,7,7,skin,1],
      [tip+11,336,z+9,radius-.7,radius-.6,skin],
      [tip+18,340,z+7,radius-1,radius-.8,skin,1],
      [bend,347,z+5,radius,radius,skin],
      [bend+6,349,z+4,radius-.7,radius-.5,skin,1],
      [858,353,z+1,radius+.4,radius+.5,skin],
      [872,352,z,radius,radius,skin,1],
    ],detail?curl:identity,detail?10:0);
    if (!low) {
      const pad=detail?p=>curl(p,Math.PI/2):identity;
      quad(draw,pad([337,tip+4,z+12]),pad([343,tip+10,z+13]),
        pad([343,tip+10,z+5]),pad([337,tip+4,z+7]),nail);
    }
  }
  loft(part('thumb'),low,[detail?14:9,6],[
    [837,326,130,5,6,skin], [841,327,130,9,9,skin,1],
    [855,329,128,11,11,skin], [871,331,123,12,13,skin,1],
    [886,335,116,13,15,skin], [899,339,106,15,17,skin,1],
    [910,348,97,15,16,skin], [921,350,88,10,11,skin,1],
  ]);
}

function arm(part, low, sign, detail, custom) {
  function shape([x,y,z]) {
    return [x,y,z - sign*12*clamp((y-933)/187)];
  }
  if(!custom)loft(part('arm'),low,[detail?22:16,9],[
    [928,349,62,27,33,skin], [944,349,57,29,34,skin],
    // Retain the wrist rings under the wrap even on Lite.
    [962,348,49,28,35,skin,sign>0], [984,347,42,31,38,skin,sign>0],
    [1016,343,30,35,41,skin], [1065,337,14,41,48,skin,1],
    [1107,330,4,46,52,skin], [1133,326,-1,47,53,skin,1],
    [1156,321,-4,44,50,skin], [1180,315,-7,41,45,skin,1],
    [1196,312,-8,40,45,skin], [1215,307,-7,42,47,skin,1],
    [1240,303,-5,47,52,skin], [1274,296,-3,52,61,skin,1],
    [1304,289,-4,54,62,detail?skin:shadow], [1354,277,-7,54,64,shadow],
  ], ([x,y,z],a) => {
    const point = shape([x,y,z]);
    const press = (at,span) => Math.exp(-(((y-at)/span)**2));
    point[0] += 3*press(1115,66)*Math.sin(2*a);
    point[2] += 4*press(1270,43)*Math.max(0,Math.cos(a))**2 -
      4*press(1196,19)*Math.max(0,-Math.cos(a))**2;
    if (detail) {
      const s=Math.sin(a), c=Math.cos(a);
      const biceps=6.2*press(1276,49)*clamp(c)**2;
      const triceps=4.4*press(1284,53)*clamp(-c)**2;
      const elbow=4*press(1197,15)*clamp(-c)**4-4*press(1192,12)*clamp(c)**3;
      const extensor=5.1*press(1103,63)*bell(s-.66,.4)*clamp(c*2);
      const tendon=2.1*press(1024,43)*Math.sin(4*a+.01*y);
      const relief=biceps+triceps+elbow+extensor+tendon-2.6*press(1085,77)
        -2.4*press(1178,24)+1.8*press(1197,11);
      // In a deep bend the two weighted rotations compress the elbow on
      // its short axis. Round the epicondyles into the forearm and draw
      // the upper arm inwards to meet the narrower cuff.
      const joint=8*press(1190,41)+1.1*press(1171,60);
      point[0]+=s*(relief+joint)-27*clamp((y-1100)/208);
      point[2]+=c*(relief+joint*.73);
    }
    return point;
  },detail?14:0);
  if (!custom && sign < 0) {
    loft(part('tape'),low,[14,9],[
      [941,350,58,32,37,lace], [952,349,54,32,38,white],
      [964,348,49,33,39,lace,1], [968,348,48,33,39,white,1],
      [977,348,44,33,40,white],
    ], ([x,y,z],a) => shape([x,y+Math.sin(a)*3,z]));
  }
  const cuff = a => Math.cos(a) < -.6 ? ink : navy;
  const yoke = a => Math.sin(a) > .81 ? blue : navy;
  loft(part('sleeve'),low,[20,12],[
    [1309,286,-7,64,75,ink], [1319,284,-7,65,76,mint],
    [1327,281,-7,65,76,teal], [1331,280,-7,65,76,cuff,1],
    [1341,276,-7,65,77,cuff], [1366,269,-5,69,83,cuff,1],
    [1391,261,-4,73,86,yoke], [1415,251,-6,75,88,yoke,1],
    [1443,238,-7,75,86,yoke], [1464,223,-9,71,80,blue,1],
    [1482,207,-9,61,70,blue], [1496,190,-10,47,55,blue,1],
    [1504,173,-10,31,36,blue],
  ], ([x,y,z],a) => {
    const top = clamp((y-1410)/90), bottom = clamp((1385-y)/48);
    // Keep the inner cap intact at the shoulder-ball contact.
    const v=y-27*Math.sin(a)-9*Math.cos(a);
    const bunch=detail?clamp((1443-y)/47)*(3.6*bell(v-1352,11)-2.9*bell(v-1368,10)
      +3.4*bell(v-1387,12)+2.5*Math.sin(5*a+.045*y)*bell(y-1391,48)):0;
    const fold = Math.sin(a*6 + y*.019) * (1-top) * 2+bunch;
    // Taper across the diagonal seam. The cuff and outer deltoid move
    // together, avoiding a step between the sleeve and upper arm.
    if(detail)x-=(26+6*bell(y-1420,80))*clamp((1496-y)/64+(x-250)/105);
    return shape([x+fold*Math.sin(a),y+(16*bottom-8*top)*Math.sin(a),z+fold*Math.cos(a)]);
  },detail?22:0,custom?.sleeve(sign));
  if(!custom)hand(part,low,detail);
}

// Intersect vertical logo strips with the actual front or back triangles.
// A 2.5 mm standoff prevents depth flicker under the same skinning weights.
function printKit(draw, surface, low, detail) {
  for (const sign of [1,-1]) {
    const point = (x,y) => {
      x *= sign;
      let depth = -Infinity;
      for (const [a,b,c] of surface) {
        const u = b[0]-a[0], v = b[1]-a[1], r = c[0]-a[0], s = c[1]-a[1];
        const den = u*s-v*r;
        if (Math.abs(den) < 1e-7) continue;
        const i = ((x-a[0])*s-(y-a[1])*r)/den, j = ((y-a[1])*u-(x-a[0])*v)/den;
        if (i < -1e-6 || j < -1e-6 || i+j > 1.000001) continue;
        const z = a[2]+i*(b[2]-a[2])+j*(c[2]-a[2]);
        depth = Math.max(depth,sign*z);
      }
      if (!Number.isFinite(depth)) throw new Error('Uniform graphic outside torso');
      return [x,y,sign*(depth+2.5)];
    };
    const strip = (a,b,bands,color,n = low ? 1 : detail ? 4 : 2) => {
      if (detail) {
        const levels=[bands[0]];
        for (let j=1; j<bands.length; j++) {
          const count=Math.ceil((bands[j]-bands[j-1])/15);
          for (let i=1; i<=count; i++) levels.push(mix(bands[j-1],bands[j],i/count));
        }
        bands=levels;
      }
      for (let j = 0; j < n; j++) {
        const x0 = mix(a,b,j/n), x1 = mix(a,b,(j+1)/n);
        for (let i = 1; i < bands.length; i++) {
          const y = bands[i-1], top = bands[i];
          quad(draw,point(x0,y),point(x1,y),point(x1,top),point(x0,top),color);
        }
      }
    };
    const front = sign === 1;
    const rows = front ? [1189,1225,1278,1300,1330] : [1130,1170,1225,1278,1321,1365,1390];
    const top = rows.at(-1), width = front ? 22 : 41;
    for (const centre of (front ? [-24,26] : [-48,51])) {
      const x = centre-width/2;
      strip(x,x+width,rows,frost);
      // Follow the shoulder curvature under each diagonal serif.
      const flag = (u,v) => point(x-width*.66*(1-u),
        top-width*mix(mix(1.35,.92,u),.56*(1-u),v));
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        quad(draw,flag(i/3,j/3),flag((i+1)/3,j/3),
          flag((i+1)/3,(j+1)/3),flag(i/3,(j+1)/3),mint);
      }
    }
    if (!front) {
      strip(-45,45,[1424,1433],mint,2);
      continue;
    }
    // Club badge with an inset diamond and the stylised wing opposite.
    const l = point(72,1416), r = point(118,1416), tip = point(95,1362);
    const bl = point(76,1384), br = point(114,1384);
    // Subdivide these wide panels on the actual jersey surface, including
    // the Lite mesh whose facets can otherwise cut through the artwork.
    function patch(a,b,c,tint) {
      const mid=(p,q)=>point((p[0]+q[0])/2,(p[1]+q[1])/2);
      const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);
      draw(a,ab,ca,tint);draw(ab,b,bc,tint);
      draw(ca,bc,c,tint);draw(ab,bc,ca,tint);
    }
    quad(patch,bl,br,r,l,mint);
    patch(tip,br,bl,teal);
    if (!low) {
      const inset = (x,y) => {const p=point(x,y); p[2]+=2; return p;};
      quad(draw,inset(95,1386),inset(107,1401),inset(95,1410),inset(84,1401),navy);
    }
    patch(point(-120,1387),point(-94,1387),point(-82,1411),frost);
    patch(point(-125,1404),point(-114,1393),point(-96,1404),mint);
  }
}

function jersey(part,low,detail,custom) {
  makeShorts(part('shorts'),low,detail);
  const side = a => Math.abs(Math.sin(a)) > .93 ? blue : navy;
  const dark = a => Math.abs(Math.sin(a)) > .93 ? teal : midnight;
  const light = a => Math.abs(Math.sin(a)) > .93 ? mint : navy;
  const body = part('kit'), surface = [];
  function record(a,b,c,color) {
    if(!custom) surface.push([a,b,c]);
    body(a,b,c,color);
  }
  loft(record,low,[custom?72:detail?48:28,16],[
    [981,0,0,190,130,ink], [993,0,0,191,130,teal],
    [997,0,0,191,130,navy], [1014,0,0,188,128,side,1],
    [1028,0,-1,180,121,side], [1047,0,2,179,124,side,1],
    [1056,0,1,174,118,dark], [1075,0,-1,168,113,side,1],
    [1105,0,1,163,109,side], [1130,0,0,162,108,side,1],
    [1170,0,1,164,112,side], [1225,0,1,177,117,side],
    [1278,0,0,193,122,light], [1321,0,1,206,132,light,1],
    [1365,0,1,219,142,navy], [1390,0,0,227,142,navy,1],
    [1417,0,-2,233,137,navy], [1435,0,-2,236,131,navy,1],
    [1452,0,-3,238,120,blue], [1467,0,-4,237,111,blue,1],
    [1492,0,-7,203,96,blue], [1510,0,-8,148,84,midnight,1],
    [1518,0,-8,114,78,ink], [1528,0,-9,81,73,ink],
  ], ([x,y,z],a) => {
    const hem = clamp((1165-y)/105), drape = clamp((1465-y)/120);
    const wave = Math.sin(8*a+.018*y)*4 + Math.sin(5*a+.02*y)*3;
    let fold = (hem*.9+.18)*wave*drape;
    if (detail) {
      const s=Math.sin(a), c=Math.cos(a), wing=Math.abs(s);
      // Cloth follows the pectoral and scapular volumes. The central
      // sternum is recessed, with room beneath the arch of the chest.
      x*=1-.086*bell(y-1394,150)*clamp((y-1198)/127);
      const chest=bell(y-1367,67)*bell(wing-.40,.28);
      const back=bell(y-1382,70)*bell(wing-.56,.35);
      fold+=c>0?11*chest-3*bell(y-1376,52)*bell(s,.11):8*back;
      // Oblique compression at the waist and two shorter tension fans
      // radiating inwards from the side seams under the sleeves.
      const level=y+34*s+23*Math.sin(a*3+.7);
      const gather=6*bell(level-1040,14)-4.9*bell(level-1059,12)
                  +6.8*bell(level-1078,16)-4*bell(level-1102,15);
      const bias=y-156*wing+15*s;
      const fan=7*bell(bias-1160,17)-6.2*bell(bias-1184,15)+5*bell(bias-1202,16);
      const flank=clamp((wing-.27)*2.3)*(1-.71*clamp((wing-.76)/.21));
      const fringe=Math.sin(a*13+.010*y)*bell(y-1037,64)*3.2;
      fold+=gather*(.79+.31*wing)+fringe+fan*flank;
      fold+=3.4*Math.sin(12*a+.014*y)*bell(y-1215,123)*wing;
      fold-=3*bell(y-1256+31*s,16)*bell(wing-.42,.28);
    }
    const seam = Math.exp(-(((y-1455)/34)**2))*Math.cos(a)**4;
    // Tuck the top band beneath the V at the front of the collar.
    const dip=custom?37*clamp((y-1452)/76)*Math.max(0,Math.cos(a))**11:0;
    return [x+fold*Math.sin(a), y-10*seam+4*hem*Math.sin(3*a)-dip, z+fold*Math.cos(a)];
  },detail?11:0,custom?.shirt);
  loft(part('collar'),low,[detail?44:28,16],[
    [1506,0,-7,104,95,teal], [1516,0,-7,98,92,mint],
    [1521,0,-7,94,88,midnight], [1528,0,-7,90,84,ink,1],
    [1535,0,-7,80,77,ink],
  ], ([x,y,z],a) => [x,y-34*Math.max(0,Math.cos(a))**7,z+12*Math.cos(a)]);
  if(!custom) printKit(part('print'),surface,low,detail);
}

export function makeBody(emit, low = false, detailed = false, profile = null) {
  const custom=profile?.id==='yamal'?makeHomeKit(emit,profile):null;
  if(custom) emit=custom.dress;
  const detail=detailed&&!low;
  jersey(tag => (a,b,c,color) => emit(tag,a,b,c,color),low,detail,custom);
  for (const sign of [1,-1]) {
    // Restore winding when mirroring the right side.
    const mirror = ([x,y,z]) => [-x,y,z];
    const part = tag => sign > 0
      ? (a,b,c,color) => emit(tag+'.L',a,b,c,color)
      : (a,b,c,color) => emit(tag+'.R',mirror(a),mirror(c),mirror(b),color);
    const ankle = sign > 0 ? -56 : 52, knee = sign > 0 ? 3 : 84;
    // A look contributes the sleeve and shirt, never a second limb.
    if(!custom){
      boot(part('boot'),low,ankle);
      leg(part,low,ankle,knee,detail);
    }
    arm(part,low,sign,detail,custom);
  }
  custom?.print();
}
