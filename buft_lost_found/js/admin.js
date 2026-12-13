/* Staff dashboard: sign-in, overview analytics, moderation, claims, activity, account */
(function () {
  'use strict';
  const { h, icon, catIcon, api, toast, confirmDialog, showFieldErrors, setBusy, prettyDate, prettyDateTime, timeAgo, debounce, itemMedia, getToken, setToken } = BUFT;

  const app = document.getElementById('app');
  const dialog = document.getElementById('admin-dialog');
  const dlgContent = document.getElementById('ad-content');
  document.getElementById('ad-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

  const VIEWS = [
    { key: 'overview', label: 'Overview', icon: 'chart' },
    { group: 'Reports' },
    { key: 'pending', label: 'Pending review', icon: 'inbox', count: s => s.items.pending },
    { key: 'open', label: 'Live on board', icon: 'grid' },
    { key: 'resolved', label: 'Returned', icon: 'heart' },
    { key: 'rejected', label: 'Rejected', icon: 'x' },
    { key: 'all', label: 'All reports', icon: 'filter' },
    { group: 'Requests' },
    { key: 'claims', label: 'Claims & responses', icon: 'shield', count: s => s.pending_claims },
    { group: 'System' },
    { key: 'activity', label: 'Activity log', icon: 'activity' },
    { key: 'account', label: 'Account', icon: 'user' }
  ];
  const STATUS_LABEL = { pending: 'Pending', open: 'Live', resolved: 'Returned', rejected: 'Rejected' };

  let me = null;
  let summary = null;
  let current = (location.hash || '#overview').slice(1);
  if (!VIEWS.some(v => v.key === current)) current = 'overview';

  /** Admin API call: a 401 sends the person back to the sign-in form. */
  async function adminCall(path, opts) {
    try {
      return await api(path, Object.assign({ auth: true }, opts));
    } catch (e) {
      if (e.status === 401) {
        setToken(null);
        showLogin(e.message);
      }
      throw e;
    }
  }

  /* ================================================================ */
  /* Sign in                                                           */
  /* ================================================================ */
  function showLogin(notice) {
    const err = h('div', { class: 'form-error', role: 'alert' });
    if (notice) err.replaceChildren(icon('alert'), h('span', {}, notice));
    const pw = h('input', { id: 'password', name: 'password', type: 'password', required: true, autocomplete: 'current-password' });
    const toggle = h('button', { type: 'button', 'aria-label': 'Show password', onclick: () => {
      const show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      toggle.replaceChildren(icon(show ? 'eyeOff' : 'eye'));
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    } }, icon('eye'));
    const btn = h('button', { class: 'btn btn-block btn-lg', type: 'submit' }, icon('lock'), 'Sign in');

    const form = h('form', { novalidate: true },
      err,
      h('div', { class: 'field' }, h('label', { for: 'username' }, 'Username'),
        h('input', { id: 'username', name: 'username', required: true, autocomplete: 'username' })),
      h('div', { class: 'field' }, h('label', { for: 'password' }, 'Password'), h('div', { class: 'pw-field' }, pw, toggle)),
      btn);

    form.addEventListener('submit', async e => {
      e.preventDefault();
      err.replaceChildren();
      setBusy(btn, true, 'Signing in…');
      try {
        const res = await api('/api/admin/login', { method: 'POST', data: Object.fromEntries(new FormData(form)) });
        setToken(res.token);
        me = res.admin;
        showDashboard();
      } catch (ex) {
        err.replaceChildren(icon('alert'), h('span', {}, ex.message));
        setBusy(btn, false);
        pw.select();
      }
    });

    app.replaceChildren(h('div', { class: 'auth-wrap' },
      h('div', { class: 'panel auth-card' },
        h('img', { class: 'logo-plate', src: 'assets/img/buft-logo.png', alt: 'BUFT crest' }),
        h('h1', { style: { fontSize: '1.7rem' } }, 'Staff sign in'),
        h('p', { class: 'hint' }, 'Lost & Found office · authorised staff only'),
        form,
        h('p', { class: 'hint', style: { marginTop: '1.25rem', fontSize: '.78rem' } }, icon('shield'), ' Sessions expire automatically. Repeated failed attempts are temporarily blocked.'))));
    form.querySelector('#username').focus();
  }

  /* ================================================================ */
  /* Shell                                                             */
  /* ================================================================ */
  const main = h('div', { class: 'admin-main' });
  const sideNav = h('nav', { class: 'side-nav', 'aria-label': 'Dashboard sections' });
  const sideUser = h('div', { class: 'side-user' });

  async function showDashboard() {
    try {
      if (!me) me = await adminCall('/api/admin/me');
    } catch (e) { return; }
    app.replaceChildren(h('div', { class: 'admin-shell' },
      h('aside', { class: 'sidebar' }, sideNav, sideUser), main));
    sideUser.replaceChildren(
      h('div', { class: 'avatar' }, (me.display_name || me.username || '?').trim().charAt(0).toUpperCase()),
      h('div', { class: 'grow' }, h('b', {}, me.display_name), h('span', {}, '@' + me.username)),
      h('button', { class: 'icon-btn', type: 'button', title: 'Sign out', 'aria-label': 'Sign out', onclick: logout }, icon('logout')));
    await refreshSummary();
    go(current);
  }

  async function refreshSummary() {
    try { summary = await adminCall('/api/admin/summary'); } catch (e) { summary = summary || null; }
    renderNav();
  }

  function renderNav() {
    sideNav.replaceChildren(...VIEWS.map(v => {
      if (v.group) return h('div', { class: 'side-label' }, v.group);
      const n = summary && v.count ? v.count(summary) : 0;
      return h('button', { type: 'button', 'aria-current': String(v.key === current), onclick: () => go(v.key) },
        icon(v.icon), v.label, n > 0 ? h('span', { class: 'count' }, n) : null);
    }));
  }

  function go(key) {
    current = key;
    history.replaceState(null, '', '#' + key);
    renderNav();
    main.scrollTop = 0;
    if (key === 'overview') return viewOverview();
    if (key === 'claims') return viewClaims();
    if (key === 'activity') return viewActivity();
    if (key === 'account') return viewAccount();
    return viewItems(key);
  }

  async function logout() {
    try { await api('/api/admin/logout', { method: 'POST', auth: true }); } catch (e) { /* ignore */ }
    setToken(null);
    me = null;
    toast('Signed out', 'success');
    showLogin();
  }

  function head(title, subtitle, tools) {
    return h('div', { class: 'admin-head' },
      h('div', {}, h('h1', {}, title), subtitle ? h('p', {}, subtitle) : null),
      tools ? h('div', { class: 'admin-tools' }, tools) : null);
  }
  const loading = () => h('div', { class: 'empty' }, h('div', { class: 'spinner', style: { width: '28px', height: '28px', margin: '0 auto', border: '3px solid var(--border-strong)', borderRightColor: 'transparent', borderRadius: '50%', animation: 'spin .7s linear infinite' } }));
  const empty = (title, text, ic) => h('div', { class: 'empty' }, h('div', { class: 'empty-icon' }, icon(ic || 'inbox')), h('h3', {}, title), h('p', {}, text));
  const errorBox = e => empty('Something went wrong', e.message, 'alert');

  /* ================================================================ */
  /* Overview                                                          */
  /* ================================================================ */
  async function viewOverview() {
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    main.replaceChildren(head(greet + ', ' + (me.display_name || me.username), 'Here is what is happening with lost & found on campus.',
      h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: async () => { await refreshSummary(); viewOverview(); } }, icon('refresh'), 'Refresh')), loading());
    if (!summary) await refreshSummary();
    if (!summary) return main.lastChild.replaceWith(errorBox(new Error('Could not load the dashboard.')));
    const s = summary;
    let feed = [];
    try { feed = await adminCall('/api/admin/activity?limit=8'); } catch (e) { /* optional */ }
    if (current !== 'overview') return;

    const kpi = (cls, ic, value, label, onclick) => h(onclick ? 'button' : 'div', { class: 'stat', type: onclick ? 'button' : null, onclick, style: onclick ? { cursor: 'pointer', textAlign: 'left', font: 'inherit', color: 'inherit' } : null },
      h('div', { class: 'stat-icon ' + cls }, icon(ic)), h('div', {}, h('b', {}, value), h('span', {}, label)));

    const totalDaily = s.daily.reduce((a, d) => a + d.lost + d.found, 0);
    main.replaceChildren(
      main.firstChild,
      h('div', { class: 'kpis' },
        kpi('warn', 'inbox', s.items.pending, 'Reports awaiting review', () => go('pending')),
        kpi('info', 'shield', s.pending_claims, 'Claims to verify', () => go('claims')),
        kpi('lost', 'grid', s.items.open, s.items.open_lost + ' lost · ' + s.items.open_found + ' found live', () => go('open')),
        kpi('found', 'heart', s.recovery_rate + '%', 'Recovery rate' + (s.avg_days_to_return != null ? ' · avg ' + s.avg_days_to_return + ' days' : ''))),
      h('div', { class: 'dash-grid' },
        h('div', { class: 'card-box chart' },
          h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' } },
            h('div', {}, h('h3', {}, 'Last 14 days'), h('div', { class: 'sub' }, totalDaily + ' new reports')),
            h('div', { class: 'legend' },
              h('span', {}, h('i', { style: { background: 'var(--red)' } }), 'Lost'),
              h('span', {}, h('i', { style: { background: 'var(--green)' } }), 'Found'),
              h('span', {}, h('i', { style: { background: 'var(--navy-500)', borderRadius: '50%' } }), 'Returned'))),
          dailyChart(s.daily)),
        h('div', { class: 'card-box' },
          h('h3', {}, 'By category'), h('div', { class: 'sub' }, 'Published reports · darker = returned'),
          s.by_category.length ? categoryBars(s.by_category) : h('p', { class: 'hint' }, 'No data yet.'))),
      h('div', { class: 'dash-grid', style: { marginTop: '1.25rem' } },
        h('div', { class: 'card-box' },
          h('h3', {}, 'Recent activity'), h('div', { class: 'sub' }, 'Latest staff actions'),
          feed.length ? activityFeed(feed) : h('p', { class: 'hint' }, 'No activity yet.'),
          h('button', { class: 'link-btn', type: 'button', onclick: () => go('activity') }, 'View full log →')),
        h('div', { class: 'card-box' },
          h('h3', {}, 'Hotspots'), h('div', { class: 'sub' }, 'Where items are most often lost or found'),
          s.top_locations.length ? h('div', { class: 'hbar' }, s.top_locations.map(l => {
            const max = s.top_locations[0].total || 1;
            return h('div', { class: 'hbar-row' },
              h('div', { class: 'lbl' }, h('b', {}, l.location), h('span', {}, l.total)),
              h('div', { class: 'hbar-track' }, h('i', { style: { width: (l.total / max * 100) + '%', background: 'var(--bronze)' } })));
          })) : h('p', { class: 'hint' }, 'No data yet.'))));
  }

  /** Stacked bar chart (lost + found) with a "returned" line, drawn as SVG. */
  function dailyChart(days) {
    const W = 640, H = 220, P = { l: 28, r: 8, t: 10, b: 26 };
    const max = Math.max(4, ...days.map(d => Math.max(d.lost + d.found, d.resolved)));
    const ticks = Math.min(4, max);
    const iw = W - P.l - P.r, ih = H - P.t - P.b;
    const bw = iw / days.length;
    const y = v => P.t + ih - (v / max) * ih;
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs, text) => {
      const n = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
      if (text != null) n.textContent = text;
      return n;
    };
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Reports per day for the last 14 days' });
    for (let i = 0; i <= ticks; i++) {
      const v = Math.round(max * i / ticks);
      svg.append(el('line', { class: 'gridline', x1: P.l, x2: W - P.r, y1: y(v), y2: y(v) }));
      svg.append(el('text', { class: 'axis', x: P.l - 8, y: y(v) + 3, 'text-anchor': 'end' }, v));
    }
    const pts = [];
    days.forEach((d, i) => {
      const x = P.l + i * bw + bw * 0.2, w = bw * 0.6;
      const g = el('g', { class: 'col' });
      const title = el('title', {}, `${prettyDate(d.date)}: ${d.lost} lost, ${d.found} found, ${d.resolved} returned`);
      g.append(title);
      if (d.found) g.append(el('rect', { class: 'bar', x, y: y(d.found), width: w, height: Math.max(0, y(0) - y(d.found)), rx: 3, fill: 'var(--green)' }));
      if (d.lost) g.append(el('rect', { class: 'bar', x, y: y(d.found + d.lost), width: w, height: Math.max(0, y(d.found) - y(d.found + d.lost)) - (d.found ? 1.5 : 0), rx: 3, fill: 'var(--red)' }));
      g.append(el('rect', { x: P.l + i * bw, y: P.t, width: bw, height: ih, fill: 'transparent' }));
      svg.append(g);
      if (i % 2 === 0 || i === days.length - 1) {
        const dt = new Date(d.date + 'T00:00');
        svg.append(el('text', { class: 'axis', x: P.l + i * bw + bw / 2, y: H - 8, 'text-anchor': 'middle' }, dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })));
      }
      pts.push([P.l + i * bw + bw / 2, y(d.resolved)]);
    });
    svg.append(el('polyline', { points: pts.map(p => p.join(',')).join(' '), fill: 'none', stroke: 'var(--navy-500)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'pointer-events': 'none' }));
    pts.forEach(([cx, cy], i) => { if (days[i].resolved) svg.append(el('circle', { cx, cy, r: 3.5, fill: 'var(--surface)', stroke: 'var(--navy-500)', 'stroke-width': 2, 'pointer-events': 'none' })); });
    return svg;
  }

  function categoryBars(rows) {
    const max = Math.max(...rows.map(r => r.total)) || 1;
    return h('div', { class: 'hbar' }, rows.map(r => h('div', { class: 'hbar-row' },
      h('div', { class: 'lbl' }, h('b', { style: { display: 'inline-flex', gap: '.4rem', alignItems: 'center' } }, catIcon(r.category), r.category), h('span', {}, r.resolved + ' / ' + r.total)),
      h('div', { class: 'hbar-track', style: { width: (r.total / max * 100) + '%' } },
        h('i', { style: { width: (r.resolved / r.total * 100) + '%', background: 'var(--navy)' } }),
        h('i', { style: { flex: 1, background: 'var(--navy-500)', opacity: '.35' } })))));
  }

  const ACTION_TEXT = {
    login: ['info', 'user', 'Signed in'], login_failed: ['lost', 'alert', 'Failed sign-in attempt'],
    item_open: ['found', 'check', 'Approved report'], item_rejected: ['lost', 'x', 'Rejected report'],
    item_resolved: ['info', 'heart', 'Marked as returned'], item_pending: ['warn', 'refresh', 'Moved back to review'],
    item_deleted: ['lost', 'trash', 'Deleted report'], item_note: ['warn', 'edit', 'Updated note'],
    claim_approved: ['found', 'shield', 'Approved claim'], claim_rejected: ['lost', 'x', 'Rejected claim'], claim_pending: ['warn', 'refresh', 'Reset claim'],
    export_csv: ['info', 'download', 'Exported CSV'], password_changed: ['warn', 'key', 'Changed password']
  };
  function activityFeed(rows) {
    return h('ul', { class: 'feed' }, rows.map(r => {
      const [cls, ic, text] = ACTION_TEXT[r.action] || ['info', 'activity', r.action];
      return h('li', {},
        h('div', { class: 'stat-icon ' + cls }, icon(ic)),
        h('div', { class: 'grow' }, h('div', {}, h('b', {}, r.admin || 'System'), ' · ', text, r.details ? ': ' + r.details : ''), h('span', {}, timeAgo(r.created_at))));
    }));
  }

  /* ================================================================ */
  /* Reports                                                           */
  /* ================================================================ */
  async function viewItems(status) {
    const view = VIEWS.find(v => v.key === status);
    const searchInput = h('input', { type: 'search', placeholder: 'Search title, reporter, contact, code…', 'aria-label': 'Search reports' });
    const wrap = h('div', {}, loading());
    const subtitle = {
      pending: 'New reports wait here until you approve them for the public board.',
      open: 'Visible to everyone. Mark items as returned once they are handed over.',
      resolved: 'Items that were successfully returned to their owners.',
      rejected: 'Reports that were not published.',
      all: 'Every report in the system.'
    }[status];

    main.replaceChildren(head(view.label, subtitle, [
      h('div', { class: 'search-field', style: { flex: '0 1 300px' } }, icon('search'), searchInput),
      h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => exportCsv(status) }, icon('download'), 'Export CSV')
    ]), wrap);

    let rows = [];
    async function load() {
      const q = searchInput.value.trim();
      try {
        rows = await adminCall('/api/admin/items?' + new URLSearchParams({ status, q }).toString());
        if (current !== status) return;
        wrap.replaceChildren(rows.length ? itemsTable(rows, status, load) : empty(q ? 'No reports match your search' : 'All clear', q ? 'Try a different search.' : 'There are no reports in this list.', q ? 'search' : 'check'));
      } catch (e) {
        if (e.status !== 401) wrap.replaceChildren(errorBox(e));
      }
    }
    searchInput.addEventListener('input', debounce(load, 300));
    load();
  }

  async function act(path, data, okMsg, after) {
    try {
      const res = await adminCall(path, { method: 'POST', data });
      toast(okMsg + (res && res.auto_rejected ? ' · ' + res.auto_rejected + ' other request(s) closed' : ''), 'success');
      await refreshSummary();
      after();
    } catch (e) {
      if (e.status !== 401) toast(e.message, 'error');
    }
  }

  function itemsTable(items, tab, reload) {
    const setStatus = (it, status, msg) => () => act('/api/admin/items/' + it.id + '/status', { status }, msg, reload);
    const del = it => async () => {
      const ok = await confirmDialog({ title: 'Delete this report?', message: '“' + it.title + '” and any claims on it will be permanently deleted. This cannot be undone.', confirmText: 'Delete permanently', danger: true });
      if (ok) act('/api/admin/items/' + it.id + '/delete', {}, 'Report deleted', reload);
    };

    function buttons(it) {
      const b = [];
      if (it.status === 'pending' || it.status === 'rejected') b.push(h('button', { class: 'btn btn-found btn-sm', type: 'button', onclick: setStatus(it, 'open', 'Approved and published') }, icon('check'), 'Approve'));
      if (it.status === 'pending') b.push(h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: setStatus(it, 'rejected', 'Report rejected') }, icon('x'), 'Reject'));
      if (it.status === 'open') b.push(h('button', { class: 'btn btn-sm', type: 'button', onclick: setStatus(it, 'resolved', 'Marked as returned') }, icon('heart'), 'Returned'));
      if (it.status === 'resolved') b.push(h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: setStatus(it, 'open', 'Reopened') }, icon('refresh'), 'Reopen'));
      b.push(h('button', { class: 'btn btn-ghost btn-sm', type: 'button', title: 'Internal note', 'aria-label': 'Edit internal note', onclick: () => editNote(it, reload) }, icon('edit')));
      b.push(h('button', { class: 'btn btn-ghost btn-sm', type: 'button', title: 'Delete', 'aria-label': 'Delete report', style: { color: 'var(--lost-ink)' }, onclick: del(it) }, icon('trash')));
      return b;
    }

    const rows = items.map(it => h('tr', {},
      h('td', {},
        h('div', { class: 'cell-item' },
          itemMedia(it, 'thumb'),
          h('div', {},
            h('div', { style: { display: 'flex', gap: '.4rem', alignItems: 'center', flexWrap: 'wrap' } },
              h('span', { class: 'badge ' + it.type }, it.type), h('strong', {}, it.title)),
            h('div', { class: 'sub' }, h('span', { class: 'code' }, it.tracking_code), ' · ', it.category, ' · ', it.location, ' · ', prettyDate(it.event_date)),
            h('div', { class: 'clamp' }, it.description),
            it.admin_note ? h('div', { class: 'note' }, icon('edit'), it.admin_note) : null,
            it.matches && it.matches.length ? h('div', { class: 'match-inline' },
              h('span', { class: 'badge badge-match' }, icon('sparkles'), it.matches.length + ' possible match' + (it.matches.length > 1 ? 'es' : '')),
              it.matches.map(m => h('button', { type: 'button', onclick: () => compare(it, m) }, '#' + m.id + ' ' + m.title))) : null))),
      h('td', {},
        h('div', {}, h('b', {}, it.reporter_name)),
        h('div', { class: 'sub' }, it.reporter_contact),
        it.reporter_id ? h('div', { class: 'sub' }, 'ID ' + it.reporter_id) : null),
      h('td', {},
        h('span', { class: 'badge ' + it.status }, STATUS_LABEL[it.status]),
        h('div', { class: 'sub', title: it.created_at }, timeAgo(it.created_at)),
        it.pending_claims ? h('div', { class: 'sub' }, h('button', { class: 'link-btn', type: 'button', onclick: () => go('claims') }, it.pending_claims + ' pending claim' + (it.pending_claims > 1 ? 's' : ''))) : null),
      h('td', {}, h('div', { class: 'actions' }, buttons(it)))));

    return h('div', { class: 'table-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Report'), h('th', {}, 'Reporter'), h('th', {}, 'Status'), h('th', {}, 'Actions'))),
      h('tbody', {}, rows)));
  }

  function compare(a, b) {
    const col = it => h('div', { class: 'card-box', style: { padding: '0', overflow: 'hidden' } },
      itemMedia(it, 'card-media'),
      h('div', { style: { padding: '1rem' } },
        h('span', { class: 'badge ' + it.type }, it.type), ' ', h('span', { class: 'sub' }, '#' + it.id),
        h('h3', { style: { margin: '.5rem 0 .3rem' } }, it.title),
        h('p', { class: 'hint', style: { whiteSpace: 'pre-line' } }, it.description),
        h('div', { class: 'sub' }, icon('pin'), ' ', it.location),
        h('div', { class: 'sub' }, icon('calendar'), ' ', prettyDate(it.event_date)),
        h('div', { class: 'sub' }, icon('grid'), ' ', it.category)));
    dlgContent.replaceChildren(h('div', { class: 'dialog-body' },
      h('h2', { id: 'ad-title', style: { marginTop: 0 } }, 'Compare possible match'),
      h('p', { class: 'hint' }, 'Match score ' + b.score + '. Based on category, shared keywords, place and date. Always verify with the owner before handing over.'),
      h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' } }, col(a), col(b))));
    dialog.style.width = 'min(860px, calc(100% - 2rem))';
    dialog.showModal();
  }

  function editNote(it, reload) {
    const ta = h('textarea', { name: 'note', maxlength: 1000, placeholder: 'e.g. Item is kept in the security office, drawer 3' }, it.admin_note || '');
    const btn = h('button', { class: 'btn', type: 'submit' }, icon('check'), 'Save note');
    const form = h('form', { class: 'dialog-body' },
      h('h2', { id: 'ad-title', style: { marginTop: 0 } }, 'Internal note'),
      h('p', { class: 'hint' }, 'Only staff can see this note. “' + it.title + '”'),
      h('div', { class: 'field' }, ta),
      h('div', { class: 'confirm-actions' }, h('button', { class: 'btn btn-outline', type: 'button', onclick: () => dialog.close() }, 'Cancel'), btn));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      setBusy(btn, true, 'Saving…');
      await act('/api/admin/items/' + it.id + '/note', { note: ta.value }, 'Note saved', reload);
      dialog.close();
    });
    dlgContent.replaceChildren(form);
    dialog.style.width = '';
    dialog.showModal();
    ta.focus();
  }

  async function exportCsv(status) {
    try {
      const res = await adminCall('/api/admin/export?status=' + encodeURIComponent(status), { raw: true });
      const blob = await res.blob();
      const a = h('a', { href: URL.createObjectURL(blob), download: 'buft-lost-found-' + status + '-' + new Date().toISOString().slice(0, 10) + '.csv' });
      document.body.append(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      toast('CSV downloaded', 'success');
    } catch (e) {
      if (e.status !== 401) toast(e.message, 'error');
    }
  }

  /* ================================================================ */
  /* Claims                                                            */
  /* ================================================================ */
  let claimFilter = 'pending';
  async function viewClaims() {
    const wrap = h('div', {}, loading());
    const seg = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Filter requests' },
      [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['all', 'All']].map(([k, l]) =>
        h('button', { type: 'button', 'aria-pressed': String(k === claimFilter), onclick: () => { claimFilter = k; viewClaims(); } }, l)));
    main.replaceChildren(head('Claims & responses', 'Owners claiming found items and finders responding to lost reports. Approving one marks the item as returned and closes the other pending requests for it.', seg), wrap);

    const reload = () => viewClaims();
    try {
      const claims = await adminCall('/api/admin/claims?status=' + claimFilter);
      if (current !== 'claims') return;
      if (!claims.length) return wrap.replaceChildren(empty('No requests here', claimFilter === 'pending' ? 'You are all caught up.' : 'Nothing in this list yet.', 'check'));
      const setStatus = (c, status, msg) => () => act('/api/admin/claims/' + c.id + '/status', { status }, msg, reload);
      const approve = c => async () => {
        const ok = await confirmDialog({ title: 'Approve this request?', message: 'The item “' + c.title + '” will be marked as returned and other pending requests for it will be closed.', confirmText: 'Approve' });
        if (ok) setStatus(c, 'approved', 'Request approved · item marked as returned')();
      };
      wrap.replaceChildren(h('div', { class: 'table-wrap' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, 'Item'), h('th', {}, 'From'), h('th', {}, 'Message / proof'), h('th', {}, 'Item reporter'), h('th', {}, 'Status'), h('th', {}, 'Actions'))),
        h('tbody', {}, claims.map(c => h('tr', {},
          h('td', {}, h('div', { class: 'cell-item', style: { minWidth: '220px' } },
            itemMedia({ photo_url: c.photo_url, type: c.type, category: c.category, title: c.title }, 'thumb'),
            h('div', {}, h('strong', {}, c.title),
              h('div', { class: 'sub' }, (c.type === 'lost' ? 'Lost item' : 'Found item') + ' #' + c.item_id),
              h('div', { class: 'sub' }, 'Item: ', STATUS_LABEL[c.item_status] || c.item_status)))),
          h('td', {}, h('b', {}, c.claimant_name), h('div', { class: 'sub' }, c.contact), c.claimant_id ? h('div', { class: 'sub' }, 'ID ' + c.claimant_id) : null,
            h('div', { class: 'sub' }, h('span', { class: 'code' }, c.tracking_code))),
          h('td', {}, h('div', { class: 'msg-quote' }, c.message), h('div', { class: 'sub' }, c.type === 'lost' ? 'Finder says' : 'Ownership claim', ' · ', timeAgo(c.created_at))),
          h('td', {}, h('div', {}, c.reporter_name), h('div', { class: 'sub' }, c.reporter_contact)),
          h('td', {}, h('span', { class: 'badge ' + c.status }, c.status), c.reviewed_at ? h('div', { class: 'sub' }, prettyDateTime(c.reviewed_at)) : null),
          h('td', {}, h('div', { class: 'actions' },
            c.status !== 'approved' ? h('button', { class: 'btn btn-found btn-sm', type: 'button', onclick: approve(c) }, icon('check'), 'Approve') : null,
            c.status !== 'rejected' ? h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: setStatus(c, 'rejected', 'Request rejected') }, icon('x'), 'Reject') : null))))))));
    } catch (e) {
      if (e.status !== 401) wrap.replaceChildren(errorBox(e));
    }
  }

  /* ================================================================ */
  /* Activity log                                                      */
  /* ================================================================ */
  async function viewActivity() {
    const wrap = h('div', {}, loading());
    main.replaceChildren(head('Activity log', 'Every staff action is recorded for accountability (last 200 entries).'), wrap);
    try {
      const rows = await adminCall('/api/admin/activity?limit=200');
      if (current !== 'activity') return;
      if (!rows.length) return wrap.replaceChildren(empty('No activity yet', 'Actions will appear here.', 'activity'));
      wrap.replaceChildren(h('div', { class: 'table-wrap' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, 'When'), h('th', {}, 'Staff'), h('th', {}, 'Action'), h('th', {}, 'Details'), h('th', {}, 'IP'))),
        h('tbody', {}, rows.map(r => {
          const [cls, ic, text] = ACTION_TEXT[r.action] || ['info', 'activity', r.action];
          return h('tr', {},
            h('td', {}, h('div', {}, prettyDateTime(r.created_at)), h('div', { class: 'sub' }, timeAgo(r.created_at))),
            h('td', {}, r.admin || '—'),
            h('td', {}, h('span', { style: { display: 'inline-flex', gap: '.5rem', alignItems: 'center' } }, h('span', { class: 'stat-icon ' + cls, style: { width: '28px', height: '28px', borderRadius: '8px' } }, icon(ic)), text)),
            h('td', {}, r.details || '—', r.entity_id ? h('div', { class: 'sub' }, r.entity_type + ' #' + r.entity_id) : null),
            h('td', { class: 'sub' }, r.ip || ''));
        })))));
    } catch (e) {
      if (e.status !== 401) wrap.replaceChildren(errorBox(e));
    }
  }

  /* ================================================================ */
  /* Account                                                           */
  /* ================================================================ */
  function viewAccount() {
    const err = h('div', { class: 'form-error', role: 'alert' });
    const btn = h('button', { class: 'btn', type: 'submit' }, icon('key'), 'Update password');
    const field = (name, label, auto) => h('div', { class: 'field' }, h('label', { for: name }, label),
      h('input', { id: name, name, type: 'password', required: true, autocomplete: auto }), h('div', { class: 'field-error' }));
    const form = h('form', { class: 'panel', style: { maxWidth: '520px', boxShadow: 'var(--shadow-sm)' }, novalidate: true },
      h('div', { class: 'panel-title' }, icon('lock'), 'Change password'),
      err,
      field('current_password', 'Current password', 'current-password'),
      field('new_password', 'New password (at least 8 characters)', 'new-password'),
      field('confirm_password', 'Confirm new password', 'new-password'),
      btn);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      err.replaceChildren();
      const d = Object.fromEntries(new FormData(form));
      if (d.new_password.length < 8) return showFieldErrors(form, { new_password: 'Use at least 8 characters.' });
      if (d.new_password !== d.confirm_password) return showFieldErrors(form, { confirm_password: 'Passwords do not match.' });
      setBusy(btn, true, 'Saving…');
      try {
        await adminCall('/api/admin/password', { method: 'POST', data: { current_password: d.current_password, new_password: d.new_password } });
        form.reset();
        toast('Password updated. Other sessions were signed out.', 'success');
      } catch (ex) {
        if (ex.status !== 401) { err.replaceChildren(icon('alert'), h('span', {}, ex.message)); showFieldErrors(form, ex.fields); }
      } finally {
        setBusy(btn, false);
      }
    });
    main.replaceChildren(head('Account', 'Signed in as ' + me.display_name + ' (@' + me.username + ')'), form);
  }

  /* ================================================================ */
  if (getToken()) showDashboard();
  else showLogin();
})();
