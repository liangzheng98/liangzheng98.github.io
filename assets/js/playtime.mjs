import {
  makeTour, makePack, packTotals, tourLength, solveTour, solvePack, grade, starCount,
  validSelection, dayKey, dailySeed, dailyLevel
} from './playtime-core.mjs';

const $ = selector => document.querySelector(selector);
const zh = document.documentElement.lang === 'zh-CN';
const t = (cn, en) => zh ? cn : en;
const labels = zh ? ['入门','简单','中等','困难','大师'] : ['Intro','Easy','Medium','Hard','Master'];
const names = {
  camera:['相机','Camera'], book:['书籍','Book'], bottle:['水壶','Bottle'],
  tent:['帐篷','Tent'], laptop:['电脑','Laptop'], phones:['耳机','Headphones'],
  boots:['登山靴','Boots'], torch:['手电筒','Torch'], sleep:['睡袋','Sleeping bag'],
  kit:['急救包','First aid'], radio:['收音机','Radio'], binoculars:['望远镜','Binoculars'],
  jacket:['外套','Jacket'], umbrella:['雨伞','Umbrella'], battery:['充电宝','Power bank'],
  food:['三明治','Sandwich'], tripod:['三脚架','Tripod'], flask:['保温杯','Flask'],
  ball:['足球','Football'], mat:['防潮垫','Mat']
};
const itemName = item => t(...names[item.id]);
const letter = i => String.fromCharCode(65+i);
const units = x => (x/10).toFixed(1);
const icon = id => '<svg aria-hidden="true"><use href="#pt-'+id+'"/></svg>';
const sprite = item => '<svg aria-hidden="true" class="gear-icon"><use href="#gear-'+item.id+'"/></svg>';
const lobbyTitle = document.title;
const gameTitle = () => isTour ? t('最短旅途','Shortest Tour') : t('背包挑战','Backpack Challenge');
const total = n => isTour ? units(n)+' km' : n+t(' 点',' pts');
const gameKey = 'playtime-v1';
const motion = window.siteMotion;
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

let kind, level, seed, day, isTour, puzzle, picks, moves, solution, finished, showBest;
let task, submitting, dragged, boardId, currentRoute;
const tempScores = new Map();
let scoresPersistent = true;

function stars(n) {
  return '<span class="stars" aria-label="'+t(n+' 星',n+' stars')+'" role="img">'+
    [1,2,3].map(i => '<span class="'+(i<=n ? 'won':'')+'">'+icon('star')+'</span>').join('')+'</span>';
}

function scoreKey(game, slot) { return [gameKey,game,slot].join('.'); }
function best(game, slot, date = '') {
  const key = scoreKey(game,slot);
  let record = tempScores.get(key);
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    if (stored && stored.day === date && Number.isInteger(stored.score) && stored.score >= 0 && stored.score <= 100) {
      if (!record || record.day !== date || stored.score > record.score) record = stored;
    }
  } catch { scoresPersistent = false; }
  return record?.day === date ? record.score : null;
}
function recordScore(score) {
  if (day && day !== dayKey()) return;
  const slot = day ? 'daily' : level;
  const previous = best(kind,slot,day);
  if (previous !== null && previous >= score) return;
  const key = scoreKey(kind,slot), record = {score, day};
  tempScores.set(key,record);
  try { localStorage.setItem(key,JSON.stringify(record)); }
  catch { scoresPersistent = false; }
}

$('#open-scores').hidden = false;
$('#open-scores').onclick = () => {
  const rows = [...labels,t('今日挑战','Today')].map((label,i) => {
    const cells = ['tour','pack'].map(game => {
      const score = i < labels.length ? best(game,i) : best(game,'daily',dayKey());
      return '<td>'+(score===null ? '—' : score+' '+stars(starCount(score)))+'</td>';
    });
    return '<tr><th scope="row">'+label+'</th>'+cells.join('')+'</tr>';
  });
  $('#record-rows').innerHTML = rows.join('');
  $('#storage-note').textContent = scoresPersistent
    ? t('各难度的最高分保存在当前浏览器中。满分 100，今日挑战单独计分。','Your best scores out of 100 are saved in this browser. Daily scores are separate.')
    : t('浏览器存储不可用，成绩仅在本页打开期间保留。','Storage is unavailable. Scores will last only while this page is open.');
  $('#records').showModal();
};
$('#close-scores').onclick = () => $('#records').close();

