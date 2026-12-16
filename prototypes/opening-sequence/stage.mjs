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
