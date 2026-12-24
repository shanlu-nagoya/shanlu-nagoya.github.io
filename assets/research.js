// Both project pages use the same controls. Keep links shareable in either language.
(() => {
  const root = document.documentElement;
  const nav = document.querySelector('nav');
  const menu = nav.querySelector('.menu');
  const links = nav.querySelector('.nav-items');
  const lang = nav.querySelector('.lang-btn');
  const motion = document.querySelector('.motion');
  const narrow = matchMedia('(max-width: 49rem)');

  function closeNav() {
    menu.setAttribute('aria-expanded', 'false');
  }
  function layout() {
    closeNav();
    if (narrow.matches) lang.after(menu, links);
    else lang.before(menu, links);
  }
  layout();
  narrow.addEventListener('change', layout);
  menu.addEventListener('click', () => {
    menu.setAttribute('aria-expanded', menu.getAttribute('aria-expanded') !== 'true');
  });
  nav.addEventListener('click', e => {
    if (e.target.closest('a')) closeNav();
  });
  ['click', 'focusin'].forEach(type => document.addEventListener(type, e => {
    if (!nav.contains(e.target)) closeNav();
  }));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      closeNav();
      menu.focus();
    }
  });

  function translate(ja) {
    root.lang = ja ? 'ja' : 'en';
    document.title = document.querySelector('h1 [lang=' + root.lang + ']').textContent + ' | Shan Lu';
    nav.setAttribute('aria-label', ja ? 'メイン' : 'Main');
    menu.setAttribute('aria-label', ja ? 'メニュー' : 'Menu');
    if (motion) motion.setAttribute('aria-label', ja ? '光のアニメーションを一時停止' : 'Pause light animation');
    document.querySelectorAll('a[data-local]').forEach(a => {
      const url = new URL(a.href);
      if (ja) url.searchParams.set('lang', 'ja');
      else url.searchParams.delete('lang');
      a.href = url.href;
    });
  }
  function revealTimeline() {
    const timeline = document.querySelector('.eras');
    if (timeline && location.hash === '#evolution') timeline.open = true;
  }
  revealTimeline();
  addEventListener('hashchange', revealTimeline);
  translate(new URL(location.href).searchParams.get('lang') === 'ja');
  lang.addEventListener('click', () => {
    const url = new URL(location.href);
    const ja = root.lang === 'en';
    translate(ja);
    if (ja) url.searchParams.set('lang', 'ja');
    else url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  });
  if (motion) motion.addEventListener('click', () => {
    motion.setAttribute('aria-pressed', motion.closest('figure').classList.toggle('paused'));
  });
})();