function saveRound() {
  try {
    sessionStorage.setItem(gameKey+'.'+kind+(day?'.day':''),JSON.stringify({
      boardId, picks, moves, finished, showBest,
      // Reopening a completed large board should not swap the results for a loading panel.
      best: finished && isTour && level >= 3 ? solution : undefined
    }));
  } catch { /* The game also works when browser storage is blocked. */ }
}

function loadRound() {
  picks = [];
  moves = [];
  finished = showBest = false;
  try {
    const stored = JSON.parse(sessionStorage.getItem(gameKey+'.'+kind+(day?'.day':'')));
    if (stored?.boardId !== boardId || !validSelection(puzzle,stored.picks)) return;
    picks = stored.picks;
    if (Array.isArray(stored.moves)) moves = stored.moves.slice(-100).filter(o => validSelection(puzzle,o));
    finished = stored.finished === true && canFinish();
    showBest = finished && stored.showBest === true;
    const best = stored.best;
    if (finished && isTour && level >= 3 && validSelection(puzzle,best?.order) &&
        best.order.length === puzzle.cities.length && tourLength(puzzle.distances,best.order) === best.value) {
      return best;
    }
  } catch {}
}

// Only the level and a numeric seed travel in the URL. Preserve the current
// choices locally when switching languages or refreshing this tab.
function openBoard(fragment) {
  if (task) { task.terminate(); task = null; }
  submitting = false;
  dragged = null;
  const match = /^#(tour|pack)(?:\/(daily|[1-5])(?:\/(\d{1,10}))?)?$/.exec(fragment);
  const game = !!match;
  $('#lobby').hidden = $('#play-title').hidden = game;
  $('#all-games').hidden = $('#game').hidden = !game;
  $('#play').classList.toggle('playing',game);
  if (!game) {
    boardId = null;
    currentRoute = fragment;
    document.title = lobbyTitle;
    $('#language').hash = '';
    return;
  }
  kind = match[1];
  isTour = kind === 'tour';
  day = match[2] === 'daily' ? dayKey() : '';
  level = day ? dailyLevel : +(match[2] || 1) - 1;
  seed = day ? dailySeed(kind,day) : (match[3] ? Number(match[3]) >>> 0 : newSeed());
  const hash = '#'+kind + (day ? '/daily' : '/'+(level+1)+'/'+seed);
  if (hash !== location.hash) history.replaceState(null,'',hash);
  currentRoute = hash;
  $('#language').hash = hash;
  boardId = [kind, level, seed, day].join(':');
  document.title = gameTitle() + ' | ' + lobbyTitle;
  puzzle = isTour ? makeTour(level,seed) : makePack(level,seed);
  solution = loadRound();
  if (!solution) prepareSolution();
  setUpBoard();
  draw();
}

function changeLevel(index) {
  openBoard('#'+kind+'/'+(index+1)+'/'+newSeed());
  motion.enter($('.game-work'));
}
function changeView() {
  if (currentRoute === location.hash) return;
  openBoard(location.hash);
  motion.enter(boardId ? $('#game') : $('#lobby'));
}
// Render before browser history restores the scroll offset. Only a fresh click starts at the top.
window.addEventListener('popstate',changeView);
window.addEventListener('hashchange',changeView);
motion.onRouteClick('#all-games, #lobby a[href^="#"]', link => {
  history.pushState(null,'',link.hash);
  changeView();
  window.scrollTo({top:0,behavior:'instant'});
  (boardId ? $('#game-title') : $('#play')).focus({preventScroll:true});
});
$('#new-puzzle').onclick = () => changeLevel(level);
$('#mode-switch').onclick = () => {
  if (day) return changeLevel(level);
  openBoard('#'+kind+'/daily');
  motion.enter($('.game-work'));
};

