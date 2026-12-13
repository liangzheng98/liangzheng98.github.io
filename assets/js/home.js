const root = document.documentElement;
const one = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));
const nav = one('#nav');
const menu = one('#menu');
const theme = one('#theme');
const language = one('#language');
const chinese = root.lang === 'zh-CN';
root.classList.add('js');
menu.hidden = theme.hidden = false;

function setMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.onclick = () => setMenu(!nav.classList.contains('open'));
document.addEventListener('click', e => {
  if (!menu.contains(e.target)) setMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});
const sections = all('main section');
const anchors = all('#nav a');
function highlight() {
  const bottom = window.innerHeight + scrollY >= root.scrollHeight - 3;
  const readingLine = Math.max(125, innerHeight / 3);
  const current = bottom ? sections.at(-1) : sections.filter(s => s.getBoundingClientRect().top <= readingLine).pop() || sections[0];
  for (const a of anchors) {
    if (a.hash === '#' + current.id) a.setAttribute('aria-current','location');
    else a.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll', highlight, {passive:true});
window.addEventListener('resize', highlight);
highlight();

function updateThemeLabel() {
  const dark = root.classList.contains('dark');
  const label = chinese
    ? (dark ? '切换到浅色模式' : '切换到深色模式')
    : (dark ? 'Switch to light mode' : 'Switch to dark mode');
  theme.title = label;
  theme.setAttribute('aria-label', label);
}
function setDark(dark) {
  root.classList.toggle('dark', dark);
  updateThemeLabel();
  theme.querySelector('path').setAttribute('d', dark
    ? 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0'
    : 'M21 14A9.4 9.4 0 0 1 10 3a9.3 9.3 0 1 0 11 11Z');
}
let mode;
try { mode = localStorage.getItem('appearance'); } catch {}
setDark(mode === 'dark');
theme.onclick = () => {
  setDark(!root.classList.contains('dark'));
  try { localStorage.setItem('appearance', root.classList.contains('dark') ? 'dark' : 'light'); } catch {}
};

const papers = all('.paper');
const news = all('.news-list .entry');
const scholarSource = one('.scholar-source');
const scholarLinks = all('.scholar-count');
const year = one('#year');
const filters = all('#filters button');
one('.tools').hidden = false;

function pageSizeControl(id, param) {
  const select = one(id);
  select.closest('.list-options').hidden = false;
  const allowed = new Set(Array.from(select.options, option => option.value));
  // Retain the initial preference for history entries without a size in their URL.
  let initial = select.value;
  try {
    const saved = localStorage.getItem(param);
    if (allowed.has(saved)) initial = saved;
  } catch { /* URL navigation still works without browser storage. */ }
  return {select, param, initial, allowed};
}
const paperSize = pageSizeControl('#paper-size', 'paperSize');
const newsSize = pageSizeControl('#news-size', 'newsSize');

function renderLists() {
  const params = new URLSearchParams(location.search);
  const author = params.get('author') === 'first' ? 'first' : 'all';
  for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === author));
  year.value = params.get('year') || '';
  if (year.selectedIndex < 0) year.value = '';
  const results = [];
  for (const paper of papers) {
    paper.hidden = (author === 'first' && paper.dataset.first !== 'yes') ||
      (year.value !== '' && paper.dataset.year !== year.value);
    if (!paper.hidden) results.push(paper);
  }
  one('#empty').hidden = results.length > 0;
  paginate('publications', results, 'papers', paperSize, params);
  paginate('news', news, 'news', newsSize, params);
  highlight();
}

