export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let toastTimer;
export function toast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'show' + (isError ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = ''), isError ? 5000 : 2500);
}

/** Await a Supabase call; throw (and toast) on error. */
export async function q(promise) {
  const { data, error } = await promise;
  if (error) {
    toast(error.message || 'Something went wrong', true);
    throw error;
  }
  return data;
}

export const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const fmtDate = (d, opts = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', opts) : '';
export const fmtLongDate = (d) => fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const fmtTime = (t) => (t ? t.slice(0, 5) : '');
export const money = (n) => (n == null || n === '' ? '' : '£' + Number(n).toLocaleString('en-GB', { maximumFractionDigits: 2 }));
export const daysUntil = (d) => Math.round((new Date(d + 'T12:00:00') - new Date(todayISO() + 'T12:00:00')) / 86400000);

export const STATUS = {
  enquiry: 'Enquiry', pencil: 'Pencilled', confirmed: 'Confirmed',
  on_sale: 'On sale', settled: 'Settled', cancelled: 'Cancelled',
};
export const ROLE_LABEL = {
  admin: 'Venue management', engineer: 'Engineer', bar: 'Bar staff', door: 'Door staff',
  promoter: 'Promoter', artist: 'Artist', artist_manager: 'Artist management',
};
export const statusPill = (s) => `<span class="pill st-${s}">${STATUS[s] || s}</span>`;

/** Collect a form's named fields. Empty strings become null; checkboxes become booleans. */
export function formData(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'number') out[el.name] = el.value === '' ? null : Number(el.value);
    else out[el.name] = el.value.trim() === '' ? null : el.value.trim();
  }
  return out;
}

export function modal(html) {
  const d = document.createElement('dialog');
  d.innerHTML = html;
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => d.close()));
  d.showModal();
  return d;
}

export const field = (label, name, value, type = 'text', attrs = '') =>
  `<label>${esc(label)}<input type="${type}" name="${name}" value="${esc(value ?? '')}" ${attrs}></label>`;
export const area = (label, name, value, attrs = '') =>
  `<label>${esc(label)}<textarea name="${name}" ${attrs}>${esc(value ?? '')}</textarea></label>`;
export const check = (label, name, value, attrs = '') =>
  `<label class="check"><input type="checkbox" name="${name}" ${value ? 'checked' : ''} ${attrs}>${esc(label)}</label>`;
export const select = (label, name, options, value, attrs = '') =>
  `<label>${esc(label)}<select name="${name}" ${attrs}>${options
    .map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${esc(l)}</option>`)
    .join('')}</select></label>`;

/** Lock every input in a container (read-only views). */
export function lock(el) {
  el.querySelectorAll('input, select, textarea').forEach((i) => (i.disabled = true));
  el.querySelectorAll('[data-edit-only]').forEach((b) => b.remove());
}