// Solve large tours off the UI thread. No solution is shown before submission.
function prepareSolution() {
  solution = null;
  if (!isTour) { solution = solvePack(puzzle); return; }
  if (level < 3 || !window.Worker) { solution = solveTour(puzzle.distances); return; }
  const id = boardId;
  function ready(value) {
    if (boardId !== id) return;
    task = null;
    solution = value;
    if (submitting) submit();
    else if (finished) draw();
  }
  try {
    task = new Worker(new URL('./playtime-worker.mjs',import.meta.url),{type:'module'});
    task.onmessage = e => ready(e.data);
    task.onerror = e => {
      e.preventDefault();
      if (id === boardId) ready(solveTour(puzzle.distances));
    };
    task.postMessage(puzzle.distances);
  } catch {
    task?.terminate();
    task = null;
    solution = solveTour(puzzle.distances);
  }
}

function setUpBoard() {
  $('#game-title').textContent = gameTitle();
  $('#levels').hidden = $('#new-puzzle').hidden = !!day;
  $('#daily-info').hidden = !day;
  if (day) {
    $('#daily-info').innerHTML = icon('calendar')+t('每日挑战','Daily challenge')+' · '+day+'<span> · '+labels[level]+'</span>';
  }
  $('#mode-switch').innerHTML = day ? icon('shuffle')+t('自由挑战','Free play') : icon('calendar')+t('每日挑战','Daily challenge');
  $('#levels').replaceChildren(...labels.map((name,i) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.setAttribute('aria-pressed',i===level);
    b.onclick = () => {
      if (i !== level) { changeLevel(i); $('#levels').children[i].focus({preventScroll:true}); }
    };
    return b;
  }));
  $('#map').hidden = !isTour;
  $('#gear').hidden = isTour;
  $('#game').classList.toggle('packing', !isTour);
  $('#explanation').open = false;
  $('#learn').textContent = isTour ? t('旅行商问题与计分规则','Travelling salesman problem and scoring')
    : t('0/1 背包问题与计分规则','0/1 knapsack and scoring');
  $('#lesson').textContent = isTour
    ? t('旅行商问题（TSP）要求每座城市恰好访问一次，并沿最短路线回到起点。地图为示意图，各城市间可直达，每段直线距离取到 0.1 km。游戏用动态规划求出最短环路。','In the travelling salesman problem (TSP), visit each city once and return to the start. You can travel directly between any two cities. Each straight-line leg is rounded to 0.1 km. Dynamic programming finds the shortest tour.')
    : t('0/1 背包问题里，每件物品只能选一次，也不能拆分。价值最高或单位重量价值最高的物品不一定属于最优方案。游戏用动态规划比较不同载重下的选择。','In 0/1 knapsack, each item can be taken once or left behind. Neither the most valuable item nor the highest value per kilogram always gives the best pack. Dynamic programming compares choices at each weight limit.');
  $('#scoring').textContent = (isTour
    ? t('得分为最短路程 ÷ 你的路程 × 100，','Your score is the shortest distance divided by your distance, multiplied by 100 ')
    : t('得分为你的价值 ÷ 最高价值 × 100，','Your score is your value divided by the maximum value, multiplied by 100 ')) +
    t('向下取整。100 分获三星，90–99 分获两星，其他有效方案获一星。','and rounded down. Earn three stars for 100, two for 90–99 and one for any other valid solution.');
  $('#mine').textContent = isTour ? t('我的路线','My route') : t('我的背包','My pack');
  $('#optimal').textContent = isTour ? t('最短路线','Shortest route') : t('最优背包','Best pack');
  $('#notice').textContent = '';
  $('#selection').className = isTour ? 'stops' : 'bag';
  if (isTour) buildCities(); else buildGear();
}

