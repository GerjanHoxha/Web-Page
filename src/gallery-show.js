// Home gallery slideshow: two photos side by side, crossfading to the next pair every
// 3 seconds, forever. Photos that fail to load are dropped from the loop.
const INTERVAL = 3000;
let stopCurrent = null;

export function startGalleryShow(box, items, { safeImg, esc, open }) {
  stopCurrent?.();
  let list = items.slice();
  let page = 0, timer = null, paused = false;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pages = () => Math.max(1, Math.ceil(list.length / 2));

  function build() {
    const pairs = [];
    for (let i = 0; i < list.length; i += 2) pairs.push(list.slice(i, i + 2));
    box.innerHTML = `<div class="gallery-stack">${pairs.map((pair, p) => `<div class="gallery-pair${p === page ? ' active' : ''}" aria-hidden="${p !== page}">${pair.map(g => {
      const i = list.indexOf(g);
      return `<figure class="gallery-item"><button type="button" class="gallery-open" data-i="${i}" tabindex="${p === page ? 0 : -1}" aria-label="View ${esc(g.caption || 'photo ' + (i + 1))}"><img src="${safeImg(g.url)}" alt="${esc(g.caption || '')}" referrerpolicy="no-referrer" ${p > 1 ? 'loading="lazy"' : ''}></button>${g.caption ? `<figcaption>${esc(g.caption)}</figcaption>` : ''}</figure>`;
    }).join('')}</div>`).join('')}</div>
    <div class="gallery-dots" aria-hidden="true">${pairs.map((_, p) => `<span class="${p === page ? 'on' : ''}"></span>`).join('')}</div>`;
    box.querySelectorAll('.gallery-open').forEach(btn => btn.addEventListener('click', () => open(list, Number(btn.dataset.i))));
    box.querySelectorAll('img').forEach(img => img.addEventListener('error', () => drop(img), { once: true }));
  }

  let rebuild = null;
  function drop(img) {
    const i = Number(img.closest('.gallery-open')?.dataset.i);
    if (!Number.isInteger(i) || !list[i]) return;
    list[i] = null;
    clearTimeout(rebuild);
    rebuild = setTimeout(() => {
      list = list.filter(Boolean);
      page = Math.min(page, pages() - 1);
      const section = box.closest('section');
      if (section) section.hidden = !list.length;
      build();
    }, 400);
  }

  function show(next) {
    const pairs = box.querySelectorAll('.gallery-pair');
    if (!pairs.length) return;
    page = (next + pairs.length) % pairs.length;
    pairs.forEach((el, p) => {
      el.classList.toggle('active', p === page);
      el.setAttribute('aria-hidden', String(p !== page));
      el.querySelectorAll('.gallery-open').forEach(b => { b.tabIndex = p === page ? 0 : -1; });
    });
    box.querySelectorAll('.gallery-dots span').forEach((d, p) => d.classList.toggle('on', p === page));
  }

  const tick = () => {
    if (!document.body.contains(box)) { clearInterval(timer); return; }
    if (!paused && !document.hidden) show(page + 1);
  };
  build();
  if (!reduced) timer = setInterval(tick, INTERVAL);
  const pause = () => { paused = true; };
  const resume = () => { paused = false; };
  box.addEventListener('mouseenter', pause);
  box.addEventListener('mouseleave', resume);
  box.addEventListener('focusin', pause);
  box.addEventListener('focusout', resume);
  stopCurrent = () => { clearInterval(timer); clearTimeout(rebuild); };
}
