(() => {
  const $ = s => document.querySelector(s);
  const zh = document.documentElement.lang === 'zh-CN';
  const form = $('#finder'), list = $('#journals'), toggle = $('#saved');
  const controls = form.querySelectorAll('[name]');
  const headers = document.querySelectorAll('.columns button[data-sort]');
  const size = $('#journal-size');
  // URL values for each direction, including the former dropdown's asc, desc and name.
  const orders = {
    name: {asc:'name', desc:'name-desc', first:'asc'},
    jif:  {asc:'asc', desc:'desc', first:'desc'},
    zone: {asc:'zone', desc:'zone-desc', first:'asc'},
    top:  {asc:'top-asc', desc:'top', first:'desc'}
  };
  const defaultSize = size.value;
  const prev = $('#journal-prev-page'), next = $('#journal-next-page');
  const pager = $('.finder .pagination'), numbers = $('#journal-page-numbers');
  const motion = window.siteMotion;
  let column, direction, only, page, renderedSearch;

  function restore() {
    const params = new URLSearchParams(location.search);
    const requested = params.get('order');
    column = Object.keys(orders).find(k => orders[k].asc === requested || orders[k].desc === requested) || 'jif';
    direction = requested === orders[column].asc ? 'asc' : 'desc';
    only = params.get('saved') === '1';
    for (const c of controls) {
      c.value = params.get(c.name) || '';
      if (c.selectedIndex === -1) c.selectedIndex = 0;
    }
    size.value = params.get('size') || defaultSize;
    if (size.selectedIndex === -1) size.value = defaultSize;
    page = Number(params.get('page'));
    if (!Number.isSafeInteger(page) || page < 1) page = 1;
    render();
  }

  function firstPage() {
    page = 1;
    render();
  }

  function goTo(target) {
    if (target === page) return;
    const top = pager.getBoundingClientRect().top;
    page = target;
    render(true);
    // A short last page can change the document height even with stable row sizes.
    const shift = pager.getBoundingClientRect().top - top;
    // If the whole page fits on screen, there is no more room to scroll up.
    const gap = -window.scrollY - shift;
    if (gap > 1) pager.style.marginTop = gap + 'px';
    if (shift) window.scrollBy({top:shift, behavior:'instant'});
  }

  function paginate(matches) {
    const count = matches.length, limit = Number(size.value);
    const pages = Math.ceil(count / limit);
    page = Math.min(page, pages || 1);
    const start = (page - 1) * limit, end = Math.min(start + limit, count);
    const range = start + 1 === end ? String(end) : (start + 1) + '–' + end;
    const unit = document.createElement('span');
    unit.className = 'unit';
    unit.textContent = zh ? ' 本期刊' : (count === 1 ? ' journal' : ' journals');
    $('#count').replaceChildren((pages > 1 ? range + ' / ' : '') + count, unit);
    size.onchange = () => {
      // Keep the first journal from this page visible at the new page size.
      page = Math.floor(start / Number(size.value)) + 1;
      render(true);
    };
    // Each grid row fits the longest title in that slot across all pages.
    matches.forEach(({row}, i) => {
      const slot = i % limit;
      row.style.gridRow = slot + 1;
      row.hidden = slot >= end - start;
      row.toggleAttribute('inert', i < start || i >= end);
    });
    const focused = document.activeElement;
    const fromNumber = numbers.contains(focused);
    pager.style.marginTop = '';
    pager.hidden = pages <= 1;
    prev.disabled = page === 1;
    next.disabled = page >= pages;
    numbers.replaceChildren();
    // Show up to seven pages, with a three-button window on small screens.
    const from = Math.max(1, Math.min(page - 3, pages - 6));
    const compact = Math.max(1, Math.min(page - 1, pages - 2));
    for (let i = from; pages > 1 && i <= Math.min(pages, from + 6); i++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = i;
      button.setAttribute('aria-label', zh ? '第 ' + i + ' 页' : 'Page ' + i);
      if (i === page) button.setAttribute('aria-current', 'page');
      if (i < compact || i > compact + 2) button.className = 'extra-page';
      button.onclick = () => goTo(i);
      numbers.append(button);
    }
    if (!pager.hidden && (fromNumber || (pager.contains(focused) && focused.disabled))) {
      numbers.querySelector('[aria-current]').focus({preventScroll:true});
    }
  }

  prev.onclick = () => goTo(page - 1);
  next.onclick = () => goTo(page + 1);

  function nextDirection(field) {
    if (field !== column) return orders[field].first;
    return direction === 'asc' ? 'desc' : 'asc';
  }

  function updateHeaders() {
    for (const button of headers) {
      const field = button.dataset.sort;
      const cell = button.parentElement;
      if (field === column) cell.setAttribute('aria-sort', direction === 'desc' ? 'descending' : 'ascending');
      else cell.removeAttribute('aria-sort');
      const next = nextDirection(field);
      button.title = zh ? (next === 'desc' ? '降序排列' : '升序排列') :
        (next === 'desc' ? 'Sort descending' : 'Sort ascending');
    }
  }

  for (const button of headers) {
    button.disabled = false;
    button.onclick = () => {
      direction = nextDirection(button.dataset.sort);
      column = button.dataset.sort;
      firstPage();
      motion.enter(list, false);
      // Keep the first sorted row visible when sorting from the sticky header.
      const results = $('#results');
      if (results.getBoundingClientRect().top < $('header').getBoundingClientRect().bottom) {
        results.scrollIntoView({block:'start', behavior:'instant'});
      }
    };
  }

  const key = 'journal-shortlist';
  let saved = new Set();
  try { saved = new Set(JSON.parse(localStorage.getItem(key))); } catch {}
  const normal = s => s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g,'');
  const data = JSON.parse($('#records').textContent).map((j,i) => {
    const row = list.children[i], star = row.querySelector('button');
    star.hidden = false;
    star.onclick = () => {
      if (saved.has(j.issn)) saved.delete(j.issn); else saved.add(j.issn);
      try { localStorage.setItem(key,JSON.stringify([...saved])); } catch {}
      render();
      if (row.isConnected && !row.inert) star.focus({preventScroll:true}); else toggle.focus({preventScroll:true});
    };
    return {...j,row,star, search:[j.name,j.abbr,j.issn,j.name.replaceAll('&','and'),j.name.startsWith('IEEE') ? 'IEEE '+j.abbr : ''].map(normal)};
  });
  function render(push = false) {
    const v = Object.fromEntries(new FormData(form)), y = Number(v.year)-2025;
    const badRange = v.min < 0 || v.max < 0 || (v.max !== '' && +v.min > +v.max);
    const search = normal(v.q);
    const matches = data.filter(j =>
      !badRange && (!only || saved.has(j.issn)) && j.search.some(term => term.includes(search)) &&
      (!v.area || j.topics.includes(v.area)) && (!v.zone || j.zone[y] === +v.zone) &&
      (!v.top || j.top[y] === (v.top === 'yes')) && j.jif[y] >= +v.min && (v.max === '' || j.jif[y] <= +v.max)
    ).sort((a,b) => {
      const diff = column === 'name' ? a.name.localeCompare(b.name,'en') :
        Number(a[column][y]) - Number(b[column][y]);
      // Within each division or TOP group, show the highest JIF first.
      return (direction === 'desc' ? -diff : diff) || b.jif[y] - a.jif[y];
    });
    paginate(matches);
    for (const j of matches) {
      const {row,star,issn} = j, active = saved.has(issn);
      row.querySelector('.jif').textContent = j.jif[y].toFixed(1);
      row.querySelector('.zone').textContent = zh ? j.zone[y]+' 区' : 'Zone '+j.zone[y];
      row.querySelector('.top').textContent = j.top[y] ? 'TOP' : '—';
      row.querySelector('.top').classList.toggle('yes',j.top[y]);
      star.setAttribute('aria-pressed',active);
      star.title = (zh ? (active ? '取消收藏 ' : '收藏 ') : (active ? 'Unsave ' : 'Save '))+j.abbr;
      star.setAttribute('aria-label',star.title);
    }
    list.replaceChildren(...matches.map(j => j.row));
    toggle.querySelector('span').textContent = saved.size;
    toggle.setAttribute('aria-pressed',only);
    $('#jif').textContent = (2024+y)+' JIF';
    $('#zone').textContent = (zh ? ['中科院分区','新锐分区'] : ['CAS','Xinrui'])[y];
    updateHeaders();
    const empty = $('#no-match');
    empty.hidden = matches.length > 0;
    empty.textContent = badRange ? (zh?'请检查影响因子上下限。':'Check your JIF limits.') :
      only && !saved.size ? (zh?'还没有收藏，点击星标即可收藏期刊。':'Select a star to save a journal.') :
      (zh?'没有符合条件的期刊，请调整筛选条件。':'No matches. Try changing the filters.');
    const query = new URLSearchParams();
    for (const c of controls) if (c.value && c.value !== c.options?.[0].value) query.set(c.name,c.value);
    const order = orders[column][direction];
    if (order !== 'desc') query.set('order',order);
    if (only) query.set('saved','1');
    if (size.value !== defaultSize) query.set('size',size.value);
    if (page > 1) query.set('page',page);
    $('#language').search = query.toString();
    const url = new URL(location.href);
    url.search = query.toString();
    if (url.href !== location.href) {
      if (push) history.pushState(null,'',url);
      else history.replaceState(null,'',url);
    }
    renderedSearch = location.search;
    if (push) motion.enter(list, false);
  }
  form.onsubmit = e => e.preventDefault();
  form.oninput = firstPage;
  form.onreset = () => {
    column = 'jif';
    direction = orders.jif.first;
    only = false;
    // Native reset restores form values only after the reset event has finished.
    setTimeout(firstPage, 0);
  };
  toggle.onclick = () => { only = !only; firstPage(); };
  form.hidden = $('.listbar').hidden = false;
  window.addEventListener('popstate', () => {
    if (renderedSearch !== location.search) restore();
  });
  restore();
  motion.keepPosition('#finder, .listbar, #results, .finder .pagination');
})();
