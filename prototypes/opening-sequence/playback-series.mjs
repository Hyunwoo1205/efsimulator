// The dedicated series is opt-in. Ordinary plays keep their own first + recent
// history. No timer is left running between rounds or while the page is hidden.
const target=21;
const temp=v=>['cool','warm','hot'].includes(v)?v:'unknown';
const label={high:'고화질',balanced:'균형',low:'절전'};
export function createSeries(doc,{condition,begin,pause,save}){
  const $=id=>doc.getElementById(id);
  const start=$('repeatStart'),stop=$('repeatPause'),before=$('heatStart'),after=$('heatEnd');
  const records=[];
  let status='idle',interruptions=0,key=null,note='',heatStart='unknown';
  function show(){
    const n=records.length,busy=status==='running',done=status==='complete',failed=status==='failed';
    start.disabled=busy||done||failed;
    start.textContent=done?'측정 완료':busy?'측정 중':status==='paused'?'이어서 측정':'21회 측정 시작';
    stop.hidden=!busy;
    $('repeatClear').disabled=busy||status==='idle';
    $('repeatSave').disabled=!n;
    before.disabled=status!=='idle';
    after.disabled=!n||busy;
    $('repeatCount').textContent=n+' / '+target;
    $('repeatProgress').value=n;
    $('repeatState').textContent=note||(busy?(n+1)+'회차 재생 중 · 중단 '+interruptions+'회':
      done?'측정 완료 · 종료 후 발열을 선택하고 기록을 저장하세요.':
      '혼합 10장 · 첫 재생 1회와 다시 보기 20회 · 약 6분 40초');
    const last=records.at(-1);
    $('repeatSummary').textContent=last?'첫 회 '+records[0].overall.p95.toFixed(1)+' ms · 최근 '+
      last.overall.p95.toFixed(1)+' ms ('+label[last.level]+') · 목표 이내 '+
      records.filter(r=>r.overall.p95<=1000/30+1e-6).length+'회':'';
  }
  function reset(){
    if(status==='running')return;
    status='idle';key=null;interruptions=0;note='';records.length=0;
    heatStart=before.value=after.value='unknown';
    show();
  }
  function interrupt(message='진행 중인 회차를 제외했습니다. 같은 조건에서 이어서 측정할 수 있습니다.'){
    if(status!=='running')return;
    status='paused';interruptions++;note=message;show();
  }
  function fail(){
    if(status==='complete')return;
    interrupt();
    status='failed';note='3D 재생을 중지했습니다. 완료한 회차의 기록은 저장할 수 있습니다.';show();
  }
  function finish(row){
    if(status!=='running')return false;
    if(!row||row.overall.count<30||!Number.isFinite(row.overall.p95)){
      interrupt('측정한 프레임 간격이 30개 미만입니다. 이번 회차는 제외했습니다.');
      return false;
    }
    records.push(row);
    if(records.length===target)status='complete';
    show();
    return status==='running';
  }
  function report(){
    return {target,status,interruptions,heatStart,heatEnd:temp(after.value),records:records.slice()};
  }
  start.onclick=()=>{
    if(status!=='idle'&&status!=='paused')return;
    const state=condition();
    if(state.error){note=state.error;show();return;}
    if(key!==null&&key!==state.key){
      note='화면 크기·화면비·무대와 그래픽 설정을 이전과 같게 맞추거나 반복 기록을 초기화하세요.';
      show();return;
    }
    if(status==='idle'){key=state.key;heatStart=temp(before.value);}
    status='running';note='';after.value='unknown';show();
    begin();
  };
  stop.onclick=()=>{if(status==='running'){interrupt();pause();}};
  $('repeatClear').onclick=reset;
  $('repeatSave').onclick=()=>{if(records.length)save();};
  $('repeatPanel').hidden=false;
  show();
  return {interrupt,finish,fail,reset,report,
    get running(){return status==='running';},
    get round(){return records.length+1;},
    get advance(){return status==='running'&&records.length+1<target;}
  };
}