function buildCities() {
  $('#cities').replaceChildren(...puzzle.cities.map(({x,y},i) => {
    const b = document.createElement('button');
    b.className = 'city';
    b.style.left = x/6+'%';
    b.style.top = y/4+'%';
    b.textContent = letter(i);
    b.onclick = () => toggle(i);
    return b;
  }));
}
function buildGear() {
  $('#gear').replaceChildren(...puzzle.items.map((item,i) => {
    const b = document.createElement('button');
    b.className = 'gear';
    b.innerHTML = sprite(item)+'<strong>'+itemName(item)+'</strong><span>'+units(item.weight)+
      ' kg</span><b>'+item.value+t(' 点',' pts')+'</b><i>'+icon('check')+'</i>';
    b.onclick = () => toggle(i);
    b.ondragstart = e => {
      if (finished || picks.includes(i)) { e.preventDefault(); return; }
      dragged = i;
      e.dataTransfer.setData('text/plain',itemName(item));
      e.dataTransfer.effectAllowed = 'copy';
      $('#selection').classList.add('dropping');
    };
    b.ondragend = endDrag;
    return b;
  }));
}

function endDrag() {
  dragged = null;
  $('#selection').classList.remove('dropping');
}
$('#selection').ondragover = e => {
  if (dragged !== null && !isTour && !finished) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
};
$('#selection').ondrop = e => {
  e.preventDefault();
  if (dragged !== null && !picks.includes(dragged)) toggle(dragged);
  endDrag();
};

function canFinish() { return isTour ? picks.length === puzzle.cities.length : picks.length > 0; }
function currentValue() {
  return isTour ? tourLength(puzzle.distances,picks) : packTotals(puzzle.items,picks).value;
}
function update(order) {
  moves.push(picks);
  if (moves.length > 100) moves.shift();
  picks = order;
  $('#notice').textContent = '';
  saveRound();
  draw();
}
function toggle(i) {
  if (finished || submitting) return;
  if (picks.includes(i)) { update(picks.filter(k => k!==i)); return; }
  if (!isTour) {
    const over = packTotals(puzzle.items,picks).weight + puzzle.items[i].weight - puzzle.capacity;
    if (over > 0) {
      $('#notice').textContent = t('将超重 '+units(over)+' kg，请先取出其他物品。',
        'Over by '+units(over)+' kg. Remove an item first.');
      return;
    }
  }
  update([...picks,i]);
}
$('#undo').onclick = () => {
  if (!moves.length || finished || submitting) return;
  picks = moves.pop();
  $('#notice').textContent = '';
  saveRound();
  draw();
};
$('#clear').onclick = () => { if (picks.length && !finished && !submitting) update([]); };

function pathText(order) {
  const stops = order.map(letter);
  if (stops.length === puzzle.cities.length) stops.push(stops[0]);
  return stops.join(' → ');
}

function drawTour(order) {
  const n = puzzle.cities.length;
  const done = order.length === n;
  const coords = order.map(i => puzzle.cities[i]);
  if (done) coords.push(coords[0]);
  const points = coords.map(c => c.x+','+c.y).join(' ');
  $('#paths').innerHTML = !points ? '' :
    '<polyline class="route-border" points="'+points+'"/><polyline class="route-line" points="'+points+'"/>';
  Array.from($('#cities').children).forEach((b,i) => {
    const position = order.indexOf(i);
    b.toggleAttribute('data-origin',position===0);
    b.toggleAttribute('data-end',!done && position>=0 && position===order.length-1);
    b.setAttribute('aria-pressed',position>=0);
    b.setAttribute('aria-label', t('城市 ','City ')+letter(i)+(position===0 ? t('，起点',', start') :
      position>0 ? t('，第 '+(position+1)+' 站',', stop '+(position+1)) : ''));
    b.disabled = finished || submitting;
  });
  if (finished && solution) return;
  $('#stats').innerHTML = '<div><span>'+t('当前路程','Distance')+'</span><strong>'+units(currentValue())+
    ' <small>km</small></strong></div><div><span>'+t('已访问城市','Cities visited')+'</span><strong>'+order.length+' <small>/ '+n+'</small></strong></div>';
  $('#selection').innerHTML = order.length ? '<span>'+t('行程','Itinerary')+'</span><b>'+pathText(order)+'</b>'
    : '<span>'+t('行程','Itinerary')+'</span><p>'+t('点击地图上的城市，选择起点。','Choose a city on the map to start.')+'</p>';
}

