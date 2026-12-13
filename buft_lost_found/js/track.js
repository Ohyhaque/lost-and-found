/* Track page: look up a report or claim by reference + contact */
(function () {
  'use strict';
  const { h, icon, api, prettyDateTime, setBusy } = BUFT;

  const $ = id => document.getElementById(id);
  const form = $('track-form');
  const err = $('track-error');
  const out = $('track-result');
  const btn = $('track-btn');

  const params = new URLSearchParams(location.search);
  if (params.get('code')) $('code').value = params.get('code');
  (params.get('code') ? $('contact') : $('code')).focus();

  const ITEM_LABEL = { pending: 'Under review', open: 'Live', resolved: 'Returned', rejected: 'Not published' };
  const CLAIM_LABEL = { pending: 'Under review', approved: 'Approved', rejected: 'Not approved' };

  function step(cls, title, when) {
    return h('li', { class: cls }, h('span', { class: 'dot' }, icon(cls === 'bad' ? 'x' : cls === 'done' ? 'check' : 'clock')), h('b', {}, title), when ? h('span', {}, when) : null);
  }

  function renderItem(r) {
    const s = r.status;
    const steps = [step('done', 'Report submitted', prettyDateTime(r.created_at))];
    if (s === 'rejected') {
      steps.push(step('bad', 'Not published', 'Please contact the Lost & Found office for details.'));
    } else {
      steps.push(step(s === 'pending' ? 'current' : 'done', s === 'pending' ? 'Waiting for staff review' : 'Approved & published', r.approved_at ? prettyDateTime(r.approved_at) : ''));
      steps.push(step(s === 'resolved' ? 'done' : (s === 'open' ? 'current' : ''), s === 'resolved' ? 'Returned to owner' : (r.type === 'lost' ? 'Waiting for someone to find it' : 'Waiting for the owner'), r.resolved_at ? prettyDateTime(r.resolved_at) : ''));
    }
    return h('div', { class: 'panel' },
      h('div', { class: 'dialog-tools', style: { justifyContent: 'space-between', alignItems: 'center' } },
        h('span', { class: 'code' }, r.tracking_code),
        h('span', { class: 'badge ' + s }, ITEM_LABEL[s] || s)),
      h('h2', { style: { fontSize: '1.5rem', margin: '.8rem 0 .2rem' } }, r.title),
      h('p', { class: 'hint' }, (r.type === 'lost' ? 'Lost' : 'Found') + ' · ' + r.category + ' · ' + r.location),
      h('ol', { class: 'timeline' }, steps),
      s === 'open' && r.matches ? h('div', { class: 'callout', style: { marginBottom: '.6rem' } }, icon('sparkles'),
        h('span', {}, r.matches + ' possible match' + (r.matches > 1 ? 'es' : '') + ' found on the board. ', h('a', { href: 'index.html?item=' + r.id }, 'View your item and its matches'))) : null,
      r.claims.total ? h('div', { class: 'callout warn' }, icon('inbox'),
        h('span', {}, r.claims.total + ' response' + (r.claims.total > 1 ? 's' : '') + ' received' + (r.claims.pending ? ', ' + r.claims.pending + ' being verified by staff.' : '.'))) : null);
  }

  function renderClaim(r) {
    const s = r.status;
    return h('div', { class: 'panel' },
      h('div', { class: 'dialog-tools', style: { justifyContent: 'space-between', alignItems: 'center' } },
        h('span', { class: 'code' }, r.tracking_code),
        h('span', { class: 'badge ' + s }, CLAIM_LABEL[s] || s)),
      h('h2', { style: { fontSize: '1.5rem', margin: '.8rem 0 .2rem' } }, 'Request for: ' + r.title),
      h('p', { class: 'hint' }, r.type === 'lost' ? 'You reported finding this lost item.' : 'You claimed ownership of this found item.'),
      h('ol', { class: 'timeline' },
        step('done', 'Request sent', prettyDateTime(r.created_at)),
        s === 'pending' ? step('current', 'Staff are verifying your request', '')
          : s === 'approved' ? step('done', 'Approved. Staff will contact you to arrange the hand-over', prettyDateTime(r.reviewed_at))
            : step('bad', 'Not approved', 'The details did not match, or the item went to someone else.')));
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    err.replaceChildren();
    const code = $('code').value.trim().toUpperCase();
    const contact = $('contact').value.trim();
    if (!code || !contact) {
      err.replaceChildren(icon('alert'), h('span', {}, 'Enter both the reference code and your phone or email.'));
      return;
    }
    setBusy(btn, true, 'Checking…');
    try {
      const r = await api('/api/track?' + new URLSearchParams({ code, contact }).toString());
      out.replaceChildren(r.kind === 'claim' ? renderClaim(r) : renderItem(r));
      out.firstChild.style.marginTop = '1rem';
      history.replaceState(null, '', '?code=' + encodeURIComponent(code));
    } catch (ex) {
      out.replaceChildren();
      err.replaceChildren(icon('alert'), h('span', {}, ex.message));
    } finally {
      setBusy(btn, false);
    }
  });
})();
