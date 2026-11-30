export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, unknown> = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'style') el.setAttribute('style', String(v));
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'html') el.innerHTML = String(v);
    else el.setAttribute(k, String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c as Node | string);
  return el;
}

export function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

export function toast(msg: string, ms = 1800) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 300);
  }, ms);
}

export interface ModalButton {
  label: string | Node;
  class?: string;
  onClick: () => void | Promise<void>;
  keepOpen?: boolean;
  disabled?: boolean;
}

export function modal(opts: { title?: string; body?: Node | string; buttons: ModalButton[]; dismissable?: boolean; cls?: string }) {
  const card = h('div', { class: 'modal-card ' + (opts.cls ?? '') });
  const wrap = h('div', { class: 'modal' }, card);
  const close = () => wrap.remove();
  if (opts.title) card.append(h('div', { class: 'modal-title' }, opts.title));
  if (opts.body) card.append(typeof opts.body === 'string' ? h('div', { class: 'modal-body' }, opts.body) : opts.body);
  for (const b of opts.buttons) {
    const btn = h('button', { class: 'btn ' + (b.class ?? 'purple'), disabled: b.disabled }, b.label);
    btn.addEventListener('click', async () => {
      if (!b.keepOpen) close();
      await b.onClick();
    });
    card.append(btn);
  }
  if (opts.dismissable !== false) wrap.addEventListener('click', (e) => e.target === wrap && close());
  document.body.appendChild(wrap);
  return close;
}

export function confirmDialog(msg: string): Promise<boolean> {
  return new Promise((resolve) => {
    modal({
      title: 'Confirm',
      body: h('div', { class: 'modal-body pre' }, msg),
      dismissable: false,
      buttons: [
        { label: 'Yes', class: 'green', onClick: () => resolve(true) },
        { label: 'Cancel', class: 'ghost', onClick: () => resolve(false) },
      ],
    });
  });
}

/** Small DOM preview of a piece: up to 9 beads in a compact grid. */
export function pieceEl(color: string, count: number, size = 12): HTMLElement {
  const n = Math.min(count, 9);
  const cols = n <= 3 ? n : n === 4 ? 2 : 3;
  const el = h('div', { class: 'piece', style: `grid-template-columns:repeat(${cols},${size}px)` });
  for (let i = 0; i < n; i++) el.append(h('i', { class: 'bead', style: `--c:${color};width:${size}px;height:${size}px` }));
  return el;
}