function drawPack(order) {
  const {items,capacity} = puzzle;
  const {value,weight} = packTotals(items,order);
  Array.from($('#gear').children).forEach((button,i) => {
    const picked = order.includes(i);
    button.setAttribute('aria-pressed',picked);
    button.draggable = !finished && !picked;
    button.disabled = finished;
    button.classList.toggle('too-heavy',!finished && !picked && items[i].weight > capacity-weight);
  });
  if (finished) return;
  $('#stats').innerHTML = '<div><span>'+t('总价值','Value')+'</span><strong>'+value+' <small>'+t('点','pts')+
    '</small></strong></div><div><span>'+t('背包重量','Packed weight')+'</span><strong>'+units(weight)+' <small>/ '+
    units(capacity)+' kg</small></strong></div><div class="load"><i style="width:'+(100*weight/capacity)+
    '%"></i></div><div class="space">'+t('还可装 ','Remaining ')+units(capacity-weight)+' kg</div>';
  $('#selection').innerHTML = order.length ? order.map(i => '<button data-item="'+i+'" aria-label="'+
    t('取出','Remove ')+itemName(items[i])+'" title="'+itemName(items[i])+'">'+sprite(items[i])+icon('close')+'</button>').join('')
    : icon('drop')+'<span>'+t('点击物品或拖到这里','Tap an item or drop it here')+'</span>';
  $('#selection').querySelectorAll('button').forEach(b => {
    b.onclick = () => {
      const i = +b.dataset.item;
      toggle(i);
      $('#gear').children[i].focus({preventScroll:true});
    };
  });
}

function draw() {
  const ready = finished && !!solution;
  $('#game-guide').textContent = ready
    ? (isTour ? t('切换查看两条路线，比较城市的访问顺序和总路程。','Switch between routes to compare the order of stops and the total distance.')
      : t('切换查看两种装法，比较物品搭配、重量和总价值。','Switch between packs to compare items, weight and total value.'))
    : isTour
    ? t('从任意城市出发，依次点选其他城市，走完自动返回起点。再点一次可移除。','Start anywhere and visit each city once. The route closes automatically. Tap a city again to remove it.')
    : t('点击物品装入或取出，也可以拖进背包。在不超重的前提下，让总价值尽可能高。','Tap items to pack or unpack them, or drag them into the bag. Maximise value without exceeding the limit.');
  $('#game').classList.toggle('completed',!!ready);
  $('#progress').hidden = !!ready;
  $('#result').classList.remove('celebrate');
  $('#result').hidden = $('#compare').hidden = !ready;
  const alt = ready && showBest;
  $('#board').classList.toggle('best',!!alt);
  let order = picks;
  if (alt) {
    order = solution.order;
    if (isTour) {
      // Compare both loops from the player's own first city.
      const start = order.indexOf(picks[0]);
      order = order.slice(start).concat(order.slice(0,start));
      if (order.at(-1) === picks[1]) order = [order[0],...order.slice(1).reverse()];
    }
  }
  if (isTour) drawTour(order); else drawPack(order);
  if (ready) {
    drawResult(order);
    return;
  }
  $('#undo').disabled = !moves.length || submitting || finished;
  $('#clear').disabled = !picks.length || submitting || finished;
  $('#finish').disabled = !canFinish() || submitting || finished;
  $('#finish').textContent = submitting || finished ? t('正在计算…','Calculating…') :
    isTour ? t('提交路线','Submit route') : t('提交方案','Submit pack');
}