function paginate(sectionId, results, pageKey, control, params) {
  const section = document.getElementById(sectionId);
  const pager = section.querySelector('.pagination');
  const numbers = pager.querySelector('.page-numbers');
  const prev = pager.querySelector('.prev-page');
  const next = pager.querySelector('.next-page');
  const count = results.length;
  const {select, param, initial, allowed} = control;
  const requested = params.get(param);
  select.value = allowed.has(requested) ? requested : initial;
  const pageSize = Number(select.value);
  const pages = Math.ceil(count / pageSize);
  const page = Math.max(1, Math.min(pages, parseInt(params.get(pageKey), 10) || 1));
  const start = (page - 1) * pageSize;
  const end = Math.min(start + pageSize, count);
  select.onchange = () => {
    // Keep the first visible item on the new page, including within filtered results.
    const newPage = Math.floor(start / Number(select.value)) + 1;
    try { localStorage.setItem(param, select.value); } catch {}
    navigate(sectionId, {[param]: select.value, [pageKey]: newPage});
  };
  const goTo = target => {
    const top = pager.getBoundingClientRect().top;
    navigate(sectionId, {[pageKey]: target, [param]: select.value});
    // Keep the pager under the pointer when the last page has fewer rows.
    const shift = pager.getBoundingClientRect().top - top;
    if (shift) scrollBy({top: shift, behavior: 'instant'});
  };
  // Overlay matching rows so different title lengths do not move the controls.
  results.forEach((item, i) => {
    const row = i % pageSize;
    item.hidden = row >= end - start;
    item.style.gridRow = row + 1;
    item.toggleAttribute('inert', i < start || i >= end);
  });
  const range = pages <= 1 ? '' : end === start + 1 ? String(end) : (start + 1) + '–' + end;
  const [unit, noun] = sectionId === 'news' ? ['条', 'update'] : ['篇', 'paper'];
  section.querySelector('output').textContent = chinese
    ? (range ? '第 ' + range + ' ' + unit + '，' : '') + '共 ' + count + ' ' + unit
    : (range ? range + ' of ' : '') + count + ' ' + noun + (count === 1 ? '' : 's');
  pager.hidden = pages <= 1;
  const focused = document.activeElement;
  prev.disabled = page === 1;
  next.disabled = page >= pages;
  prev.onclick = () => goTo(page - 1);
  next.onclick = () => goTo(page + 1);
  // Keep three page numbers in view even as the bibliography grows.
  const from = Math.max(1, Math.min(page - 1, pages - 2));
  const slots = Math.min(pages, 3);
  while (numbers.childElementCount > slots) numbers.lastElementChild.remove();
  for (let slot = 0; slot < slots; slot++) {
    const i = from + slot;
    const button = numbers.children[slot] || document.createElement('button');
    button.type = 'button';
    button.textContent = i;
    button.setAttribute('aria-label', chinese ? '第 ' + i + ' 页' : 'Page ' + i);
    if (i === page) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
    button.onclick = i === page ? null : () => goTo(i);
    if (!button.parentNode) numbers.append(button);
  }
  // A navigation arrow loses focus when it becomes disabled at either end.
  if (!pager.hidden && pager.contains(focused) && (focused.disabled || numbers.contains(focused))) {
    numbers.querySelector('[aria-current]').focus({preventScroll: true});
  }
}

function navigate(sectionId, changes) {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(changes)) {
    if (value && value !== 1) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  url.hash = sectionId;
  if (url.href !== location.href) history.pushState(null, '', url);
  renderLists();
}
filters.forEach(button => button.onclick = () => navigate('publications', {
  author: button.dataset.filter === 'first' ? 'first' : null, papers: null
}));
year.onchange = () => navigate('publications', {year: year.value, papers: null});
one('#empty button').onclick = () => {
  navigate('publications', {year: null, author: null, papers: null});
  filters[0].focus({preventScroll: true});
};
window.addEventListener('popstate', renderLists);

function labelCitations() {
  for (const link of scholarLinks) {
    const count = link.dataset.count;
    const label = chinese ? '被引 ' + count + ' 次' : 'Cited by ' + count;
    link.querySelector('span').textContent = label;
    link.setAttribute('aria-label', 'Google Scholar · ' + label);
    link.title = 'Google Scholar · ' + label + ' · ' + one('#scholar-date').textContent;
  }
}

// The initial HTML is a dated, offline snapshot. Never replace it with a
// partial response or treat a failed lookup as zero citations.
function applyCitations(data) {
  const {profile, updated} = scholarSource.dataset;
  if (data?.profile !== profile || !/^\d{4}-\d{2}-\d{2}T/.test(data.updated) ||
      !(Date.parse(data.updated) > Date.parse(updated))) return false;
  const records = scholarLinks.map(link => data.papers?.[link.dataset.scholarId]);
  if (!records.every(item => item && Number.isSafeInteger(item.count) && item.count >= 0 &&
      typeof item.cites === 'string' && (item.count === 0 ? item.cites === '' : /^\d+(,\d+)*$/.test(item.cites)))) return false;
  const stamp = one('#scholar-date');
  scholarSource.dataset.updated = data.updated;
  stamp.dateTime = data.updated;
  stamp.textContent = data.updated.slice(0, 10);
  scholarLinks.forEach((link, i) => {
    const {count, cites} = records[i];
    link.dataset.count = count;
    link.href = cites ? 'https://scholar.google.com/scholar?cites=' + cites :
      'https://scholar.google.com/citations?view_op=view_citation&user=' + profile +
      '&citation_for_view=' + profile + ':' + link.dataset.scholarId;
  });
  labelCitations();
  return true;
}

async function refreshCitations() {
  const cacheKey = 'scholar-' + scholarSource.dataset.profile;
  try { applyCitations(JSON.parse(localStorage.getItem(cacheKey))); } catch {}
  const url = 'https://raw.githubusercontent.com/liangzheng98/liangzheng98.github.io/google-scholar-stats/gs_data.json';
  try {
    const response = await fetch(url, {credentials: 'omit', referrerPolicy: 'no-referrer'});
    if (!response.ok) return;
    const data = await response.json();
    if (applyCitations(data)) localStorage.setItem(cacheKey, JSON.stringify(data));
  } catch { /* The dated snapshot remains visible when GitHub is unreachable. */ }
}

