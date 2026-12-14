(() => {
const root = document.documentElement;
const one = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));
const nav = one('#nav');
const menu = one('#menu');
const theme = one('#theme');
const language = one('#language');
const chinese = root.lang === 'zh-CN';
menu.hidden = theme.hidden = false;

function setMenu(open) {
  if (open === nav.classList.contains('open')) return;
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.onclick = () => setMenu(!nav.classList.contains('open'));
matchMedia('(max-width: 800px)').addEventListener('change', () => setMenu(false));
document.addEventListener('click', e => {
  if (!menu.contains(e.target)) setMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});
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
setDark(root.classList.contains('dark'));
window.addEventListener('pageshow', e => {
  if (!e.persisted) return;
  setMenu(false);
  try { setDark(localStorage.getItem('appearance') === 'dark'); } catch {}
});
theme.onclick = () => {
  setDark(!root.classList.contains('dark'));
  try { localStorage.setItem('appearance', root.classList.contains('dark') ? 'dark' : 'light'); } catch {}
};

// Transitions never gate navigation. A second click immediately replaces the first effect.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const effects = new WeakMap();
function animate(node, frames, duration) {
  effects.get(node)?.cancel();
  if (reduced.matches || !node.animate) return;
  effects.set(node, node.animate(frames, {duration, easing:'cubic-bezier(.22,.65,.3,1)'}));
}
function enter(node, lift = true) {
  if (!node || node.hidden) return;
  animate(node, lift
    ? [{opacity:.48, transform:'translateY(4px)'}, {opacity:1, transform:'none'}]
    : [{opacity:.58}, {opacity:1}], lift ? 185 : 145);
}
// Place the indicator immediately on load and scroll restoration, including a cached document.
let interactive = false;
window.addEventListener('pageshow', () => requestAnimationFrame(() => { interactive = true; }));
window.addEventListener('pagehide', () => { interactive = false; });
function mark(link, current = 'location') {
  if (!link || link.querySelector('.nav-line')) return;
  const group = link.parentElement;
  let line = group.querySelector('.nav-line');
  if (!line) {
    line = document.createElement('span');
    line.className = 'nav-line';
    line.setAttribute('aria-hidden','true');
  }
  const before = interactive && line.isConnected && line.getBoundingClientRect();
  effects.get(line)?.cancel();
  if (line.parentElement) line.parentElement.removeAttribute('aria-current');
  link.setAttribute('aria-current',current);
  link.append(line);
  if (before?.width) {
    const after = line.getBoundingClientRect();
    if (after.width) animate(line, [
      {transform:'translateX('+(before.left-after.left)+'px) scaleX('+before.width/after.width+')', transformOrigin:'left'},
      {transform:'none', transformOrigin:'left'}
    ], 210);
  }
}
mark(nav.querySelector('[aria-current]'),'page');

function primaryClick(e) {
  return !e.defaultPrevented && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
}
function onRouteClick(selector, follow) {
  for (const link of all(selector)) link.addEventListener('click', e => {
    if (!primaryClick(e)) return;
    e.preventDefault();
    follow(link);
  });
}
function scrollToSection(target) {
  const behavior = reduced.matches ? 'instant' : 'smooth';
  const distance = Math.abs(target.getBoundingClientRect().top - one('header').offsetHeight);
  // Skip long scrolls and fade the live content, leaving the header interactive.
  if (distance > innerHeight && !reduced.matches) {
    target.scrollIntoView({block:'start',behavior:'instant'});
    enter(one('main'),false);
  } else {
    target.scrollIntoView({block:'start',behavior});
  }
}
for (const link of all('.skip, .brand, #nav a, footer a')) {
  if (!link.hash || link.pathname !== location.pathname) continue;
  const target = document.getElementById(link.hash.slice(1));
  if (!target) continue;
  link.addEventListener('click', e => {
    if (!primaryClick(e)) return;
    e.preventDefault();
    setMenu(false);
    // Skip links and the footer must not overwrite a tool or game route.
    if (link.closest('header') && link.href !== location.href) history.pushState(null,'',link.href);
    if (target !== document.body) {
      if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
      target.focus({preventScroll:true});
    }
    scrollToSection(target);
  });
}

// Use the same visible row or panel across translated documents, whose text may wrap differently.
function keepPosition(selector, {choose, reserve} = {}) {
  const items = () => all(selector);
  language.addEventListener('click', e => {
    if (!primaryClick(e)) return;
    const nodes = items();
    const top = one('header').getBoundingClientRect().bottom;
    const anchor = scrollY < 1 ? null : choose ? choose() : nodes.find(node => {
      const box = node.getBoundingClientRect();
      return box.height && box.bottom > top && box.top < innerHeight;
    });
    try {
      sessionStorage.setItem('language-position',JSON.stringify({
        url:language.href, item:nodes.indexOf(anchor), top:anchor?.getBoundingClientRect().top, y:scrollY
      }));
    } catch {}
  });
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem('language-position'));
    sessionStorage.removeItem('language-position');
  } catch {}
  if (saved?.url !== location.href) return;
  const align = () => {
    const node = items()[saved.item];
    const y = node ? scrollY + node.getBoundingClientRect().top - saved.top : saved.y;
    if (!Number.isFinite(y) || Math.abs(y-scrollY) <= 1) return;
    reserve?.(y);
    window.scrollTo({top:y,behavior:'instant'});
  };
  align();
  // A pending URL fragment can still move the viewport during the first layout.
  window.addEventListener('pageshow',align,{once:true});
}
window.siteMotion = {enter, mark, scrollToSection, keepPosition, onRouteClick};
// Animate the real document, so links and controls work throughout the transition.
if ('onpagereveal' in window) {
  window.addEventListener('pagereveal', e => {
    if (e.viewTransition) enter(one('main'),false);
  });
} else if (document.referrer.startsWith(location.origin+'/') &&
           performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
  enter(one('main'),false);
}

})();
