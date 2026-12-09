import { sb, state, go, can } from '../app.js';
import { esc, q, fmtDate, statusPill, todayISO } from '../ui.js';

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export async function render(el, params) {
  const [y, m] = (params[0] || todayISO().slice(0, 7)).split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7)); // Monday start
  const end = new Date(start); end.setDate(start.getDate() + 41);
  const gigs = await q(sb.from('gigs').select('id, gig_date, title, status, gig_slots(act_name, is_headliner, position)')
    .eq('venue_id', state.venue.venue_id).gte('gig_date', iso(start)).lte('gig_date', iso(end)).order('gig_date'));
  const byDay = {};
  for (const g of gigs) (byDay[g.gig_date] ||= []).push(g);
  const name = (g) => (g.gig_slots || []).find((s) => s.is_headliner)?.act_name || g.gig_slots?.[0]?.act_name || g.title || 'TBC';
  const prev = new Date(y, m - 2, 1), next = new Date(y, m, 1);
  const today = todayISO();

  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const k = iso(d);
    cells += `<div class="day ${d.getMonth() !== m - 1 ? 'out' : ''} ${k === today ? 'today' : ''}" data-day="${k}">
      <span class="n">${d.getDate()}</span>
      ${(byDay[k] || []).map((g) => `<span class="chip st-${g.status}" data-gig="${g.id}">${esc(name(g))}</span>`).join('')}</div>`;
  }
  const monthGigs = gigs.filter((g) => g.gig_date.slice(0, 7) === `${y}-${String(m).padStart(2, '0')}`);

  el.innerHTML = `<div class="row between">
      <h1>${first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h1>
      <div class="row">
        <button class="small" data-month="${iso(prev).slice(0, 7)}" aria-label="Previous month">‹</button>
        <button class="small" data-month="${today.slice(0, 7)}">Today</button>
        <button class="small" data-month="${iso(next).slice(0, 7)}" aria-label="Next month">›</button>
        ${can('admin', 'promoter') ? '<button class="primary small" id="newGig">+ New gig</button>' : ''}
      </div></div>
    <div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="dow">${d}</div>`).join('')}${cells}</div>
    <p class="small muted">${can('admin', 'promoter') ? 'Tap an empty day to pencil a gig. ' : ''}${can('engineer', 'bar', 'door') ? 'Only confirmed gigs are shown to you.' : ''}</p>
    <h2>This month</h2>
    <div class="card tight">${monthGigs.length ? monthGigs.map((g) => `<div class="row between" style="padding:.35rem 0;cursor:pointer" data-gig="${g.id}">
      <span>${fmtDate(g.gig_date)} · ${esc(name(g))}</span>${statusPill(g.status)}</div>`).join('') : '<span class="muted">No gigs this month.</span>'}</div>`;

  el.querySelectorAll('[data-month]').forEach((b) => b.addEventListener('click', () => go('calendar/' + b.dataset.month)));
  el.querySelector('#newGig')?.addEventListener('click', () => go('gig/new'));
  el.querySelectorAll('[data-gig]').forEach((c) => c.addEventListener('click', (e) => { e.stopPropagation(); go('gig/' + c.dataset.gig); }));
  el.querySelectorAll('.day').forEach((c) => c.addEventListener('click', () => {
    const list = byDay[c.dataset.day] || [];
    if (list.length === 1) go('gig/' + list[0].id);
    else if (!list.length && can('admin', 'promoter')) go('gig/new/' + c.dataset.day);
  }));
}
