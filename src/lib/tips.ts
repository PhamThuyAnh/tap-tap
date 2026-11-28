/* Tooltips for buttons (data-tip): one floating label in <body>, placed below the control (above if there is no room below)
   and kept inside the window, so it is never cut by the screen edge, a sticky bar or a card. Hover shows it after 350 ms,
   keyboard focus at once; pointer down or Esc hide it, scrolling moves it with its control. This covers every data-tip in
   the app, including the explanations on metronome setting rows. */
export function installTips(): void {
  if (typeof document === 'undefined' || document.documentElement.classList.contains('tt-tips-js')) return;
  document.documentElement.classList.add('tt-tips-js');
  let tip: HTMLDivElement | null = null;
  let cur: Element | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const el = (): HTMLDivElement => {
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'tt-tip';
      tip.setAttribute('role', 'tooltip');
      document.body.appendChild(tip);
    }
    return tip;
  };
  const target = (n: EventTarget | null): Element | null => (n instanceof Element ? n.closest('[data-tip]') : null);
  function hide(): void {
    clearTimeout(timer);
    cur = null;
    if (tip) tip.classList.remove('is-on');
  }
  function place(t: Element): void {
    const e = el();
    const text = t.getAttribute('data-tip');
    if (!text) return hide();
    e.textContent = text;
    e.classList.add('is-on');
    const r = t.getBoundingClientRect();
    const w = e.offsetWidth;
    const hh = e.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 8;
    const below = r.bottom + gap + hh <= vh - 6;
    let y = below ? r.bottom + gap : r.top - gap - hh;
    if (!below && y < 6) y = Math.min(vh - hh - 6, r.bottom + gap);
    const x = Math.max(6, Math.min(vw - w - 6, r.left + r.width / 2 - w / 2));
    e.style.left = Math.round(x) + 'px';
    e.style.top = Math.round(y) + 'px';
    e.classList.toggle('is-above', !below);
  }
  function show(t: Element, now?: boolean): void {
    clearTimeout(timer);
    cur = t;
    timer = setTimeout(
      () => {
        if (cur === t && document.body.contains(t)) place(t);
      },
      now ? 0 : 350,
    );
  }
  document.addEventListener(
    'pointerover',
    (e) => {
      if (e.pointerType === 'touch') return;
      const t = target(e.target);
      if (t && t !== cur) show(t);
      else if (!t && cur) hide();
    },
    true,
  );
  document.addEventListener(
    'pointerout',
    (e) => {
      const t = target(e.target);
      if (t && t === cur && !(e.relatedTarget instanceof Node && t.contains(e.relatedTarget))) hide();
    },
    true,
  );
  document.addEventListener(
    'focusin',
    (e) => {
      const t = target(e.target);
      if (t && t.matches(':focus-visible')) show(t, true);
    },
    true,
  );
  document.addEventListener('focusout', () => hide(), true);
  document.addEventListener('pointerdown', hide, true);
  /* scrolling only moves the label with its control (it hides once the control leaves the window) */
  document.addEventListener(
    'scroll',
    () => {
      if (!cur || !tip || !tip.classList.contains('is-on')) return;
      const r = cur.getBoundingClientRect();
      if (
        r.bottom < 0 ||
        r.top > window.innerHeight ||
        r.right < 0 ||
        r.left > window.innerWidth ||
        !document.body.contains(cur)
      )
        hide();
      else place(cur);
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') hide();
    },
    true,
  );
}