function submit() {
  if (finished || !canFinish()) return;
  if (!solution) { submitting = true; draw(); return; }
  submitting = false;
  finished = true;
  showBest = false;
  recordScore(grade(kind,currentValue(),solution.value).score);
  saveRound();
  draw();
  $('#result').classList.add('celebrate');
  motion.enter($('#result'));
  $('#verdict').focus({preventScroll:true});
  const rect = $('#result').getBoundingClientRect();
  if (rect.bottom > innerHeight || rect.top < 75 || $('#compare').getBoundingClientRect().top < 75)
    $('.game-work').scrollIntoView({block:'start',behavior:'instant'});
}
$('#finish').onclick = submit;

function drawResult(order) {
  const value = currentValue();
  const {score,stars:count} = grade(kind,value,solution.value);
  $('#mine').setAttribute('aria-pressed',!showBest);
  $('#optimal').setAttribute('aria-pressed',showBest);
  $('#verdict').textContent = score === 100 ? t('完美通关！','Optimal solution!') :
    score >= 90 ? t('接近最优！','Almost perfect!') : t('挑战完成','Challenge complete');
  $('#rating').innerHTML = stars(count)+'<strong>'+score+t(' 分',' / 100')+'</strong>';
  $('#totals').innerHTML = '<div><span>'+t('你的方案','Yours')+'</span><b>'+total(value)+'</b></div>'+
    '<div><span>'+(isTour ? t('最短路程','Shortest distance') : t('最高价值','Best value'))+'</span><b>'+total(solution.value)+'</b></div>';
  $('#difference').textContent = score===100
    ? t('已达到理论最优值。不同方案也可能得到相同的成绩。','You reached the optimum. Other solutions may tie your score.')
    : isTour ? t('最短路线还能省下 ','The shortest route saves ')+total(value-solution.value)+t('。','.')
    : t('在同样的限重下，价值还能提高 ','With the same limit, you could gain ')+total(solution.value-value)+t('。','.');
  $('#view-detail').textContent = isTour ? pathText(order)
    : units(packTotals(puzzle.items,order).weight)+' / '+units(puzzle.capacity)+' kg · '+order.map(i=>itemName(puzzle.items[i])).join(t('、',', '));
  $('#advance').textContent = day ? t('再来一道随机题','Play a random puzzle') :
    level===labels.length-1 ? t('再来一局','Play another') : t('下一难度','Next level');
  $('#learn').textContent = isTour ? t('了解旅行商问题与计分规则','About TSP and scoring')
    : t('了解背包问题与计分规则','About knapsack and scoring');
}

function switchSolution(optimal) {
  if (!finished || !solution || showBest === optimal) return;
  showBest = optimal;
  saveRound();
  draw();
  motion.enter($('#board'),false);
  const rect = $('#board').getBoundingClientRect();
  if (isTour && (rect.top < 70 || rect.bottom > innerHeight)) motion.scrollToSection($('#board'));
}
$('#mine').onclick = () => switchSolution(false);
$('#optimal').onclick = () => switchSolution(true);
$('#again').onclick = () => {
  picks = [];
  moves = [];
  finished = showBest = false;
  $('#notice').textContent = '';
  $('#explanation').open = false;
  saveRound();
  draw();
  motion.enter($('.game-work'));
  $('#game-title').focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
};
$('#advance').onclick = () => {
  changeLevel(day ? level : Math.min(level+1,labels.length-1));
  $('#game-title').focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
};
openBoard(location.hash);
motion.keepPosition('.play-heading, .game-card, .game-head, .game-toolbar, #board, .game-side');
