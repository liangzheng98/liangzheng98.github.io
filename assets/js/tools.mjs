import {generate,schedule,validInstance,parseBars,csv,rules} from './scheduling.mjs';
import {gantt} from './gantt.mjs';
const $=id=>document.getElementById(id);
const zh=document.documentElement.lang==='zh-CN', t=(cn,en)=>zh?cn:en;
const form=$('settings'), f=form.elements, clock=$('clock'), rule=$('rule');
const labels={
  FIFO:t('先到先服务','First in, first out'), SPT:t('最短加工时间','Shortest processing time'),
  LPT:t('最长加工时间','Longest processing time'), EDD:t('最早交期','Earliest due date'),
  MWKR:t('剩余工作量最多','Most work remaining'), MOR:t('剩余工序最多','Most operations remaining'),
  CR:t('最小临界比','Critical ratio')
};
for(const key of Object.keys(rules)) rule.add(new Option(key+' · '+labels[key],key));
rule.value='SPT';
const initial={jobs:6,machines:4,operations:4,choices:2,duration:12,arrivals:0,seed:42};
const demo=generate(initial);
let base=demo, instance=demo, chartBars=schedule(demo,'SPT').bars;
const motion=window.siteMotion;
let mode,results,graphic,frame,previous,simTime,source={};
const sourceLabel=()=>source.file || (source.kind ? source.kind+t(' · 种子 ',' · Seed ')+source.seed : t('示例','Example'));
const error=message=>$('error').textContent=message;
const summary=v=>v.jobs.length+t(' 个工件',' jobs')+' · '+v.machines+t(' 台机器',' machines')+' · '+v.jobs.reduce((n,j)=>n+j.route.length,0)+t(' 道工序',' operations');
function setBase(data) {
  base=instance=data;
  results=simTime=null;
  const body=$('route');
  body.replaceChildren();
  data.jobs.forEach((j,i)=>{
    const tr=body.insertRow();
    for(const v of ['J'+(i+1),j.release,j.due,j.route.map(op=>op.map(x=>'M'+x.machine+'×'+x.time).join('/')).join(' → ')])
      tr.insertCell().textContent=v;
  });
  $('caption').textContent=sourceLabel()+' · '+summary(base);
  if(mode==='playground') compare();
  error('');
}
function choices(){
  f.choices.disabled=f.kind.value==='JSP';
  f.choices.max=f.machines.value;
  if(+f.choices.value>+f.machines.value && +f.machines.value>0) f.choices.value=f.machines.value;
}
f.kind.onchange=f.machines.oninput=choices;
form.onsubmit=e=>{
  e.preventDefault();
  const args=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,Number(v)]));
  if(f.choices.disabled) args.choices=1;
  source={kind:f.kind.value,seed:args.seed};
  setBase(generate(args));
};
$('random').onclick=()=>{
  f.seed.value=crypto.getRandomValues(new Uint32Array(1))[0];
  form.requestSubmit();
};
function compare(){
  results={};
  $('metrics').replaceChildren();
  for(const key of Object.keys(rules)){
    const r=results[key]=schedule(instance,key);
    const tr=$('metrics').insertRow();
    tr.dataset.rule=key;
    const button=document.createElement('button');
    button.textContent=key+' · '+labels[key];
    button.onclick=()=>{
      rule.value=key;
      rule.onchange();
      motion.scrollToSection($('playgroundPanel'));
    };
    tr.insertCell().append(button);
    for(const v of [r.makespan,r.tardiness,(100*r.utilization).toFixed(1)+'%']) tr.insertCell().textContent=v;
  }
  $('case').textContent=sourceLabel()+' · '+summary(instance)+(instance===base?'':t(' · 紧急件到达时刻 ',' · Urgent release ')+instance.jobs.at(-1).release);
  $('urgent').disabled=instance!==base || instance.jobs.length>=50;
  $('restore').disabled=instance===base;
}
function stop(){
  cancelAnimationFrame(frame);
  frame=0;
  $('play').textContent=t('播放','Play');
}
function seek(value){
  const {start,width,max}=graphic;
  const time=Math.max(0,Math.min(max,Math.round(value)));
  simTime=clock.value=time;
  $('time').textContent=time+' / '+max;
  $('progress').firstElementChild.setAttribute('width',width*time/max);
  $('cursor').setAttribute('transform','translate('+(start+width*time/max)+' 0)');
  $('cursor').style.display=time===max?'none':'inline';
}
function tick(now){
  const step=(now-previous)*graphic.max*(+$('speed').value)/12000;
  previous=now;
  elapsed+=step;
  seek(elapsed);
  if(elapsed>=graphic.max) stop(); else frame=requestAnimationFrame(tick);
}
let elapsed=0;
$('play').onclick=()=>{
  if(frame) return stop();
  elapsed=+clock.value===graphic.max ? 0 : +clock.value;
  previous=performance.now();
  $('play').textContent=t('暂停','Pause');
  frame=requestAnimationFrame(tick);
};
clock.oninput=()=>{stop();seek(+clock.value);};
$('rewind').onclick=()=>{stop();seek(0);};
function addUrgent(release){
  const route=base.jobs[0].route;
  const due=release+route.reduce((n,op)=>n+Math.min(...op.map(x=>x.time)),0);
  instance={...base,jobs:[...base.jobs,{release,due,route}]};
}
$('urgent').onclick=()=>{
  simTime=+clock.value===graphic.max ? Math.floor(graphic.max/2) : +clock.value;
  addUrgent(simTime);
  compare(); draw(); $('play').click();
};
$('restore').onclick=()=>{instance=base;simTime=null;compare();draw();};
function draw(){
  stop();
  const sim=mode==='playground';
  const bars=sim ? results[rule.value].bars : chartBars;
  graphic=gantt(bars,sim?'machine':$('axis').value,sim?0:$('palette').selectedIndex,sim?instance.machines:0,zh);
  $('plot').innerHTML=graphic.svg;
  $('chartTitle').textContent=sim?rule.value+t(' 调度甘特图',' schedule'):t('调度甘特图','Gantt chart');
  $('summary').textContent=bars.length+t(' 道工序',' operations')+' · '+t('最大完工时间 ','Makespan ')+graphic.max;
  if(sim){
    clock.max=graphic.max;
    seek(simTime ?? graphic.max);
    for(const tr of $('metrics').rows) tr.classList.toggle('active',tr.dataset.rule===rule.value);
  } else $('cursor').remove();
}
rule.onchange=()=>{
  simTime=null;
  draw();
  motion.enter($('plot'),false);
};
$('axis').onchange=$('palette').onchange=()=>{draw();motion.enter($('plot'),false);};
const tabs=['gantt','playground','generator'];
const tabBar=document.querySelector('.tabs');
function offsetFor(y){
  const limit=scrollY+tabBar.getBoundingClientRect().top-document.querySelector('header').offsetHeight;
  return Math.max(0,Math.ceil(Math.min(y,limit)));
}
function reserveTabs(){
  document.body.style.setProperty('--tab-offset',(history.state?.tabOffset || 0)+'px');
}
function switchTool(){
  const target=location.hash.slice(1);
  if(target && !tabs.includes(target) && mode) return;
  const next=tabs.includes(target)?target:'gantt';
  if(next===mode) return;
  const changing=!!mode;
  reserveTabs();
  stop();error('');
  mode=next;
  for(const k of tabs) $(k+'Panel').hidden=mode!==k;
  motion.mark(tabBar.querySelector('a[href="#'+mode+'"]'),'page');
  $('figure').hidden=mode==='generator';
  $('exports').hidden=mode!=='gantt';
  $('comparison').hidden=mode!=='playground';
  $('language').hash=mode;
  if(mode==='playground' && !results) compare();
  if(mode!=='generator') draw();
  if(changing){
    for(const id of [mode+'Panel','figure','comparison']) motion.enter($(id));
  }
}
function selectTool(hash){
  if(hash!==location.hash) history.pushState({tabOffset:offsetFor(scrollY)},'',hash);
  switchTool();
  if(tabBar.getBoundingClientRect().top < document.querySelector('header').offsetHeight)
    tabBar.scrollIntoView({block:'start',behavior:'instant'});
}
motion.onRouteClick('.tabs a,#generatorPanel a[href="#playground"]',link=>{
  selectTool(link.hash);
  if(!tabBar.contains(link)) tabBar.querySelector('[aria-current]').focus({preventScroll:true});
});
window.addEventListener('popstate',switchTool);
window.addEventListener('hashchange',switchTool);
function showBars(bars){
  chartBars=bars;
  $('editor').hidden=true;
  $('raw').value=csv(bars);
  error('');
  if(mode==='gantt') {draw();motion.enter($('plot'),false);}
  else {
    selectTool('#gantt');
    tabBar.querySelector('[aria-current]').focus({preventScroll:true});
  }
}
$('transfer').onclick=()=>showBars(results[rule.value].bars);
$('example').onclick=()=>showBars(schedule(demo,'SPT').bars);
$('paste').onclick=()=>{
  $('editor').hidden=!$('editor').hidden;
  if(!$('editor').hidden){$('raw').value=csv(chartBars);$('raw').select();}
};
function apply(text){
  try {showBars(parseBars(text));}
  catch(e){
    error(e.message.startsWith('overlap:')? t('检测到工序重叠，请检查 ','Overlapping operations on ')+e.message.slice(8):
      t('请检查列名、工件和机器编号及起止时间。最多 1000 道工序、100 台机器、100 个工件。','Check fields, IDs and start/end times. Limit: 1,000 operations, 100 jobs and 100 machines.'));
  }
}
$('apply').onclick=()=>apply($('raw').value);
for(const [button,id] of [['upload','chartFile'],['import','instanceFile']]){
  $(button).onclick=()=>$(id).click();
  $(id).onchange=async()=>{
    const file=$(id).files[0];
    if(!file) return;
    $(id).value='';
    if(file.size>2000000) return error(t('文件不能超过 2 MB。','File exceeds 2 MB.'));
    try {
      const raw=await file.text();
      if(id==='chartFile') return apply(raw);
      const data=JSON.parse(raw);
      if(!validInstance(data)) throw Error('invalid');
      source={file:file.name};
      setBase(data); draw();
    } catch {error(t('无法读取，请使用算例生成器导出的 JSON。','Use a JSON file exported by Instance Generator.'));}
  };
}
function download(blob,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('json').onclick=()=>download(new Blob([JSON.stringify(base,null,2)],{type:'application/json'}),'instance.json');
$('csv').onclick=()=>download(new Blob(['\ufeff',csv(chartBars)],{type:'text/csv;charset=utf-8'}),'schedule.csv');
function svgBlob(){return new Blob([new XMLSerializer().serializeToString($('plot').firstElementChild)],{type:'image/svg+xml;charset=utf-8'});}
$('svg').onclick=()=>download(svgBlob(),'gantt.svg');
$('png').onclick=async()=>{
  const img=new Image(),canvas=document.createElement('canvas');
  img.src=URL.createObjectURL(svgBlob());
  try{
    await img.decode();
    canvas.width=img.naturalWidth*2; canvas.height=img.naturalHeight*2;
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve));
    download(blob,'gantt.png');
  }catch{error(t('PNG 导出失败，请改用 SVG。','PNG export failed. Try SVG.'));}
  finally{URL.revokeObjectURL(img.src);}
};
$('print').onclick=()=>window.print();
// Session-only working copy. A reload, a language switch or leaving the page pauses playback.
const stateKey='scheduling-lab-v2';
function saveSession(){
  stop();
  const fields=Object.fromEntries([...form.elements].filter(x=>x.name).map(x=>[x.name,x.value]));
  const state={
    base,source,chartBars,fields,rule:rule.value,simTime,
    urgentRelease:instance===base?null:instance.jobs.at(-1).release,
    speed:$('speed').value,axis:$('axis').value,palette:$('palette').selectedIndex,
    draft:$('editor').hidden?null:$('raw').value
  };
  try { sessionStorage.setItem(stateKey,JSON.stringify(state)); }
  catch {
    // An oversized paste should not roll the rest of the workspace back to an old example.
    try {
      sessionStorage.removeItem(stateKey);
      delete state.draft;
      sessionStorage.setItem(stateKey,JSON.stringify(state));
    } catch {}
  }
}
function restoreSession(){
  let state;
  try { state=JSON.parse(sessionStorage.getItem(stateKey)); } catch {}
  if(!state || !validInstance(state.base)) return;
  try { chartBars=parseBars(JSON.stringify(state.chartBars)); } catch {}
  for(const input of form.elements){
    const value=state.fields?.[input.name];
    if(input.name && typeof value==='string' && (input!==f.kind || ['JSP','FJSP'].includes(value))) input.value=value;
  }
  choices();
  if(Object.hasOwn(rules,state.rule)) rule.value=state.rule;
  if(['0.5','1','2','4'].includes(state.speed)) $('speed').value=state.speed;
  if(['job','machine'].includes(state.axis)) $('axis').value=state.axis;
  if([0,1,2].includes(state.palette)) $('palette').selectedIndex=state.palette;
  if(typeof state.draft==='string'){
    $('editor').hidden=false;
    $('raw').value=state.draft;
  }
  source=state.source || {};
  setBase(state.base);
  const release=state.urgentRelease;
  if(base.jobs.length<50 && Number.isSafeInteger(release) && release>=0 && release<=101000000) addUrgent(release);
  if(Number.isFinite(state.simTime)) simTime=state.simTime;
  return true;
}
window.addEventListener('pagehide',saveSession);
if(!restoreSession()) setBase(demo);
switchTool();
motion.keepPosition('.tabs, #settings, #caption, #generatorPanel .scroll, #playgroundPanel, #ganttPanel, #figure, #comparison',{
  reserve(y){
    history.replaceState({tabOffset:offsetFor(y)},'');
    reserveTabs();
  }
});
