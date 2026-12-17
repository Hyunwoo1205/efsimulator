import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chestPrint, drawMark, loadMarks, validateMarks } from '../prototypes/opening-sequence/marks.mjs';
import { printUniform, sheetSize } from '../prototypes/opening-sequence/printing.mjs';
import { clubKits, solidKits } from '../prototypes/opening-sequence/uniforms.mjs';

// Synthetic 128-square grayscale PNG. No team artwork or external files.
function fixture(){
  const clubs=Object.fromEntries(clubKits.map(({id},i)=>[id,{
    maker:'Factory',partner:'Partner '+i,
    crest:[i,0,16,24],makerLogo:[0,24,32,12],sponsor:[0,36,128,32]
  }]));
  Object.assign(clubs.ARS,{badge:[0,68,22,16],back:[0,84,58,14],sleeve:[0,98,55,30]});
  return {version:1,width:128,height:128,clubs,
    image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAAAAADmVT4XAAAAJklEQVR4nO3BAQEAAACCIP+vbkhAAQAAAAAAAAAAAAAAAAAAAO8GQIAAAfnHrWYAAAAASUVORK5CYII='};
}

test('T059 marks validate a complete local sheet before any image access',async()=>{
  const pack=fixture();
  assert.equal(validateMarks(pack),pack);
  let requests=0;
  const factory=()=>{requests++;throw Error('Unexpected image access');};
  for(const image of ['https://example.invalid/marks.png','//example.invalid/a','file:///a',
    'data:image/svg+xml;base64,PHN2Zy8+','data:image/png;base64,','data:image/png;base64,abc?url=x']){
    await assert.rejects(loadMarks({...pack,image},factory),/Invalid local kit sheet/);
  }
  assert.equal((await loadMarks(undefined,factory)).size,0);
  assert.equal(requests,0);
  for(const patch of [{version:2},{width:0},{height:4097},{width:1.5},{height:'128'},{clubs:null},
    {clubs:{...pack.clubs,OTHER:pack.clubs.BAR}}]){
    assert.throws(()=>validateMarks({...pack,...patch}));
  }
  const {ARS,...remaining}=pack.clubs;
  assert.throws(()=>validateMarks({...pack,clubs:remaining}));
  assert.throws(()=>validateMarks({...pack,clubs:{...remaining,OTHER:ARS}}));
});

test('T059 every required and optional print stays inside its declared atlas',()=>{
  for(const key of ['crest','makerLogo','sponsor','badge','back','sleeve']){
    for(const value of [[-1,1,8,8],[1,-1,8,8],[0,0,0,7],[0,1,7,-1],[0,0,2.5,1],
      [127,0,2,8],[0,127,8,2],[0,0,8],[0,0,1,1,1],'https://example.invalid/part']){
      const pack=fixture();
      pack.clubs.ARS[key]=value;
      assert.throws(()=>validateMarks(pack),/Invalid ARS/);
    }
  }
  for(const patch of [{maker:' '},{partner:'x'.repeat(65)},{maker:4},{crest:null},{makerLogo:null},{sponsor:null}]){
    const pack=fixture();
    Object.assign(pack.clubs.ARS,patch);
    assert.throws(()=>validateMarks(pack));
  }
});

test('T059 C132 compatibility accepts only the exact legacy set and never fabricates marks',async()=>{
  const pack=fixture();
  const original='BAR RMA ATM VIL ARS CHE LIV MCI MUN TOT NEW AVL BHA MIL INT JUV ROM NAP LAZ BAY BVB B04 PSG OM OL BEN SCP POR AJA PSV FEY GAL FEN FLA MIA NSR'.split(' ');
  const clubs=Object.fromEntries(original.map(id=>[id,pack.clubs[id]]));
  const legacy={...pack,clubs};
  const marks=await loadMarks(legacy,()=>({naturalWidth:128,naturalHeight:128,async decode(){}}));
  assert.deepEqual(new Set(marks.keys()),new Set(original));
  assert.equal(marks.has('RSO'),false);
  const {BAR,...partial}=clubs;
  assert.throws(()=>validateMarks({...pack,clubs:partial}));
  assert.throws(()=>validateMarks({...pack,clubs:{...partial,RSO:pack.clubs.RSO}}));
  assert.throws(()=>validateMarks({...pack,clubs:{...clubs,RSO:pack.clubs.RSO}}));
  assert.throws(()=>validateMarks({...pack,clubs:{...clubs,BAR:{...BAR,crest:null}}}));
});

test('T059 decode one shared atlas for 59 clubs and reject incompatible bitmaps',async()=>{
  const pack=fixture();
  let created=0,decoded=0;
  const atlas={naturalWidth:128,naturalHeight:128,async decode(){
    assert.equal(this.src,pack.image);
    decoded++;
  }};
  const marks=await loadMarks(pack,()=>{created++;return atlas;});
  assert.deepEqual([created,decoded,marks.size],[1,1,59]);
  for(const {id} of clubKits){
    assert.equal(marks.get(id).atlas,atlas);
    assert.deepEqual(marks.get(id).crest,pack.clubs[id].crest);
    assert.ok(!('atlas' in pack.clubs[id]));
  }
  for(const patch of [{naturalHeight:129},{naturalWidth:127}]){
    await assert.rejects(loadMarks(pack,()=>({...atlas,...patch})),/Wrong kit sheet size/);
  }
  await assert.rejects(loadMarks(pack,()=>({async decode(){throw Error('broken');}})),/broken/);
});

function context(){
  const images=[],clears=[],fills=[];
  return {
    images,clears,fills,
    clearRect(...args){clears.push(args);},fillRect(...args){fills.push(args);},
    save(){},restore(){},translate(){},scale(){},rotate(){},clip(){},rect(){},
    beginPath(){},closePath(){},moveTo(){},lineTo(){},quadraticCurveTo(){},fill(){},
    drawImage(atlas,sx,sy,sw,sh,x,y,w,h){
      assert.ok(w>0&&h>0);
      assert.ok(Math.abs(w*sh-h*sw)<1e-6);
      images.push({atlas,src:[sx,sy,sw,sh],x:x+w/2,y:y+h/2,w,h});
    }
  };
}

test('T059 logos fit tall and wide boxes without stretching or shifting the centre',()=>{
  const art={atlas:{},...fixture().clubs.ARS},g=context();
  drawMark(g,art,'crest',42,70,100,48);
  drawMark(g,art,'sponsor',67,120,80,40);
  drawMark(g,art,'unknown',0,0,50,40);
  drawMark(g,null,'sponsor',0,0,50,40);
  assert.deepEqual(g.images,[
    {atlas:art.atlas,src:art.crest,x:42,y:70,w:32,h:48},
    {atlas:art.atlas,src:art.sponsor,x:67,y:120,w:80,h:20}
  ]);
});

test('T059 shirt layouts distinguish stacked, centred and two-sided chest marks',()=>{
  const {clubs}=fixture();
  for(const {id} of clubKits){
    const g=context(),art={...clubs[id],atlas:{}};
    chestPrint(g,id,art);
    const [badge,maker,sponsor]=g.images;
    assert.deepEqual(g.images.map(i=>i.src),[art.badge??art.crest,art.makerLogo,art.sponsor],id);
    assert.equal(sponsor.x,0,id);
    assert.ok(sponsor.y-sponsor.h/2>=Math.max(badge.y+badge.h/2,maker.y+maker.h/2),id);
    if(id==='TOT'||id==='OL'||id==='URA'){
      assert.equal(badge.x,0,id);
      assert.equal(maker.x,0,id);
      const [upper,lower]=id==='OL'?[maker,badge]:[badge,maker];
      assert.ok(upper.y+upper.h/2<=lower.y-lower.h/2,id);
    }else if(id==='SAO'){
      assert.equal(badge.x,0,id);
      assert.ok(maker.x+maker.w/2<=badge.x-badge.w/2,id);
    }else{
      assert.ok(badge.x>0,id);
      if(id==='PSV')assert.equal(maker.x,0);
      else assert.ok(maker.x<0,id);
    }
  }
});

test('T059 switching to plain kits clears previous chest, shorts, back and sleeve prints',async()=>{
  const marks=await loadMarks(fixture(),()=>({naturalWidth:128,naturalHeight:128,async decode(){}}));
  const g=context(),canvas={getContext:()=>g};
  const print=kit=>printUniform(canvas,{kit,shirtName:'',number:null},marks.get(kit.id));
  const art=marks.get('ARS');
  print(clubKits.find(k=>k.id==='ARS'));
  assert.deepEqual(g.images.map(i=>i.src),[art.badge,art.makerLogo,art.sponsor,art.back,art.crest,art.sleeve]);
  g.images.length=0;
  for(const kit of solidKits){
    assert.equal(marks.has(kit.id),false);
    print(kit);
    assert.equal(g.images.length,0);
  }
  assert.equal(g.clears.length,1+solidKits.length);
  for(const clear of g.clears)assert.deepEqual(clear,[0,0,sheetSize,sheetSize]);
});

test('T059 same card lettering and numbers reach the rear and shorts on all kit layouts',()=>{
  const previous=globalThis.Path2D;
  globalThis.Path2D=class{constructor(path){this.path=path;}};
  try{
    for(const kit of [...clubKits,...solidKits]){
      const g=context(),canvas={getContext:()=>g},letters=[],digits=[];
      let panel=null;
      Object.assign(g,{
        translate(x,y){if(x===768&&y===0)panel='rear';if(x===256&&y===640)panel='shorts';},
        createLinearGradient:()=>({addColorStop(){}}),
        measureText:()=>({width:32}),strokeText(){},stroke(){},
        fillText(s){assert.equal(panel,'rear');letters.push(s);},
        fill(path){if(path instanceof Path2D)digits.push([panel,path.path]);}
      });
      printUniform(canvas,{kit,shirtName:'Á. PARK',number:27});
      assert.equal(letters.join(''),'Á. PARK',kit.id);
      assert.deepEqual(digits.map(([where])=>where),['rear','rear','shorts','shorts']);
      assert.notEqual(digits[0][1],digits[1][1]);
      assert.deepEqual(digits.slice(0,2).map(d=>d[1]),digits.slice(2).map(d=>d[1]));
      letters.length=digits.length=0;
      printUniform(canvas,{kit,shirtName:'RÍOS',number:null});
      assert.equal(letters.join(''),'RÍOS');
      assert.equal(digits.length,0);
    }
  }finally{
    if(previous===undefined)delete globalThis.Path2D;
    else globalThis.Path2D=previous;
  }
});