// Keep the item being read in place when translated sections above it reflow.
function readingAnchor() {
  if (scrollY < 1) return null;
  const top = one('header').getBoundingClientRect().bottom;
  const visiblePagers = all('.pagination:not([hidden])').filter(pager => {
    const bar = pager.getBoundingClientRect();
    return bar.bottom > top && bar.bottom <= innerHeight;
  });
  if (visiblePagers.length) {
    return visiblePagers.find(pager => pager.closest('section').id === location.hash.slice(1)) || visiblePagers[0];
  }
  return all('main h2, .themes article, .tools, .paper:not([inert]):not([hidden]), .entry:not([inert])').find(node => {
    const rect = node.getBoundingClientRect();
    return rect.bottom > top && rect.top < innerHeight;
  });
}
// Keep the language link usable without JavaScript. Carry filters and the
// reading position across the two independently addressable documents.
const readingItems = () => all('main h2, .themes article, .tools, .paper, .entry, .pagination');
language.onclick = event => {
  language.search = location.search;
  language.hash = location.hash;
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const anchor = readingAnchor();
  if (!anchor) return;
  try {
    sessionStorage.setItem('language-position', JSON.stringify({
      url: language.href, item: readingItems().indexOf(anchor), top: anchor.getBoundingClientRect().top
    }));
  } catch { /* The URL still preserves the selected section and filters. */ }
};
window.addEventListener('pageshow', () => {
  try {
    const saved = JSON.parse(sessionStorage.getItem('language-position'));
    sessionStorage.removeItem('language-position');
    if (saved?.url !== location.href) return;
    const item = readingItems()[saved.item];
    // Wait for the browser to finish scrolling to the URL fragment.
    if (item) requestAnimationFrame(() => {
      scrollBy({top: item.getBoundingClientRect().top - saved.top, behavior: 'instant'});
    });
  } catch { /* Storage may be disabled. */ }
});
labelCitations();
renderLists();
refreshCitations();

// One shared page view per production document load. Filtering and pagination
// only change history, so they never make another request.
async function countPageView() {
  const views = one('#page-views');
  if (!views || location.origin !== 'https://liangzheng98.github.io' ||
      /bot\b|crawler|spider|Google-InspectionTool|HeadlessChrome/i.test(navigator.userAgent)) return;
  const info = one('#stats-info');
  const dialog = one('#stats-dialog');
  const optOut = one('#stats-opt-out');
  const note = one('#stats-note');
  const preference = 'exclude-page-views';
  info.hidden = false;
  info.onclick = () => dialog.showModal();
  function notify(message) {
    note.textContent = message;
    note.hidden = false;
  }
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') {
    optOut.checked = optOut.disabled = true;
    notify(chinese ? '已遵循浏览器的隐私设置。' : 'Your browser privacy preference is active.');
    return;
  }
  try { optOut.checked = localStorage.getItem(preference) === '1'; } catch {}
  optOut.onchange = () => {
    try {
      if (optOut.checked) localStorage.setItem(preference, '1');
      else localStorage.removeItem(preference);
      notify(chinese ? '设置已保存，下次打开页面时生效。' : 'Saved. Applies from your next page load.');
    } catch {
      optOut.checked = !optOut.checked;
      notify(chinese ? '浏览器未允许保存设置。' : 'The browser blocked saving this preference.');
    }
  };
  if (optOut.checked) return;
  try {
    const response = await fetch('https://lz98-profile-stats-82a48.chippersouffle8.chatgpt.site/v1/view', {
      method: 'POST', body: 'profile-v1',
      credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return;
    const {value} = await response.json();
    const count = Number(value);
    if (!/^[0-9]+$/.test(String(value)) || !Number.isSafeInteger(count) || count < 1) return;
    views.querySelector('strong').textContent = count.toLocaleString(root.lang);
    one('#stats-label').hidden = true;
    views.hidden = false;
  } catch { /* A failed request may already have counted. Do not retry. */ }
}
if (document.prerendering) {
  document.addEventListener('prerenderingchange', countPageView, {once: true});
} else {
  countPageView();
}

const modal = one('dialog');
function show(title, image, citation) {
  one('#caption').textContent = title;
  const img = one('dialog img');
  const field = one('dialog textarea');
  img.hidden = !image;
  field.hidden = !!image;
  if (image) { img.src = image; img.alt = title; }
  else field.value = citation;
  modal.showModal();
  if (!image) field.select();
}
modal.onclick = e => {
  if (e.target === modal && !modal.matches(':hover')) modal.close();
};
for (const paper of papers) {
  const title = paper.querySelector('h3 a').firstChild.textContent.trim();
  const figure = paper.querySelector('.figure');
  if (figure && modal.showModal) figure.onclick = e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    show(title, figure.href);
  };
  const button = paper.querySelector('.cite');
  const copyLabel = button.textContent;
  button.hidden = false;
  button.onclick = async () => {
    const [authors, venue] = paper.querySelectorAll('p');
    const citation = authors.textContent + ' (' + paper.dataset.year + '). ' + title + '. ' +
      venue.textContent + '. ' + paper.querySelector('h3 a').href;
    try {
      await navigator.clipboard.writeText(citation);
      button.textContent = chinese ? '已复制 ✓' : 'Copied ✓';
      setTimeout(() => { button.textContent = copyLabel; }, 1800);
    } catch {
      show(copyLabel, null, citation);
    }
  };
}
