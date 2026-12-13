/* Home page: stats, filters, item grid, detail dialog with matches & claims */
(function () {
  'use strict';
  const { h, icon, catIcon, api, toast, prettyDate, timeAgo, debounce, copyText, itemMedia, showFieldErrors, setBusy } = BUFT;

  const PER_PAGE = 12;
  const url = new URLSearchParams(location.search);
  const state = {
    status: url.get('status') === 'resolved' ? 'resolved' : 'open',
    type: ['lost', 'found'].includes(url.get('type')) ? url.get('type') : '',
    category: url.get('category') || '',
    q: url.get('q') || '',
    sort: url.get('sort') || 'newest',
    page: 1
  };
  let categories = [];
  let facets = {};

  const $ = id => document.getElementById(id);
  const results = $('results');
  const loadMoreBtn = $('load-more');
  const dialog = $('item-dialog');
  const dlgContent = $('dlg-content');

  /* ---------- URL sync (shareable filter links) ---------- */
  function syncUrl(extra) {
    const p = new URLSearchParams();
    if (state.status !== 'open') p.set('status', state.status);
    if (state.type) p.set('type', state.type);
    if (state.category) p.set('category', state.category);
    if (state.q) p.set('q', state.q);
    if (state.sort !== 'newest') p.set('sort', state.sort);
    if (extra) Object.entries(extra).forEach(([k, v]) => p.set(k, v));
    const qs = p.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    $('clear-filters').hidden = !(state.type || state.category || state.q);
  }

  /* ---------- stats ---------- */
  async function loadStats() {
    try {
      const s = await api('/api/stats');
      countUp($('stat-lost'), s.lost);
      countUp($('stat-found'), s.found);
      countUp($('stat-resolved'), s.resolved);
      $('stat-rate').textContent = s.recovery_rate + '%';
      $('crest-month').textContent = s.resolved_month;
      $('crest-rate').textContent = s.recovery_rate + '%';
    } catch (e) { /* stats are optional */ }
  }
  function countUp(el, target) {
    const n = Number(target) || 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || n < 2) { el.textContent = n; return; }
    const start = performance.now();
    const step = now => {
      const p = Math.min(1, (now - start) / 700);
      el.textContent = Math.round(n * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---------- category chips ---------- */
  function renderChips() {
    const chips = $('chips');
    const total = Object.values(facets).reduce((a, b) => a + b, 0);
    const chip = (value, label, n, ic) => h('button', {
      class: 'chip', type: 'button', 'aria-pressed': String(state.category === value),
      onclick: () => { state.category = value; reload(); }
    }, ic ? catIcon(ic) : icon('grid'), label, h('span', { class: 'n' }, n));
    chips.replaceChildren(chip('', 'All', total, null),
      ...categories.map(c => chip(c, c, facets[c] || 0, c)));
  }

  /* ---------- cards ---------- */
  function card(item, i) {
    const media = itemMedia(item, 'card-media');
    media.append(h('span', { class: 'badge ' + item.type }, item.type === 'lost' ? 'Lost' : 'Found'));
    return h('button', { class: 'card', type: 'button', style: { animationDelay: (i % PER_PAGE) * 30 + 'ms' }, onclick: () => openItem(item.id), 'aria-label': (item.type === 'lost' ? 'Lost: ' : 'Found: ') + item.title },
      media,
      h('div', { class: 'card-body' },
        h('span', { class: 'card-cat' }, catIcon(item.category), item.category),
        h('h3', {}, item.title),
        h('p', {}, item.description),
        h('div', { class: 'meta' },
          h('span', {}, icon('pin'), item.location),
          h('span', {}, icon('calendar'), prettyDate(item.event_date)),
          state.status === 'resolved' && item.resolved_at
            ? h('span', {}, icon('heart'), 'Returned ' + timeAgo(item.resolved_at))
            : h('span', {}, icon('clock'), timeAgo(item.created_at)))));
  }
  function skeletons(n) {
    return Array.from({ length: n }, () => h('div', { class: 'card skeleton', 'aria-hidden': 'true' },
      h('div', { class: 'card-media' }),
      h('div', { class: 'card-body' },
        h('div', { class: 'sk-line', style: { width: '40%' } }),
        h('div', { class: 'sk-line', style: { width: '80%', height: '16px' } }),
        h('div', { class: 'sk-line', style: { width: '95%' } }),
        h('div', { class: 'sk-line', style: { width: '60%' } }))));
  }

  /* ---------- list loading ---------- */
  let reqId = 0;
  async function loadItems(append) {
    const my = ++reqId;
    if (!append) results.replaceChildren(...skeletons(6));
    setBusy(loadMoreBtn, append, 'Loading…');
    const p = new URLSearchParams({ status: state.status, sort: state.sort, page: state.page, per_page: PER_PAGE });
    if (state.type) p.set('type', state.type);
    if (state.category) p.set('category', state.category);
    if (state.q) p.set('q', state.q);
    try {
      const data = await api('/api/items?' + p.toString());
      if (my !== reqId) return;
      facets = data.facets || {};
      renderChips();
      if (!append) results.replaceChildren();
      if (!data.items.length && !append) {
        results.replaceChildren(h('div', { class: 'empty' },
          h('div', { class: 'empty-icon' }, icon('inbox')),
          h('h3', {}, state.status === 'resolved' ? 'No reunited items match' : 'No items match your search'),
          h('p', {}, 'Try different words or filters. If you lost something, report it so finders can contact you.'),
          h('a', { class: 'btn btn-lost', href: 'report.html?type=lost' }, icon('plus'), 'Report a lost item')));
      } else {
        results.append(...data.items.map(card));
      }
      const shown = results.querySelectorAll('.card').length;
      $('results-count').textContent = data.total
        ? 'Showing ' + shown + ' of ' + data.total + ' item' + (data.total === 1 ? '' : 's')
        : '';
      loadMoreBtn.hidden = data.page >= data.pages;
    } catch (e) {
      if (my !== reqId) return;
      results.replaceChildren(h('div', { class: 'empty' },
        h('div', { class: 'empty-icon' }, icon('alert')),
        h('h3', {}, 'Could not load items'), h('p', {}, e.message),
        h('button', { class: 'btn btn-outline', type: 'button', onclick: () => loadItems() }, icon('refresh'), 'Try again')));
      loadMoreBtn.hidden = true;
    } finally {
      setBusy(loadMoreBtn, false);
    }
  }
  function reload() { state.page = 1; syncUrl(); loadItems(false); }
  loadMoreBtn.addEventListener('click', () => { state.page++; loadItems(true); });

  /* ---------- filters ---------- */
  function bindSegment(selector, key, attr) {
    const btns = document.querySelectorAll(selector);
    btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset[attr] === state[key])));
    btns.forEach(btn => btn.addEventListener('click', () => {
      state[key] = btn.dataset[attr];
      btns.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      reload();
    }));
  }
  bindSegment('[data-status]', 'status', 'status');
  bindSegment('[data-type]', 'type', 'type');

  const search = $('search');
  search.value = state.q;
  search.addEventListener('input', debounce(() => { state.q = search.value.trim(); reload(); }, 300));
  $('sort').value = state.sort;
  $('sort').addEventListener('change', e => { state.sort = e.target.value; reload(); });
  $('clear-filters').addEventListener('click', () => {
    state.type = ''; state.category = ''; state.q = ''; search.value = '';
    document.querySelectorAll('[data-type]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.type === '')));
    reload();
  });
  $('hero-search').addEventListener('submit', e => {
    e.preventDefault();
    state.q = e.target.q.value.trim();
    search.value = state.q;
    reload();
    $('browse').scrollIntoView({ behavior: 'smooth' });
  });

  /* ---------- detail dialog ---------- */
  async function openItem(id) {
    try {
      const item = await api('/api/items/' + encodeURIComponent(id));
      renderDetail(item);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      syncUrl({ item: id });
    } catch (e) {
      toast(e.message, 'error');
      syncUrl();
    }
  }

  function renderDetail(item) {
    const isLost = item.type === 'lost';
    const open = item.status === 'open';
    const media = itemMedia(item, 'dialog-media');
    const matchesBox = h('div');

    dlgContent.replaceChildren(
      media,
      h('div', { class: 'dialog-body' },
        h('div', { class: 'dialog-tools' },
          h('span', { class: 'badge ' + item.type }, isLost ? 'Lost' : 'Found'),
          item.status === 'resolved' ? h('span', { class: 'badge resolved' }, icon('heart'), 'Reunited') : null),
        h('h2', { id: 'dlg-title' }, item.title),
        h('p', { class: 'detail-desc' }, item.description),
        h('dl', { class: 'detail-meta' },
          h('div', {}, h('dt', {}, icon('grid'), 'Category'), h('dd', {}, item.category)),
          h('div', {}, h('dt', {}, icon('pin'), 'Location'), h('dd', {}, item.location)),
          h('div', {}, h('dt', {}, icon('calendar'), isLost ? 'Lost on' : 'Found on'), h('dd', {}, prettyDate(item.event_date))),
          h('div', {}, h('dt', {}, icon('clock'), 'Posted'), h('dd', {}, timeAgo(item.created_at)))),
        h('div', { class: 'dialog-tools' },
          h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => copyText(location.origin + location.pathname + '?item=' + item.id) }, icon('link'), 'Copy link'),
          h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => window.print() }, icon('print'), 'Print notice')),
        matchesBox,
        open ? claimForm(item) : h('div', { class: 'callout', style: { marginTop: '1.25rem' } }, icon('heart'), h('span', {}, 'This item has been returned to its owner.'))));

    if (open) loadMatches(item, matchesBox);
  }

  async function loadMatches(item, box) {
    try {
      const { matches } = await api('/api/items/' + item.id + '/matches');
      if (!matches.length) return;
      box.replaceChildren(
        h('div', { class: 'subhead' }, icon('sparkles'), 'Possible matches'),
        h('div', { class: 'match-list' }, matches.map(m => {
          const thumb = itemMedia(m, 'thumb');
          return h('button', { class: 'match', type: 'button', onclick: () => openItem(m.id) },
            thumb,
            h('div', { class: 'grow' }, h('b', {}, m.title), h('span', {}, (m.type === 'lost' ? 'Lost' : 'Found') + ' · ' + m.location + ' · ' + prettyDate(m.event_date))),
            h('span', { class: 'badge badge-match' }, 'Likely match'));
        })));
    } catch (e) { /* matches are optional */ }
  }

  function claimForm(item) {
    const isLost = item.type === 'lost';
    const err = h('div', { class: 'form-error', role: 'alert' });
    const submit = h('button', { class: 'btn ' + (isLost ? 'btn-found' : ''), type: 'submit' }, icon(isLost ? 'hand' : 'shield'), isLost ? 'I have this item' : 'Send ownership claim');
    const form = h('form', { class: 'claim-box', novalidate: true },
      h('h3', {}, isLost ? 'Have you found this?' : 'Is this yours?'),
      h('p', { class: 'hint' }, isLost
        ? 'Tell us where the item is now. Staff will confirm and connect you with the owner.'
        : 'Describe something only the owner would know (marks, contents, lock-screen, serial number). Staff verify before sharing any contact details.'),
      err,
      h('div', { class: 'row' },
        h('div', { class: 'field' }, h('label', { for: 'c-name' }, 'Your name ', h('span', { class: 'req' }, '*')), h('input', { id: 'c-name', name: 'name', required: true, maxlength: 100, autocomplete: 'name' })),
        h('div', { class: 'field' }, h('label', { for: 'c-sid' }, 'Student / staff ID ', h('span', { class: 'hint' }, '(optional)')), h('input', { id: 'c-sid', name: 'student_id', maxlength: 40 }))),
      h('div', { class: 'field' }, h('label', { for: 'c-contact' }, 'Phone or email ', h('span', { class: 'req' }, '*')), h('input', { id: 'c-contact', name: 'contact', required: true, maxlength: 120, placeholder: '01XXXXXXXXX or name@buft.edu.bd' })),
      h('div', { class: 'field' }, h('label', { for: 'c-msg' }, (isLost ? 'Where is it now?' : 'Proof of ownership') + ' ', h('span', { class: 'req' }, '*')), h('textarea', { id: 'c-msg', name: 'message', required: true, minlength: 10, maxlength: 1000 })),
      submit);

    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      err.textContent = '';
      setBusy(submit, true, 'Sending…');
      try {
        const res = await api('/api/items/' + item.id + '/claim', { method: 'POST', data: Object.fromEntries(new FormData(form)) });
        form.replaceWith(h('div', { class: 'success claim-box' },
          h('div', { class: 'success-icon' }, icon('check')),
          h('h3', {}, 'Request sent'),
          h('p', { class: 'hint' }, 'Staff will review it and contact you. Keep this reference to check the status:'),
          h('div', { class: 'ticket' }, h('small', {}, 'Your reference'), h('div', { class: 'ticket-code' }, res.tracking_code),
            h('div', { class: 'actions-center' },
              h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => copyText(res.tracking_code) }, icon('copy'), 'Copy'),
              h('a', { class: 'btn btn-sm', href: 'track.html?code=' + encodeURIComponent(res.tracking_code) }, icon('ticket'), 'Track it')))));
      } catch (e) {
        err.replaceChildren(icon('alert'), h('span', {}, e.message));
        showFieldErrors(form, e.fields);
        setBusy(submit, false);
      }
    });
    return form;
  }

  $('dlg-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => syncUrl());

  /* ---------- start ---------- */
  api('/api/meta').then(m => { categories = m.categories; renderChips(); }).catch(() => {});
  loadStats();
  syncUrl();
  loadItems(false);
  const deepLink = url.get('item');
  if (deepLink && /^\d+$/.test(deepLink)) openItem(deepLink);
})();
