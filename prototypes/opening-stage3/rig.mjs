// A neutral football stance, in metres after conversion from the modelling grid.
// .L is the character's left (+X), Y is up, forward is +Z.
const digits = ['pinky','ring','middle','index','thumb'];
export function skeleton() {
  const bones = [], ids = new Map();
  function add(name,parent,x,y,z) {
    if(ids.has(name) || (parent && !ids.has(parent))) throw Error('Invalid bone '+name);
    ids.set(name,bones.length);
    bones.push({name,parent:parent?ids.get(parent):-1,position:[x/1000,y/1000,z/1000]});
  }
  add('root',null,0,0,0);
  add('hips','root',0,935,-10);
  add('spine','hips',0,1040,-7);
  add('chest','spine',0,1240,-3);
  add('neck','chest',0,1519,-7);
  add('head','neck',0,1603,-6);
  for(const s of [1,-1]) {
    const d=s>0?'.L':'.R', heel=s>0?-56:52;
    add('clavicle'+d,'chest',s*67,1467,-7);
    add('upperArm'+d,'clavicle'+d,s*218,1444,-7-s*12);
    add('forearm'+d,'upperArm'+d,s*312,1196,-8-s*12);
    add('hand'+d,'forearm'+d,s*349,944,57);
    for(let i=0;i<digits.length;i++) {
      const n=digits[i];
      if(i===4)add(n+d,'hand'+d,s*348,910,97);
      else add(n+d,'hand'+d,s*353,865,50+19*i);
      add(n+'Tip'+d,n+d,s*(i===4?336:347),[835,826,821,824,866][i],i===4?124:55+19*i);
    }
    add('thigh'+d,'hips',s*95,922,-10);
    add('shin'+d,'thigh'+d,s*156,512,s>0?3:84);
    add('foot'+d,'shin'+d,s*192,92,heel);
    add('toe'+d,'foot'+d,s*211,27,heel+99);
  }
  return bones;
}

function fade(a,b,x) {
  const k=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return k*k*(3-2*k);
}

// Blend adjacent joints over an anatomical band. Clothing and its print
// intentionally share the same field. Shoes are rigid below the ankle.
export function weightField(bones,detail=false) {
  const ids = Object.fromEntries(bones.map((b,i)=>[b.name,i]));
  return function weights(part,[x,y,z]) {
    const [region,side]=part.split('.'), d=side?'.'+side:'';
    const pair=(a,b,k=0)=>{
      if(!(a in ids)|| (k && !(b in ids))) throw Error('Joint lookup '+part);
      return k<=0?[[ids[a],1]]:k>=1?[[ids[b],1]]:[[ids[a],1-k],[ids[b],k]];
    };
    const limb=(a,b,k)=>pair(a+d,b+d,k);
    if(digits.includes(region)) {
      const i=digits.indexOf(region), end=[835,826,821,824,866][i];
      const start=i===4?910:865;
      if(y>start-6)return limb('hand',region,fade(start+5,start-6,y));
      return limb(region,region+'Tip',fade(end+12,end-12,y));
    }
    switch(region) {
      case 'head': case 'hair': case 'brow': case 'eye': case 'lip': case 'ear':
        return pair('head');
      case 'neck':
        return y<1560?pair('chest','neck',fade(1510,1560,y)):pair('neck','head',fade(1560,1618,y));
      case 'kit': case 'collar': case 'print':
        if(y<1140)return pair('hips','spine',fade(980,1110,y));
        return pair('spine','chest',fade(1140,1290,y));
      case 'hand': case 'tape': case 'arm':
        if(y<1080)return limb('hand','forearm',fade(908,990,y));
        // Keep the muscle bellies on their own side of the hinge. Only
        // the denser arm has enough rings for this shorter transition.
        return limb('forearm','upperArm',detail?fade(1129,1263,y):fade(1106,1286,y));
      case 'sleeve': {
        const u=fade(1490,1340,y)*.73+fade(144,258,Math.abs(x))*.27;
        if(u<.25)return pair('chest','clavicle'+d,u*4);
        return limb('clavicle','upperArm',fade(.25,.92,u));
      }
      case 'shorts': {
        // Keep the center seam at the pelvis while the rest follows each thigh.
        if (y >= 980) return pair('hips','spine',fade(980,1110,y));
        const seam = fade(746,820,y)*(1-fade(0,105,Math.abs(x)));
        return pair('hips',x>0?'thigh.L':'thigh.R',fade(970,733,y)*(1-seam));
      }
      case 'leg': case 'sock':
        if(y<200)return limb('foot','shin',fade(77,148,y));
        return limb('shin','thigh',fade(451,585,y));
      case 'boot':
        return limb('foot','toe',fade(76,135,z-(d==='.L'?-56:52)));
      default: throw Error('Unbound region '+part);
    }
  };
}

