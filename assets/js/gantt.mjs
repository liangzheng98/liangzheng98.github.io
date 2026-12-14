const palettes = [
  ['#275abc','#078579','#b95a24','#704dae','#b43e63','#1f789d','#637631','#9c533f','#475792','#8d477e'],
  ['#183d77','#027878','#416bbd','#426288','#08799e','#45539e','#31766b','#384873'],
  ['#28303b','#687383','#444952','#181d28','#575e66','#38383b']
];
const esc = v => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function gantt(bars,axis,palette,machines,zh) {
  const other=axis==='job'?'machine':'job';
  const ids=key=>[...new Set(bars.map(b=>b[key]))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
  const lanes=machines ? Array.from({length:machines},(_,i)=>'M'+(i+1)) : ids(axis);
  const groups=ids(other);
  const colors=palettes[palette];
  const max=Math.max(...bars.map(b=>b.end));
  const start=Math.max(72,Math.max(...lanes.map(v=>v.length))*14+17);
  const width=1100-start-35, bottom=lanes.length*49+24;
  const legendWidth=Math.max(92,Math.max(...groups.map(v=>v.length))*14+44);
  const columns=Math.floor(1060/legendWidth), height=bottom+58+Math.ceil(groups.length/columns)*25;
  const pos=t=>start+width*(t/max);
  let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 '+height+'" width="1100" height="'+height+'" font-family="Arial, Microsoft YaHei, sans-serif" font-size="14" fill="#344867" role="img" aria-label="'+(zh?'调度甘特图':'Schedule Gantt chart')+'"><rect width="1100" height="'+height+'" fill="white"/>';
  lanes.forEach((v,i)=>{
    const y=24+i*49;
    svg+='<rect x="'+start+'" y="'+y+'" width="'+width+'" height="48" fill="'+(i%2?'#fff':'#f3f6fb')+'"/><text x="'+(start-15)+'" y="'+(y+29)+'" text-anchor="end">'+esc(v)+'</text>';
  });
  const order=10**Math.floor(Math.log10(max/9));
  const step=[1,2,5,10].map(n=>n*order).find(n=>n>=max/9) || max;
  const ticks=[0];
  for(let n=1;n<=10 && n*step<max-step*0.45;n++) ticks.push(n*step);
  ticks.push(max);
  for(const t of ticks){
    const x=pos(t);
    svg+='<path d="M'+x+' 24V'+bottom+'" stroke="#d9e2ef"/><text text-anchor="middle" x="'+x+'" y="'+(bottom+22)+'">'+Number(t.toPrecision(5))+'</text>';
  }
  svg+='<defs><clipPath id="progress"><rect x="'+start+'" y="0" height="'+bottom+'" width="'+width+'"/></clipPath></defs><g clip-path="url(#progress)">';
  for(const b of bars){
    const x=pos(b.start), w=pos(b.end)-x, y=32+49*lanes.indexOf(b[axis]);
    const c=colors[groups.indexOf(b[other])%colors.length];
    const label=esc(b[other]+(b.op?'.'+b.op:''));
    svg+='<g><title>'+esc(b.job)+' / '+esc(b.machine)+' · '+esc(b.op)+' ['+b.start+', '+b.end+']</title><rect x="'+x+'" y="'+y+'" width="'+w+'" height="33" rx="4" fill="'+c+'" stroke="white" stroke-width="'+Math.min(w/3,1.4)+'"/>';
    if(w>label.length*8+6) svg+='<text x="'+(x+w/2)+'" y="'+(y+21)+'" fill="white" text-anchor="middle">'+label+'</text>';
    svg+='</g>';
  }
  svg+='</g>';
  groups.forEach((g,i)=>{
    const x=25+(i%columns)*legendWidth, y=bottom+46+Math.floor(i/columns)*25;
    svg+='<rect x="'+x+'" y="'+y+'" width="13" height="13" rx="3" fill="'+colors[i%colors.length]+'"/><text x="'+(x+20)+'" y="'+(y+12)+'">'+esc(g)+'</text>';
  });
  svg+='<path id="cursor" stroke="#db5229" stroke-width="2" display="none" d="M0 15V'+bottom+'"/></svg>';
  return {svg,start,width,max};
}
