import { createMeter } from './playback-metrics.mjs';
import { drawingSize, nextLevel } from './playback-quality.mjs';

const labels={high:'고화질',balanced:'균형',low:'절전'};
const modes={single:'단일',mixed:'혼합 10장',special:'도르트문트 10장',trend:'POTW 10장',standard:'일반 10장'};
const ms=n=>n==null?'—':n.toFixed(1)+' ms';
const dimensions=({w,h})=>w+' × '+h;

export function createPlaybackPanel(doc,{coarse,now,resources,repaint}){
  const $=id=>doc.getElementById(id);
  const select=$('quality'),save=$('saveStats'),clear=$('clearStats');
  const initial=coarse?'balanced':'high';
  let level=initial,next=initial,active=null,first=null,serial=0,readyMs=null;
  const history=[];
  select.value='auto';

  function message(text){$('meterState').textContent=text;}
  function status(){
    const automatic=select.value==='auto';
    const note=automatic&&next!==level?' → 다음 재생 '+labels[next]:'';
    $('qualityInfo').textContent=(automatic?'자동 · ':'')+labels[level]+note;
    $('measurementCount').textContent=serial+'회 완료';
    clear.disabled=!!active||!serial;
    save.disabled=!history.length;
  }
  function present(row){
    const firstRun=first?.overall.p95;
    $('firstP95').textContent=ms(firstRun);
    $('lastP95').textContent=ms(row?.overall.p95);
    $('longest').textContent=ms(row?.overall.max);
    $('volleyP95').textContent=ms(row?.volley.p95);
    $('revealGap').textContent=ms(row?.reveal.max);
    $('fadeCount').textContent=row&&row.mode!=='standard'?row.fadeFrames+'회':'—';
    $('lastRun').textContent=row?
      row.number+'회차 · '+row.modeLabel+' · '+labels[row.level]+' · '+dimensions(row.size)+
      ' · 50 ms 초과 '+row.overall.over50+'회':'완주한 재생 기록이 없습니다.';
    $('firstRun').textContent=first?
      '첫 완주 · '+first.modeLabel+' · '+labels[first.level]+' · '+dimensions(first.size):'';
  }
  function cancel(){
    if(!active)return;
    active=null;
    message('측정 제외 · 처음부터 1배속으로 다시 재생하세요.');
    status();
  }
  function begin({start,speed,view,mode,aspect,stage}){
    cancel();
    if(select.value==='auto'&&start===0)level=next;
    if(start===0&&speed===1&&view==='film'&&mode){
      const modeLabel=modes[mode]??'10장';
      const data={mode,modeLabel,aspect,stage,setting:select.value,level};
      active={data,meter:createMeter({wide:aspect==='wide'}),at:now()};
      message('측정 중 · 재생이 끝나면 기록합니다.');
    }else message('측정 제외 · 개봉 연출을 처음부터 1배속으로 재생하세요.');
    status();
  }
  function size(width,ratio,dpr,running,scrub){
    const size=drawingSize(width,ratio,dpr,running,scrub,level);
    if(active&&running){
      const previous=active.data.size;
      if(previous&&(previous.w!==size.w||previous.h!==size.h))cancel();
      else if(!previous)active.data.size=size;
    }
    const key=dimensions(size);
    if($('raster').textContent!==key)$('raster').textContent=key;
    return size;
  }
  function sample(timestamp,seconds){
    if(!active)return;
    if(active.data.firstCallbackMs==null)active.data.firstCallbackMs=now()-active.at;
    active.meter.sample(timestamp,seconds);
  }
  function complete(){
    if(!active)return;
    const {meter,data}=active;
    const summary=meter.report();
    if(!data.size||!summary.overall.count){cancel();return;}
    active=null;
    const record={number:++serial,...data,...summary,resources:resources()};
    if(!first)first=record;
    history.push(record);
    if(history.length>20)history.shift();
    if(select.value==='auto')next=nextLevel(level,record.overall);
    present(record);
    const slow=record.overall.p95>1000/30+1e-6;
    const notice=next!==level?'다음 재생부터 '+labels[next]+' 화질을 적용합니다.':
      slow?'목표 간격 초과 · 그래픽 설정을 확인하세요.':'측정 완료 · 목표 간격 이내';
    const missed=record.mode!=='standard'&&!record.fadeFrames;
    message(notice+(missed?' · 카드 전환 중간 프레임 없음':''));
    status();
  }
  function report(){
    return {version:1,readyMs,total:serial,first,recent:history.slice()};
  }
  clear.onclick=()=>{
    if(active)return;
    serial=0;history.length=0;first=null;
    if(select.value==='auto')level=next=initial;
    present(null);message('기록을 지웠습니다.');status();repaint();
  };
  save.onclick=()=>{
    if(!history.length)return;
    const file=new Blob([JSON.stringify(report(),null,2)],{type:'application/json'});
    const link=doc.createElement('a'),url=URL.createObjectURL(file);
    link.href=url;link.download='StudioXI-performance.json';
    doc.body.append(link);
    try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  };
  select.onchange=()=>{
    cancel();
    level=next=select.value==='auto'?initial:select.value;
    status();repaint();
  };
  const panel={
    begin,cancel,complete,size,sample,report,
    ready(elapsed){
      readyMs=elapsed;
      $('prepareTime').textContent=ms(readyMs);
      $('performancePanel').hidden=false;
    }
  };
  status();present(null);
  return panel;
}
