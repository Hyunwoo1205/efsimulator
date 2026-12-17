import { createCostSummary } from './render-cost.mjs';
import { createMeter } from './playback-metrics.mjs';
import { createSeries } from './playback-series.mjs';
import { drawingSize, createAdaptiveQuality } from './playback-quality.mjs';

const labels={high:'고화질',balanced:'균형',low:'절전'};
const modes={single:'단일',mixed:'혼합 10장',special:'도르트문트 10장',trend:'POTW 10장',standard:'일반 10장'};
const ms=n=>n==null?'—':n.toFixed(1)+' ms';
const dimensions=({w,h})=>w+' × '+h;

export function createPlaybackPanel(doc,{now,resources,repaint}){
  const $=id=>doc.getElementById(id);
  const select=$('quality'),save=$('saveStats'),clear=$('clearStats');
  const adaptive=createAdaptiveQuality();
  let level='high',next='high',active=null,first=null,serial=0,readyMs=null;
  let playback=null;
  const history=[];
  let startup=null,series=null,assets=null,previousRaster=null;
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
  function breakdown(id,values){
    for(const name of ['model','webgl','copy','post']){
      const cell=$(id+name);
      cell.textContent=ms(values?.[name]);
    }
  }
  function present(row){
    const cost=row?.renderCost;
    for(const stat of ['mean','p95']){
      const times={};
      if(cost)for(const [key,value] of Object.entries(cost.timing))times[key]=value[stat];
      breakdown(stat,times);
    }
    $('workCounts').textContent=cost?
      '재생 중 요청 '+cost.requests+'회 · 다시 그린 화면 '+cost.drawn+'회 · 재사용 '+cost.reused+'회'+
      ' · WebGL 그리기 명령 '+cost.totals.calls.toLocaleString('ko-KR')+'회 · 캔버스 복사 '+cost.totals.copies+'회'+
      ' · 재생 화면 크기 변경 '+row.bufferChanges+'회':'';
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
    playback=null;
    if(!active)return;
    active=null;
    series?.interrupt();
    message('측정 제외 · 처음부터 1배속으로 다시 재생하세요.');
    status();
  }
  function begin({start,speed,view,mode,aspect,stage}){
    cancel();
    if(view==='film'&&speed===1&&mode)playback={mode,key:null};
    if(start===0&&speed===1&&view==='film'&&mode){
      const modeLabel=modes[mode]??'10장';
      const data={mode,modeLabel,aspect,stage,setting:select.value,level,bufferChanges:0};
      active={data,cost:createCostSummary(),meter:createMeter({wide:aspect==='wide'}),at:now()};
      message('측정 중 · 재생이 끝나면 기록합니다.');
    }else message('측정 제외 · 개봉 연출을 처음부터 1배속으로 재생하세요.');
    status();
  }
  function size(width,ratio,dpr,running,scrub,mode=playback?.mode){
    if(select.value==='auto'){
      const key=mode?adaptive.key(mode,ratio,width,dpr):null;
      if(running&&playback){
        if(playback.key&&playback.key!==key)cancel();
        else playback.key=key;
      }
      const preferred=adaptive.levelFor(key);
      const shown=running&&playback&&!scrub?preferred:'high';
      if(level!==shown||next!==preferred){
        level=shown;next=preferred;
        status();
      }
    }
    const size=drawingSize(width,ratio,dpr,running,scrub,level);
    if(active&&running){
      const previous=active.data.size;
      if(previous&&(previous.w!==size.w||previous.h!==size.h))cancel();
      else if(!previous){
        active.data.size=size;
        active.data.level=level;
        active.key=playback?.key;
      }
    }
    const key=dimensions(size);
    // Count output-size transitions, including the change from the prior
    // still. This is not a count of GPU allocations or CSS layout changes.
    if(active&&running&&previousRaster!==null&&previousRaster!==key)active.data.bufferChanges++;
    previousRaster=key;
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
    const {meter,data,cost,key}=active;
    const summary=meter.report();
    if(series?.running&&summary.overall.count<30){
      active=null;playback=null;
      message('측정 제외 · 프레임 간격이 30개 미만입니다.');
      status();
      return;
    }
    if(!data.size||!summary.overall.count){cancel();return;}
    active=null;
    const record={number:++serial,...data,...summary,renderCost:cost.report(),resources:resources()};
    if(!first)first=record;
    history.push(record);
    if(history.length>20)history.shift();
    playback=null;
    if(select.value==='auto')next=adaptive.finish(key,record.level,record.overall);
    present(record);
    const slow=record.overall.p95>1000/30+1e-6;
    const notice=next!==record.level?'같은 조건에서 다음 재생은 '+labels[next]+'로 시작합니다.':
      slow?'목표 간격 초과 · 그래픽 설정을 확인하세요.':'측정 완료 · 목표 간격 이내';
    const missed=record.mode!=='standard'&&!record.fadeFrames;
    message(notice+(missed?' · 카드 전환 중간 프레임 없음':''));
    status();
    return record;
  }
  function report(){
    return {version:1,readyMs,startup,total:serial,first,recent:history.slice(),
      ...(assets?{assets:{...assets}}:{}),
      ...(series?{series:series.report()}:{})};
  }
  clear.onclick=()=>{
    if(active)return;
    serial=0;history.length=0;first=null;
    adaptive.clear();series?.reset();
    if(select.value==='auto')level=next='high';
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
    adaptive.clear();
    level=next=select.value==='auto'?'high':select.value;
    status();repaint();
  };
  const panel={
    begin,cancel,complete,size,sample,report,
    attachSeries(hooks){
      series=createSeries(doc,{...hooks,save:save.onclick});
      return series;
    },
    record(frame){active?.cost.sample(frame);},
    ready(elapsed,setup,firstDraw,source){
      // Include only scene-file counters. Never export addresses or card data.
      if(source?.mode==='web'){
        const {total,hits,loaded,stored,repairs,bytes}=source;
        assets={mode:'web',total,hits,loaded,stored,repairs,bytes};
      }else assets=source?.mode==='inline'?{mode:'inline'}:null;
      startup=setup&&firstDraw?{...setup,firstDraw}:null;
      breakdown('init',firstDraw);
      $('setupTime').textContent=startup?
        '초기 준비 · 그래픽 환경 '+ms(setup.contextMs)+' · 경기장과 표식 불러오기 '+ms(setup.assetsMs)+
        ' · 장면 구성 '+ms(setup.sceneMs):'';
      readyMs=elapsed;
      $('prepareTime').textContent=ms(readyMs);
      $('performancePanel').hidden=false;
    }
  };
  status();present(null);
  return panel;
}
