import { sb, state, go, can } from '../app.js';
import { esc, q, fmtDate, fmtTime, statusPill, todayISO, daysUntil } from '../ui.js';
import { computeTodos, openCount } from '../todos.js';

export async function loadGigContext(gigs) {
  const actIds = [...new Set(gigs.flatMap((g) => (g.gig_slots || []).map((s) => s.act_id)))];
  let myActIds = new Set();
  if (can('artist', 'artist_manager')) {
    const mine = await q(sb.from('act_members').select('act_id').eq('user_id', state.user.id));
    myActIds = new Set(mine.map((m) => m.act_id));
  }
  const techPacks = {};
  if (actIds.length && can('admin', 'engineer', 'promoter', 'artist', 'artist_manager')) {
    const tps = await q(sb.from('tech_packs').select('act_id, inputs, version').in('act_id', actIds));
    for (const t of tps) techPacks[t.act_id] = t;
  }
  return { myActIds, techPacks };
}

function card(g, ctx) {
  const slots = (g.gig_slots || []).slice().sort((a, b) => b.is_headliner - a.is_headliner || b.position - a.position);
  const head = slots[0]?.act_name || g.title || 'TBC';
  const support = slots.slice(1).map((s) => s.act_name).join(', ');
  const todos = computeTodos(g, state.role, ctx);
  const d = daysUntil(g.gig_date);
  const when = d === 0 ? 'Tonight' : d === 1 ? 'Tomorrow' : fmtDate(g.gig_date);
  const showTickets = can('admin', 'promoter', 'door', 'bar', 'artist', 'artist_manager') && g.capacity;
  const pct = g.capacity ? Math.min(100, Math.round((g.tickets_sold / g.capacity) * 100)) : 0;
  const times = can('engineer')
    ? [['Load-in', g.load_in], ['Soundcheck', g.soundcheck], ['Doors', g.doors], ['Curfew', g.curfew]]
    : [['Doors', g.doors], ['Curfew', g.curfew]];
  return `<article class="card gigcard" data-gig="${g.id}">
    <div class="row between"><span class="muted">${when}</span>${statusPill(g.status)}</div>
    <div class="head">${esc(head)}</div>
    ${support ? `<div class="muted small">+ ${esc(support)}</div>` : g.title && slots.length ? `<div class="muted small">${esc(g.title)}</div>` : ''}
    <div class="row small" style="margin:.6rem 0">${times.filter(([, t]) => t).map(([l, t]) => `<span>${l} <strong>${fmtTime(t)}</strong></span>`).join('') || '<span class="muted">Times not set</span>'}</div>
    ${showTickets ? `<div class="row between small"><span>${can('bar') ? 'Expected' : 'Tickets'}</span><span>${g.tickets_sold} / ${g.capacity}</span></div><div class="bar"><div style="width:${pct}%"></div></div>` : ''}
    ${can('admin', 'engineer', 'bar', 'door') && (g.contact_name) ? `<div class="small" style="margin-top:.6rem">Contact: ${esc(g.contact_name)}${g.contact_phone && can('admin', 'engineer') ? ' · ' + esc(g.contact_phone) : ''}</div>` : ''}
    ${todos.length ? `<div style="margin-top:.6rem;border-top:1px solid var(--line);padding-top:.5rem">
      <strong class="small">To do${openCount(todos) ? ` (${openCount(todos)})` : ''}</strong>
      <ul class="todo">${todos.map((t) => `<li class="${t.state}">${t.state === 'done' ? '✓' : t.state === 'info' ? '•' : '!'} ${esc(t.text)}</li>`).join('')}</ul></div>` : ''}
  </article>`;
}

export async function render(el) {
  const gigs = await q(sb.from('gigs').select('*, gig_slots(*)')
    .eq('venue_id', state.venue.venue_id).gte('gig_date', todayISO()).neq('status', 'cancelled')
    .order('gig_date').limit(12));
  const ctx = await loadGigContext(gigs);
  const next = gigs.slice(0, 6);
  const later = gigs.slice(6);

  el.innerHTML = `<div class="row between"><h1>Next up</h1>
      ${can('admin', 'promoter') ? '<button class="primary" id="newGig">+ New gig</button>' : ''}</div>
    ${next.length ? `<div class="swiper" id="sw">${next.map((g) => card(g, ctx)).join('')}</div>
      <div class="row" style="justify-content:center;gap:1rem">
        <button class="small" id="prev" aria-label="Previous gig">‹</button>
        <div class="dots" id="dots" style="margin:0">${next.map((_, i) => `<span class="${i ? '' : 'on'}"></span>`).join('')}</div>
        <button class="small" id="next" aria-label="Next gig">›</button></div>`
      : `<div class="card"><p>No upcoming gigs${can('artist', 'artist_manager') ? ' for your act here yet' : ''}.</p>
        ${can('admin', 'promoter') ? '<p class="muted">Add one with “New gig”, or from the calendar.</p>' : ''}</div>`}
    ${later.length ? `<h2>Later</h2><div class="card tight">${later.map((g) => `<div class="row between" style="padding:.35rem 0;cursor:pointer" data-gig="${g.id}">
        <span>${fmtDate(g.gig_date)} · ${esc((g.gig_slots || []).find((s) => s.is_headliner)?.act_name || g.gig_slots?.[0]?.act_name || g.title || 'TBC')}</span>
        <span class="row">${openCount(computeTodos(g, state.role, ctx)) ? `<span class="bad small">${openCount(computeTodos(g, state.role, ctx))} to do</span>` : ''}${statusPill(g.status)}</span></div>`).join('')}</div>` : ''}`;

  el.querySelectorAll('[data-gig]').forEach((c) => c.addEventListener('click', () => go('gig/' + c.dataset.gig)));
  el.querySelector('#newGig')?.addEventListener('click', () => go('gig/new'));
  const sw = el.querySelector('#sw');
  const step = () => sw.firstElementChild.offsetWidth + 16;
  el.querySelector('#prev')?.addEventListener('click', () => sw.scrollBy({ left: -step(), behavior: 'smooth' }));
  el.querySelector('#next')?.addEventListener('click', () => sw.scrollBy({ left: step(), behavior: 'smooth' }));
  if (sw) sw.addEventListener('scroll', () => {
    const i = Math.round(sw.scrollLeft / (sw.firstElementChild.offsetWidth + 16));
    el.querySelectorAll('#dots span').forEach((d, j) => d.classList.toggle('on', i === j));
  }, { passive: true });
}
