// A small fake DOM for building panels in Node: createElement, append, classList, textContent.
class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.className = ""; this._text = ""; this.dataset = {}; this.parentElement = null; }
  get classList() {
    const set = () => this.className.split(/\s+/).filter(Boolean);
    return {
      add: (...c) => { this.className = [...new Set([...set(), ...c])].join(" "); },
      remove: (...c) => { this.className = set().filter(x => !c.includes(x)).join(" "); },
      contains: c => set().includes(c),
      toggle: (c, on) => { (on ?? !set().includes(c)) ? this.classList.add(c) : this.classList.remove(c); }
    };
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map(c => (typeof c === "string" ? c : c.textContent)).join(""); }
  append(...nodes) { for (const n of nodes) { if (n && typeof n === "object") n.parentElement = this; this.children.push(n); } }
  prepend(...nodes) { this.children.unshift(...nodes); }
  /** Insert nodes right after this one in its parent, as Element#after does. */
  after(...nodes) {
    const p = this.parentElement;
    if (!p) return;
    const at = p.children.indexOf(this) + 1;
    for (const n of nodes) if (n && typeof n === "object") n.parentElement = p;
    p.children.splice(at, 0, ...nodes);
  }
  remove() { const p = this.parentElement; if (p) p.children = p.children.filter(c => c !== this); }
  setAttribute(k, v) { this[k] = v; }
  addEventListener(type, fn) { (this.listeners ??= {})[type] = [...(this.listeners?.[type] ?? []), fn]; }
  /** Fire the element's click listeners, as a reader's click would. */
  click() { const ev = { preventDefault() {}, stopPropagation() {} }; for (const fn of this.listeners?.click ?? []) fn(ev); }
  /** Class selectors only: ".a", ".a.b" or ".a:not(.b)". */
  querySelectorAll(sel) {
    const want = sel.split(",").map(s => {
      const [, base, not] = s.trim().replace(/^:scope\s*>\s*/, "").match(/^([^:]*)(?::not\(\.([\w-]+)\))?$/) ?? [];
      return { all: String(base ?? "").split(".").filter(Boolean), not };
    });
    const hit = c => want.some(w => w.all.every(x => c.classList.contains(x)) && !(w.not && c.classList.contains(w.not)));
    const out = [];
    const walk = n => { for (const c of n.children) if (typeof c === "object") { if (hit(c)) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
}

export function installDom() {
  globalThis.document = { createElement: tag => new El(tag), querySelectorAll: () => [], styleSheets: [] };
}

/** Every line of text in a built panel body, one per leaf element. */
export function lines(node) {
  const out = [];
  const walk = n => {
    const kids = n.children.filter(c => typeof c === "object");
    if (!kids.length) { const s = n.textContent.trim(); if (s) out.push(s); return; }
    if (n._text.trim()) out.push(n._text.trim());
    kids.forEach(walk);
  };
  walk(node);
  return out;
}
