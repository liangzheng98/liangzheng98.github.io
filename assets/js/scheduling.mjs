// All times are in the same unit. Machine indices in the instance start at 1.
export function generate({jobs, machines, operations, choices, duration, arrivals, seed}) {
  const random = n => {
    seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * n);
  };
  function sample(n) {
    const pool = Array.from({length:machines}, (_,i)=>i+1);
    return Array.from({length:n},()=>pool.splice(random(pool.length),1)[0]);
  }
  const instance = {machines, jobs:[]};
  for(let i=0;i<jobs;i++) {
    const release = i ? random(arrivals+1) : 0;
    const route = [];
    let cycle = [];
    for(let k=0;k<operations;k++) {
      if (!cycle.length && choices===1) cycle = sample(machines);
      const candidates = choices===1 ? [cycle.pop()] : sample(choices);
      route.push(candidates.map(machine=>({machine,time:1+random(duration)})));
    }
    const due = release + Math.ceil(1.5 * work(route));
    instance.jobs.push({release,due,route});
  }
  return instance;
}

function work(route) {
  return route.reduce((sum,op)=>sum+Math.min(...op.map(x=>x.time)),0);
}

export function validInstance(data) {
  const integer = (v,max,min=1)=>Number.isInteger(v) && v>=min && v<=max;
  const array = (v,max)=>Array.isArray(v) && v.length && v.length<=max;
  return integer(data?.machines,20) && array(data.jobs,50) && data.jobs.every(j=>
    integer(j?.release,1000000,0) && integer(j.due,100000000,j.release) &&
    array(j.route,20) && j.route.every(op=>array(op,data.machines) &&
      op.every(x=>integer(x?.machine,data.machines) && integer(x.time,100000)) &&
      new Set(op.map(x=>x.machine)).size===op.length));
}

export const rules = {
  FIFO: j=>j.ready, SPT: (j,t)=>t, LPT: (j,t)=>-t, EDD: j=>j.due,
  MWKR: j=>-j.left, MOR: j=>j.k-j.route.length, CR: (j,t,now)=>(j.due-now)/j.left
};

// Non-delay dispatch. Choose the shortest idle alternative for each ready job,
// then rank jobs by rule, breaking ties by ready time and job number.
export function schedule(instance, rule) {
  const jobs = instance.jobs.map((j,i)=>({...j,i,k:0,ready:j.release,left:work(j.route)}));
  const free = Array(instance.machines+1).fill(0), bars=[];
  let now=0, remaining=jobs.length;
  while(remaining) {
    let best, next=Infinity;
    for(const j of jobs) {
      if(j.k===j.route.length) continue;
      let pick;
      for(const x of j.route[j.k]) {
        const earliest=Math.max(j.ready,free[x.machine]);
        if(earliest>now) { next=Math.min(next,earliest); continue; }
        if(!pick || x.time<pick.time || (x.time===pick.time && x.machine<pick.machine)) pick=x;
      }
      if(!pick) continue;
      const priority=rules[rule](j,pick.time,now);
      if(!best || priority<best.priority || (priority===best.priority && j.ready<best.j.ready))
        best={j,pick,priority};
    }
    if(!best) { now=next; continue; }
    const {j,pick}=best;
    j.left-=Math.min(...j.route[j.k].map(x=>x.time));
    j.ready=free[pick.machine]=now+pick.time;
    bars.push({job:'J'+(j.i+1),op:++j.k,machine:'M'+pick.machine,start:now,end:j.ready});
    if(j.k===j.route.length) remaining--;
  }
  const makespan=Math.max(...free);
  const tardiness=jobs.reduce((sum,j)=>sum+Math.max(0,j.ready-j.due),0);
  const utilization=bars.reduce((sum,b)=>sum+b.end-b.start,0)/(makespan*instance.machines);
  return {bars,makespan,tardiness,utilization};
}

export function parseBars(text) {
  const raw=text.trim();
  let rows;
  if(raw.startsWith('[')) rows=JSON.parse(raw);
  else {
    const [head,...lines]=raw.split(/\r?\n/);
    const fields=head.split(',').map(x=>x.trim().toLowerCase());
    if(!['job','machine','start','end'].every(k=>fields.includes(k))) throw Error('header');
    rows=lines.filter(l=>l.trim()).map(l=>{
      const cells=l.split(',').map(x=>x.trim());
      if(cells.length!==fields.length) throw Error('columns');
      return Object.fromEntries(fields.map((k,i)=>[k,cells[i]]));
    });
  }
  if(!rows.length || rows.length>1000) throw Error('size');
  const validName=v=>/^[\p{L}\p{N}_][\p{L}\p{N}_. -]{0,23}$/u.test(v);
  const numeric=v=>typeof v==='number' || (typeof v==='string' && /^\d+(\.\d+)?$/.test(v));
  const bars=rows.map(b=>{
    const job=String(b.job??''),machine=String(b.machine??''),op=String(b.op??'');
    if(!validName(job)||!validName(machine)||(op&&!validName(op))||!numeric(b.start)||!numeric(b.end)||
       !(+b.start>=0 && +b.end>+b.start && +b.end<=1e9)) throw Error('data');
    return {job,machine,op,start:+b.start,end:+b.end};
  }).sort((a,b)=>a.start-b.start);
  for(const key of ['machine','job']) {
    const end=new Map();
    for(const b of bars) {
      if(end.get(b[key])>b.start) throw Error('overlap:'+b[key]);
      end.set(b[key],b.end);
    }
    if(end.size>100) throw Error('size');
  }
  return bars;
}

export function csv(bars) {
  return ['job,machine,start,end,op',...bars.map(b=>[b.job,b.machine,b.start,b.end,b.op].join(','))].join('\n');
}
