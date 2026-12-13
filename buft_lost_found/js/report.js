/* Report page: type toggle, photo upload with preview, validation, success ticket */
(function () {
  'use strict';
  const { h, icon, api, fillSelect, todayISO, showFieldErrors, setBusy, copyText } = BUFT;

  const $ = id => document.getElementById(id);
  const form = $('report-form');
  const errBox = $('form-error');
  const btn = $('submit-btn');
  const dateInput = $('event_date');
  const photoInput = $('photo');
  const dropzone = $('dropzone');
  const preview = $('preview');
  let maxBytes = 4 * 1024 * 1024;

  dateInput.max = todayISO();
  dateInput.value = todayISO();
  const minDate = new Date(); minDate.setFullYear(minDate.getFullYear() - 1);
  dateInput.min = minDate.toISOString().slice(0, 10);

  /* ?type=found preselects the toggle */
  if (new URLSearchParams(location.search).get('type') === 'found') $('t-found').checked = true;
  function syncType() {
    const found = $('t-found').checked;
    $('date-label').firstChild.textContent = found ? 'Date found ' : 'Date lost ';
    btn.className = 'btn btn-lg btn-block ' + (found ? 'btn-found' : 'btn-lost');
  }
  form.querySelectorAll('input[name=type]').forEach(r => r.addEventListener('change', syncType));
  syncType();

  /* Description counter */
  const desc = $('description');
  const counter = $('desc-count');
  const updateCount = () => { counter.textContent = desc.value.length + ' / 2000'; };
  desc.addEventListener('input', updateCount);

  /* Options from the server */
  api('/api/meta').then(meta => {
    fillSelect($('category'), meta.categories, 'Choose a category…');
    const dl = $('location-list');
    meta.locations.forEach(l => dl.append(h('option', { value: l })));
    if (meta.max_upload_mb) {
      maxBytes = meta.max_upload_mb * 1024 * 1024;
      $('dz-hint').textContent = 'JPG, PNG or WebP · up to ' + meta.max_upload_mb + ' MB';
    }
  }).catch(e => {
    errBox.replaceChildren(icon('alert'), h('span', {}, 'Could not load the form options. ' + e.message));
  });

  /* Photo: drag & drop + preview */
  ['dragenter', 'dragover'].forEach(ev => dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(ev => dropzone.addEventListener(ev, () => dropzone.classList.remove('drag')));
  photoInput.addEventListener('change', showPreview);

  function photoError(msg) {
    showFieldErrors(form, { photo: msg });
    photoInput.value = '';
  }
  function showPreview() {
    const f = photoInput.files[0];
    if (!f) { preview.hidden = true; dropzone.hidden = false; return; }
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return photoError('Please choose a JPG, PNG or WebP image.');
    if (f.size > maxBytes) return photoError('This photo is ' + (f.size / 1048576).toFixed(1) + ' MB. The limit is ' + Math.round(maxBytes / 1048576) + ' MB.');
    const src = URL.createObjectURL(f);
    preview.replaceChildren(
      h('img', { src, alt: 'Selected photo preview' }),
      h('div', { class: 'grow' }, h('b', {}, f.name), h('span', { class: 'hint' }, (f.size / 1024).toFixed(0) + ' KB')),
      h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => { photoInput.value = ''; URL.revokeObjectURL(src); showPreview(); } }, icon('x'), 'Remove'));
    preview.hidden = false;
    dropzone.hidden = true;
  }

  /* Client-side checks mirror the server rules */
  function validate() {
    const e = {};
    const v = n => (form.elements[n].value || '').trim();
    if (v('title').length < 3) e.title = 'Give the item a short name (at least 3 characters).';
    if (!v('category')) e.category = 'Choose a category.';
    if (!v('event_date')) e.event_date = 'Choose a date.';
    else if (v('event_date') > todayISO()) e.event_date = 'The date cannot be in the future.';
    if (v('location').length < 2) e.location = 'Tell us where.';
    if (v('description').length < 10) e.description = 'Please describe the item in at least 10 characters.';
    if (v('reporter_name').length < 2) e.reporter_name = 'Enter your name.';
    const c = v('reporter_contact').replace(/[\s\-().]/g, '');
    if (!(/^\S+@\S+\.\S+$/.test(c) || /^(\+?88)?01[3-9]\d{8}$/.test(c))) e.reporter_contact = 'Enter a valid email or Bangladeshi mobile number (01XXXXXXXXX).';
    if (!$('consent').checked) e.consent = 'Please confirm to continue.';
    return e;
  }
  $('consent').name = 'consent';

  form.addEventListener('submit', async e => {
    e.preventDefault();
    errBox.replaceChildren();
    const problems = validate();
    if (Object.keys(problems).length) {
      showFieldErrors(form, problems);
      return;
    }
    setBusy(btn, true, 'Submitting…');
    try {
      const data = new FormData(form);
      data.delete('consent');
      const res = await api('/api/items', { method: 'POST', data });
      showSuccess(res);
    } catch (err) {
      errBox.replaceChildren(icon('alert'), h('span', {}, err.message));
      showFieldErrors(form, err.fields);
      if (!err.fields || !Object.keys(err.fields).length) errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setBusy(btn, false);
    }
  });

  function showSuccess(res) {
    const isFound = $('t-found').checked;
    $('form-card').replaceChildren(h('div', { class: 'success' },
      h('div', { class: 'success-icon' }, icon('check')),
      h('h2', {}, 'Thank you! Your report is in.'),
      h('p', { class: 'hint', style: { maxWidth: '48ch', margin: '0 auto' } },
        'Staff will review it shortly. Once approved it will appear on the public board' +
        (isFound ? '. Please keep the item safe or hand it to campus security.' : ', and we will contact you if a match turns up.')),
      h('div', { class: 'ticket' },
        h('small', {}, 'Your reference code'),
        h('div', { class: 'ticket-code' }, res.tracking_code),
        h('p', { class: 'hint', style: { fontSize: '.82rem' } }, 'Save this code. You will need it, with your phone or email, to check the status.'),
        h('div', { class: 'actions-center' },
          h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => copyText(res.tracking_code) }, icon('copy'), 'Copy code'),
          h('a', { class: 'btn btn-sm', href: 'track.html?code=' + encodeURIComponent(res.tracking_code) }, icon('ticket'), 'Track status'))),
      h('div', { class: 'actions-center' },
        h('a', { class: 'btn btn-outline', href: 'index.html' }, 'Back to the board'),
        h('a', { class: 'btn btn-ghost', href: 'report.html' }, icon('plus'), 'Report another'))));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
})();
