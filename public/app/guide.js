// ══ THE CONTROL GUIDE ══ — the one way this experience tells a visitor what to do, in the hall, the exhibits and the mosques.
//   bar     along the bottom: [key] what it does. One sentence above it when the thing itself needs explaining
//   prompt  beside a thing: the one key (or tap) that opens it
// Every size comes from --g-fs in index.html, so all of it is the same size everywhere. Never set a font size on a guide anywhere else.
// Everything that looks like a key is one: pressing it on screen presses it for real, because people do try.
const _q = new URLSearchParams(location.search);
// Mobile = coarse primary pointer AND no fine pointer anywhere, so touchscreen laptops keep the desktop experience.
// `?mobile=1` / `?desktop=1` force a mode for local testing.
export const isMobile = _q.get('mobile') === '1' ? true : _q.get('desktop') === '1' ? false
  : window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches;
document.documentElement.classList.toggle('touch', isMobile);

// ══ KEYS AND GESTURES ══
const CODE = { W: 'KeyW', A: 'KeyA', S: 'KeyS', D: 'KeyD', '←': 'ArrowLeft', '→': 'ArrowRight', '↑': 'ArrowUp', '↓': 'ArrowDown', Space: 'Space', Esc: 'Escape', Shift: 'ShiftLeft' };
const icon = (d) => `<svg class="g-icon" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS = {
  '@tap': icon('<path d="M18 11v-1a2 2 0 0 0-4 0M14 10V9a2 2 0 0 0-4 0v1M10 9.5V4a2 2 0 0 0-4 0v10M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>'),
  '@drag': icon('<path d="M3 12h18M7 7.5L2.5 12 7 16.5M17 7.5l4.5 4.5-4.5 4.5"/>'),
  '@joystick': icon('<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="4" fill="currentColor"/>'),
  '@back': icon('<path d="M10 5l-7 7 7 7M3.5 12H21"/>'),
  '@close': icon('<path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/>'),
  '@reload': icon('<path d="M20 12a8 8 0 1 1-2.6-5.9M20.5 3v4.6h-4.6"/>'),
};
const cap = (k) => ICONS[k] || `<kbd class="g-key"${CODE[k] ? ` data-code="${CODE[k]}"` : ''}>${k}</kbd>`;
export const caps = (s) => `<span class="g-keys">${s.split(' ').map(cap).join('')}</span>`;

const send = (type, code) => document.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true }));
const down = new Map();   // pointer id → { code, t }
const lift = (e) => { const d = down.get(e.pointerId); if (!d) return; down.delete(e.pointerId); setTimeout(() => send('keyup', d.code), Math.max(0, 130 - (performance.now() - d.t))); };   // held for a few frames at least: the loops read keys once a frame
document.addEventListener('pointerdown', (e) => {
  const el = e.target instanceof Element && e.button <= 0 ? e.target.closest('[data-code]') : null; if (!el) return;
  e.preventDefault(); down.set(e.pointerId, { code: el.dataset.code, t: performance.now() }); send('keydown', el.dataset.code);
});
document.addEventListener('click', (e) => {               // pressed without a pointer: a screen reader, voice control
  const el = e.detail === 0 && e.target instanceof Element ? e.target.closest('[data-code]') : null; if (el) { send('keydown', el.dataset.code); setTimeout(() => send('keyup', el.dataset.code), 130); }
});
document.addEventListener('pointerup', lift); document.addEventListener('pointercancel', lift);
// Keys light up as they are pressed, on screen or off
const light = (code, on) => { for (const el of document.querySelectorAll(`.g-key[data-code="${code}"]`)) el.classList.toggle('on', on); };
document.addEventListener('keydown', (e) => { if (!e.repeat && e.code) light(e.code, true); });
document.addEventListener('keyup', (e) => { if (e.code) light(e.code, false); });

// ══ THE BAR ══
//   items  [keys, what it does, { main, go }]   keys: 'W A S D', 'Esc', '@tap' …   main: the thing to do next   go: a key to press or a function to
//          run when the item itself is pressed; an item with a single real key presses that key
//   line   one short sentence, or { title, text }
const esc = (s) => { const d = document.createElement('i'); d.textContent = s; return d.innerHTML; };
export function fill(el, items, line = '') {
  const sig = JSON.stringify([items.map((i) => [i[0], i[1], !!i[2]?.main]), line]); if (el._sig !== sig) {
    el._sig = sig; el.classList.add('g-bar');
    const words = !line ? '' : typeof line === 'string' ? `<p class="g-line">${esc(line)}</p>` : `<p class="g-line"><b>${esc(line.title)}</b>${line.text ? `<span>${esc(line.text)}</span>` : ''}</p>`;
    el.innerHTML = `${words}<div class="g-items">${items.map(([k, label, o = {}], i) => {
      const code = typeof o.go === 'string' ? CODE[o.go] : !o.go && k && !k.includes(' ') ? CODE[k] : null, press = code || typeof o.go === 'function', tag = press ? 'button' : 'span';
      return `<${tag} class="g-item${o.main ? ' main' : ''}"${press ? ' type="button" tabindex="-1"' : ''}${code ? ` data-code="${code}"` : ''} data-i="${i}">${k ? caps(k) : ''}<span>${esc(label)}</span></${tag}>`;
    }).join('')}</div>`;
    if (!el._wired) { el._wired = true; el.addEventListener('click', (e) => { const b = e.target.closest('.g-item'), go = b && el._items[b.dataset.i]?.[2]?.go; if (typeof go !== 'function') return; e.stopPropagation(); b.blur(); go(); }); }
  }
  el._items = items;   // the functions may be new even when the words are not
}
// The exhibits' bar. One exhibit is open at a time, so they share it; while it shows, the walking guide stands aside.
const elBar = document.getElementById('guide-bar');
export const bar = {
  show(items, line) { fill(elBar, items, line); elBar.classList.add('visible'); document.body.classList.add('guide-on'); },
  hide() { elBar.classList.remove('visible'); document.body.classList.remove('guide-on'); },
};

// ══ THE PROMPT ══  label: what happens, e.g. 'Open'.   or: another way to do it, said quietly
export const prompt = (label, or = 'or click') => `${isMobile ? ICONS['@tap'] : caps('Space')}<span>${esc(label)}</span>${or ? `<small>${esc(or)}</small>` : ''}`;

// ══ THE WALKING GUIDE ══ the hall's and the mosques' bar. It steps back once the visitor is under way and returns when they stand still.
export function walking(el, items, line) {
  fill(el, items, line); let busy = 0, still = 0, easy = false;
  return (dt, active) => {
    if (active) { busy += dt; still = 0; } else still += dt;
    const want = easy ? still < 6 : busy > 4; if (want === easy) return;
    easy = want; busy = 0; el.classList.toggle('easy', easy);
  };
}
export const WALK = isMobile ? [['@joystick', 'Push to walk'], ['@drag', 'Swipe to look']] : [['W A S D', 'Walk'], ['← →', 'Look around']];
