/* =====================================================================
   BUFT Lost & Found Hub — shared helpers used by every page
   ===================================================================== */
(function () {
  'use strict';

  const TOKEN_KEY = 'buft_admin_token';
  const THEME_KEY = 'buft_theme';

  /* ---------- icon set (24×24, stroke-based) ---------- */
  const ICONS = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    upload: '<path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>',
    download: '<path d="M12 4v12m0 0-4.5-4.5M12 16l4.5-4.5"/><path d="M4 20h16"/>',
    activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.7-8.7M16 7l3 3M14 9l2 2"/>',
    link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
    sparkles: '<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    arrowRight: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    chart: '<path d="M3 3v18h18"/><path d="M8 17v-5M13 17V8M18 17v-9"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    hand: '<path d="M7 11V5.5a1.5 1.5 0 0 1 3 0V10m0-5V3.5a1.5 1.5 0 0 1 3 0V10m0-4.5a1.5 1.5 0 0 1 3 0V11m0-3.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.9-2.5L3.3 14a1.5 1.5 0 0 1 2.4-1.8L7 14"/>',
    heart: '<path d="M12 20s-7.5-4.5-9.3-9.2C1.5 7.5 3.6 4 7 4c2 0 3.4 1 5 3 1.6-2 3-3 5-3 3.4 0 5.5 3.5 4.3 6.8C19.5 15.5 12 20 12 20z"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    ticket: '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M13 6v2M13 11v2M13 16v2"/>',
    print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    // Category icons
    headphones: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/>',
    idcard: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16a3 3 0 0 1 6 0M14 10h4M14 14h3"/>',
    book: '<path d="M4 19V5a2 2 0 0 1 2-2h14v14H6a2 2 0 0 0-2 2 2 2 0 0 0 2 2h14"/>',
    backpack: '<path d="M5 10a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v10a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="M9 5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1M8 21v-5h8v5M8 13h8"/>',
    shirt: '<path d="M20.4 6.5 16 3.5a4 4 0 0 1-8 0L3.6 6.5a1 1 0 0 0-.4 1.3l1.4 2.6a1 1 0 0 0 1.3.4L7 10.3V20a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-9.7l1.1.5a1 1 0 0 0 1.3-.4l1.4-2.6a1 1 0 0 0-.4-1.3z"/>',
    wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><path d="M3 7h16a2 2 0 0 1 2 2v3h-5a2 2 0 0 0 0 4h5"/>',
    bottle: '<path d="M10 2h4M10 2v3L8 8v12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V8l-2-3V2"/><path d="M8 12h8"/>'
  };

  const CAT_ICONS = {
    'Electronics': 'headphones',
    'ID & Cards': 'idcard',
    'Books & Stationery': 'book',
    'Bags': 'backpack',
    'Clothing & Accessories': 'shirt',
    'Keys': 'key',
    'Wallet & Money': 'wallet',
    'Water Bottle & Lunch Box': 'bottle',
    'Other': 'box'
  };

  function icon(name, cls) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
    svg.innerHTML = ICONS[name] || ICONS.box; // trusted constant markup only
    return svg;
  }
  const catIcon = (category, cls) => icon(CAT_ICONS[category] || 'box', cls);

  /** Replaces every <span data-icon="name"> in static HTML with the SVG. */
  function hydrateIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(el => {
      if (!el.firstChild) el.append(icon(el.dataset.icon));
    });
  }

  /* ---------- tiny DOM builder (textContent only: user data can't inject HTML) ---------- */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }

  /* ---------- API ---------- */
  /** '/api/items?status=open' -> 'api.php?route=%2Fapi%2Fitems&status=open' */
  function buildApiUrl(path) {
    const parsed = new URL(path, window.location.origin);
    const params = new URLSearchParams(parsed.search);
    params.set('route', parsed.pathname);
    return 'api.php?' + params.toString();
  }

  async function api(path, opts) {
    const { method = 'GET', data, auth = false, raw = false } = opts || {};
    const headers = { 'Accept': 'application/json' };
    let body;
    if (data instanceof FormData) {
      body = data;
    } else if (data) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      body = new URLSearchParams(data).toString();
    }
    if (auth) {
      const t = getToken();
      if (t) { headers['Authorization'] = 'Bearer ' + t; headers['X-Auth-Token'] = t; }
    }
    let res;
    try {
      res = await fetch(buildApiUrl(path), { method, headers, body, credentials: 'same-origin' });
    } catch (e) {
      const err = new Error('Cannot reach the server. Check that Apache is running in XAMPP.');
      err.status = 0;
      throw err;
    }
    if (raw && res.ok) return res;
    let json = null;
    try { json = await res.json(); } catch (e) { /* not JSON */ }
    if (!res.ok) {
      const err = new Error((json && json.error) || 'Server error (' + res.status + '). Check that Apache and MySQL are running in XAMPP.');
      err.status = res.status;
      err.fields = (json && json.fields) || {};
      throw err;
    }
    return json;
  }

  function getToken() { try { return sessionStorage.getItem(TOKEN_KEY); } catch (e) { return null; } }
  function setToken(t) { try { t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ } }

  /* ---------- feedback ---------- */
  function toast(msg, type) {
    let wrap = document.querySelector('.toasts');
    if (!wrap) {
      wrap = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
      document.body.append(wrap);
    }
    const t = h('div', { class: 'toast ' + (type || '') }, icon(type === 'error' ? 'alert' : 'check'), h('span', {}, msg));
    wrap.append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 220); }, 3600);
  }

  /** Accessible replacement for window.confirm(). Resolves true/false. */
  function confirmDialog({ title, message, confirmText = 'Confirm', danger = false }) {
    return new Promise(resolve => {
      const dlg = h('dialog', { 'aria-labelledby': 'cf-title', style: { width: 'min(440px, calc(100% - 2rem))' } });
      const done = v => { dlg.close(); dlg.remove(); resolve(v); };
      dlg.append(h('div', { class: 'confirm-body' },
        h('h3', { id: 'cf-title' }, title),
        h('p', {}, message),
        h('div', { class: 'confirm-actions' },
          h('button', { class: 'btn btn-outline', type: 'button', onclick: () => done(false) }, 'Cancel'),
          h('button', { class: 'btn ' + (danger ? 'btn-danger' : ''), type: 'button', onclick: () => done(true) }, confirmText))));
      dlg.addEventListener('cancel', e => { e.preventDefault(); done(false); });
      document.body.append(dlg);
      dlg.showModal();
      dlg.querySelector('.btn-outline').focus();
    });
  }

  /** Shows server-side field errors next to the matching inputs. */
  function showFieldErrors(form, fields) {
    form.querySelectorAll('.field.invalid').forEach(f => f.classList.remove('invalid'));
    form.querySelectorAll('.field-error').forEach(e => { e.textContent = ''; });
    let first = null;
    Object.entries(fields || {}).forEach(([name, msg]) => {
      const input = form.querySelector('[name="' + name + '"]');
      if (!input) return;
      const field = input.closest('.field');
      if (field) {
        field.classList.add('invalid');
        let box = field.querySelector('.field-error');
        if (!box) { box = h('div', { class: 'field-error' }); field.append(box); }
        box.textContent = msg;
      }
      input.setAttribute('aria-invalid', 'true');
      if (!first) first = input;
    });
    if (first) first.focus({ preventScroll: false });
  }
  function clearFieldError(e) {
    const field = e.target.closest && e.target.closest('.field.invalid');
    if (field) {
      field.classList.remove('invalid');
      const box = field.querySelector('.field-error');
      if (box) box.textContent = '';
      e.target.removeAttribute('aria-invalid');
    }
  }

  function setBusy(btn, busy, label) {
    if (busy) {
      btn.dataset.label = btn.dataset.label || btn.innerHTML;
      btn.disabled = true;
      btn.replaceChildren(h('span', { class: 'spinner', 'aria-hidden': 'true' }), label || 'Please wait…');
    } else {
      btn.disabled = false;
      if (btn.dataset.label) btn.innerHTML = btn.dataset.label; // restores our own trusted markup
    }
  }

  /* ---------- formatting ---------- */
  function parseDate(s) {
    if (!s) return null;
    const d = new Date(String(s).replace(' ', 'T'));
    return isNaN(d) ? null : d;
  }
  function prettyDate(s) {
    const d = parseDate(s);
    return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : (s || '');
  }
  function prettyDateTime(s) {
    const d = parseDate(s);
    return d ? d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : (s || '');
  }
  function timeAgo(s) {
    const d = parseDate(s);
    if (!d) return '';
    const sec = (Date.now() - d.getTime()) / 1000;
    if (sec < 60) return 'just now';
    const units = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
    for (const [n, u] of units) {
      const v = Math.floor(sec / n);
      if (v >= 1) return v + ' ' + u + (v > 1 ? 's' : '') + ' ago';
    }
    return 'just now';
  }
  function todayISO() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }
  function debounce(fn, ms) {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('Copied to clipboard', 'success'); }
    catch (e) { window.prompt('Copy this:', text); }
  }
  function fillSelect(select, values, placeholder) {
    select.replaceChildren();
    if (placeholder) select.append(h('option', { value: '' }, placeholder));
    values.forEach(v => select.append(h('option', { value: v }, v)));
  }

  /** Photo or tinted category placeholder for an item. */
  function itemMedia(item, cls) {
    const box = h('div', { class: cls + (item.photo_url ? '' : ' ph-' + item.type) });
    if (item.photo_url) box.append(h('img', { src: item.photo_url, alt: item.title, loading: 'lazy' }));
    else box.append(cls.includes('card-media') ? h('div', { class: 'ph-icon' }, catIcon(item.category)) : catIcon(item.category));
    return box;
  }

  /* ---------- theme ---------- */
  function currentTheme() { return document.documentElement.getAttribute('data-theme') || 'light'; }
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* ignore */ }
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
      btn.replaceChildren(icon(t === 'dark' ? 'sun' : 'moon'));
      btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      btn.title = btn.getAttribute('aria-label');
    });
  }

  /* ---------- page chrome ---------- */
  function initChrome() {
    hydrateIcons();
    applyTheme(currentTheme());
    document.querySelectorAll('[data-theme-toggle]').forEach(b =>
      b.addEventListener('click', () => applyTheme(currentTheme() === 'dark' ? 'light' : 'dark')));

    const menuBtn = document.querySelector('.menu-btn');
    const nav = document.getElementById('main-nav');
    if (menuBtn && nav) {
      menuBtn.addEventListener('click', () => {
        const open = nav.classList.toggle('open');
        menuBtn.setAttribute('aria-expanded', String(open));
      });
      nav.addEventListener('click', e => { if (e.target.closest('a')) { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); } });
    }
    document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
    document.addEventListener('input', clearFieldError);
  }

  window.BUFT = {
    h, icon, catIcon, hydrateIcons, api, toast, confirmDialog, showFieldErrors, setBusy,
    prettyDate, prettyDateTime, timeAgo, todayISO, debounce, copyText, fillSelect, itemMedia,
    getToken, setToken, CAT_ICONS, ICONS
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initChrome);
  else initChrome();
})();