export function rotation(x=0,y=0,z=0) {
  const half=Math.PI/360;
  const [a,b,c]=[x,y,z].map(v=>Math.sin(v*half));
  const [u,v,w]=[x,y,z].map(v=>Math.cos(v*half));
  return [a*v*w-u*b*c,u*b*w+a*v*c,u*v*c-a*b*w,u*v*w+a*b*c];
}
const pulse=(t,a,b,c,d)=>fade(a,b,t)*(1-fade(c,d,t));
export function motion(bones) {
  // Purpose-built range checks. No imported motion or simulated walking.
  function clip(name,seconds,pose) {
    const times=Array.from({length:seconds*30+1},(_,i)=>i/30);
    const samples=times.map(pose);
    const tracks=[];
    bones.forEach(({name},bone)=>{
      if(!samples.some(p=>p[name]))return;
      tracks.push({bone,rotation:samples.flatMap(p=>rotation(...(p[name]||[])))});
    });
    return {name,times,tracks};
  }
  const salute=clip('01_Stand_and_acknowledge',6,t=>{
    const k=pulse(t,1.20,2.58,3.21,4.94);
    const look=pulse(t,.12,1.09,1.6,3.4)-.48*pulse(t,3.45,4.4,4.9,5.96);
    const breath=Math.sin(Math.PI*2*t/3);
    const nod=pulse(t,2.4,2.85,2.95,3.63);
    const p={spine:[-.8*breath,4*look,-1.4*k],chest:[-1.4*breath,5*look,1.2*k],
      neck:[2*nod,6*look,0],head:[-3*k+9*nod,16*look,2*look],
      'clavicle.R':[0,0,-6*k],'upperArm.R':[-35*k,5*k,-11*k],
      'forearm.R':[-82*k,16*k,24*k],'hand.R':[-5*k,16*k,-9*k],
      'upperArm.L':[7*k,0,3*k],'forearm.L':[-11*k,0,0]};
    for(const n of digits){
      p[n+'.R']=[0,0,(n==='thumb'?14:39)*k];
      p[n+'Tip.R']=[0,0,(n==='thumb'?9:41)*k];
    }
    return p;
  });
  const flex=clip('02_Joint_check',4,t=>{
    const k=pulse(t,.3,1.42,2.06,3.65), bend=pulse(t,.68,1.65,1.92,3.06);
    const p={spine:[4*k,0,6*k],chest:[-2*k,9*k,1*k],head:[7*k,-19*k,-5*k],
      // Let the knee lift the heel as soon as the thigh rotates. The ankle
      // keeps the sole level near contact, then points the toe when airborne.
      'thigh.L':[-45*k,0,7*k],'shin.L':[67*k],'foot.L':[-22*k+30*k*k],'toe.L':[-11*k*k]};
    for(const s of [1,-1]){
      const d=s>0?'.L':'.R';
      p['clavicle'+d]=[0,0,s*4*k];
      p['upperArm'+d]=[s*12*k,0,s*27*k];
      p['forearm'+d]=[-40*bend,-s*9*k,0];
      p['hand'+d]=[0,s*21*bend,s*9*bend];
      for(const n of digits){
        p[n+d]=[0,0,-s*(n==='thumb'?9:17)*k];
        p[n+'Tip'+d]=[0,0,-s*22*bend];
      }
    }
    return p;
  });
  return [salute,flex];
}
