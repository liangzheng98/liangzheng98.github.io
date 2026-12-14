const root = document.documentElement;
const one = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));
const language = one('#language');
const chinese = root.lang === 'zh-CN';
const sections = all('main section');
const anchors = all('#nav a');
const motion = window.siteMotion;
let pendingFrame, renderedSearch;
function highlight() {
  pendingFrame = 0;
  const bottom = innerHeight + scrollY >= root.scrollHeight - 3;
  const readingLine = Math.max(125, innerHeight / 3);
  const current = bottom ? sections.at(-1) : sections.filter(s => s.getBoundingClientRect().top <= readingLine).pop() || sections[0];
  const active = anchors.find(a => a.hash === '#' + current.id);
  if (!active?.hasAttribute('aria-current')) motion.mark(active);
}
function scheduleHighlight() {
  if (!pendingFrame) pendingFrame = requestAnimationFrame(highlight);
}
window.addEventListener('scroll', scheduleHighlight, {passive:true});
window.addEventListener('resize', scheduleHighlight);
window.addEventListener('pageshow', highlight);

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
  renderedSearch = location.search;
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
  if (url.href === location.href) return;
  history.pushState(null, '', url);
  renderLists();
  motion.enter(one(sectionId === 'news' ? '#news-list' : '#paper-list'), false);
}
filters.forEach(button => button.onclick = () => navigate('publications', {
  author: button.dataset.filter === 'first' ? 'first' : null, papers: null
}));
year.onchange = () => navigate('publications', {year: year.value, papers: null});
one('#empty button').onclick = () => {
  navigate('publications', {year: null, author: null, papers: null});
  filters[0].focus({preventScroll: true});
};
window.addEventListener('popstate', () => {
  if (renderedSearch !== location.search) renderLists();
});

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
language.onclick = () => {
  language.search = location.search;
  language.hash = location.hash;
};
labelCitations();
renderLists();
motion.keepPosition('main h2, .themes article, .tools, .paper, .entry, .pagination',{choose:readingAnchor});
refreshCitations();

// One shared page view per production document load. Filtering and pagination
// only change history, so they never make another request.
async function countPageView() {
  if (location.origin !== 'https://liangzheng98.github.io' ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1' ||
      /bot\b|crawler|spider|Google-InspectionTool|HeadlessChrome/i.test(navigator.userAgent)) return;
  // Honor opt-outs saved before the footer controls were removed.
  try {
    if (localStorage.getItem('exclude-page-views') === '1') return;
  } catch { /* Storage may be unavailable. */ }
  try {
    // Report the visit without reading or rendering the running total.
    await fetch('https://lz98-profile-stats-82a48.chippersouffle8.chatgpt.site/v1/view', {
      method: 'POST', body: 'profile-v1',
      credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
      signal: AbortSignal.timeout(8000)
    });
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
    const names = authors.cloneNode(true);
    names.querySelectorAll('.corresponding').forEach(mark => mark.remove());
    const citation = names.textContent + ' (' + paper.dataset.year + '). ' + title + '. ' +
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
