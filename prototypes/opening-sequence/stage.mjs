import { grades } from '../opening-stage5/timeline.mjs';
import { playerGrade } from '../../services/efsimulator-app/lib/catalog-order.mjs';

const types=Object.keys(grades).filter(key=>key!=='unknown').map(Number)
  .sort((a,b)=>playerGrade({playerType:a}).rank-playerGrade({playerType:b}).rank);

// The override is local to the comparison controls. The card, shirt and
// final result always read the unmodified profile from the single run.
export function stageFor(profile,preview='auto'){
  if(preview==='unknown')return grades.unknown;
  if(types.includes(preview))return grades[preview];
  return types.includes(profile?.playerType)?grades[profile.playerType]:grades.unknown;
}

// The empty-stage shaders write display RGB directly. Preserve their original
// values for Standard and derive the blue lighting from the actual Trend card.
const rgb=hex=>hex.slice(1).match(/../g).map(pair=>parseInt(pair,16)/255);
const shade=(color,k)=>color.map(channel=>channel*k);
const standardLights={
  beam:[.12,.86,.68],flare:[.67,.89,1],
  grassA:[.016,.087,.084],grassB:[.021,.128,.105],distanceTint:[.016,.046,.067],
  ledBase:[.012,.092,.115],ledGlow:[.13,.77,.49],
  stars:[1,1,1],halos:[.66,.88,1]
};
const blue=rgb(grades[3].warm),cyan=rgb(grades[3].accent),navy=rgb(grades[3].ink);
const trendLights={
  beam:blue,flare:cyan,
  grassA:shade(navy,.21),grassB:shade(navy,.31),distanceTint:shade(navy,.16),
  ledBase:shade(navy,.32),ledGlow:blue,stars:cyan,halos:cyan
};

// The floor and stadium retain their original materials when replaying
// different grades. Change uniform values only on a palette transition.
export function stageTints(...keys){
  const uniforms=Object.fromEntries(keys.map(key=>[key,{value:standardLights[key]}]));
  let current=standardLights;
  function select(trend){
    const next=trend===true?trendLights:standardLights;
    if(current===next)return;
    for(const key of keys)uniforms[key].value=next[key];
    current=next;
  }
  return {uniforms,select};
}

export function createStagePicker(dom,onChange){
  const group=dom.getElementById('stageOptions'),buttons=new Map();
  let selected='auto';
  function select(value){
    selected=value;
    for(const [key,button] of buttons)button.setAttribute('aria-pressed',String(value===key));
    dom.getElementById('stageNote').textContent=value==='auto'?'카드 등급에 맞춰 표시':'무대만 변경 · 카드 등급 유지';
  }
  for(const key of ['auto',...types,'unknown']){
    const button=dom.createElement('button');
    button.type='button';
    button.dataset.stage=String(key);
    button.textContent=key==='auto'?'자동':key==='unknown'?'미분류':grades[key].name;
    button.style.setProperty('--stage',grades[key]?.accent??'#edf8f5');
    button.onclick=()=>{
      if(selected===key)return;
      select(key);
      onChange();
    };
    group.append(button);
    buttons.set(key,button);
  }
  select('auto');
  return {
    get value(){return selected;},
    reset(){select('auto');}
  };
}
