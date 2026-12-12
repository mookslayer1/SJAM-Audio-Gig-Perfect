import { sb, state, go, can } from '../app.js';
import {
  esc, q, toast, fmtLongDate, fmtTime, money, statusPill, STATUS, formData, field, area, check, select, lock, todayISO,
} from '../ui.js';
import { computeTodos } from '../todos.js';
import { renderActSheet, stockCheck } from '../techsheet.js';
import { loadGigContext } from './home.js';
import { posterBlock } from '../poster.js';
import { crewBox, peopleMap, personName } from '../crew.js';

const TIME_FIELDS = [['load_in', 'Load-in'], ['soundcheck', 'Soundcheck'], ['doors', 'Doors'], ['curfew', 'Curfew']];

async function promoters() {
  if (!can('admin')) return [];
  const people = await q(sb.rpc('venue_people', { p_venue: state.venue.venue_id }));
  return people.filter((p) => p.role === 'promoter');
}

function gigForm(g, promoterList) {
  const statuses = can('admin') ? Object.entries(STATUS) : [['enquiry', 'Enquiry'], ['pencil', 'Pencilled'], ['cancelled', 'Cancelled']];
  return `<div class="grid">
      ${field('Date', 'gig_date', g.gig_date, 'date', 'required')}
      ${field('Event title (optional)', 'title', g.title)}
      ${select('Status', 'status', statuses, g.status)}
      ${can('admin') ? select('Promoter (login)', 'promoter_id', [['', 'In-house / none'], ...promoterList.map((p) => [p.user_id, `${p.full_name || p.email}${p.company ? ' · ' + p.company : ''}`])], g.promoter_id) : ''}
    </div>
    <div class="grid">${TIME_FIELDS.map(([k, l]) => field(l, k, fmtTime(g[k]), 'time')).join('')}</div>
    <div class="grid">
      ${field('Capacity', 'capacity', g.capacity, 'number', 'min="0"')}
      ${field('Tickets sold', 'tickets_sold', g.tickets_sold ?? 0, 'number', 'min="0"')}
      ${field('Ticket price (£)', 'ticket_price', g.ticket_price, 'number', 'min="0" step="0.01"')}
      ${field('Ticket link', 'ticket_link', g.ticket_link, 'url', 'placeholder="https://…"')}
    </div>
    <div class="grid">
      ${field('Main contact name', 'contact_name', g.contact_name)}
      ${field('Contact phone', 'contact_phone', g.contact_phone, 'tel')}
      ${field('Contact email', 'contact_email', g.contact_email, 'email')}
    </div>
    ${area('Notes for everyone on this gig', 'public_notes', g.public_notes)}
    <div class="row">
      ${check('Contract signed', 'contract_signed', g.contract_signed)}
      ${check('Artwork received', 'poster_received', g.poster_received)}
      ${check('Day sheet sent', 'day_sheet_sent', g.day_sheet_sent)}
    </div>`;
}

async function renderNew(el, date) {
  if (!can('admin', 'promoter')) return go('home');
  const venue = await q(sb.from('venues').select('capacity').eq('id', state.venue.venue_id).single());
  const blank = { gig_date: date || todayISO(), status: can('admin') ? 'confirmed' : 'pencil', capacity: venue.capacity, tickets_sold: 0 };
  el.innerHTML = `<h1>New gig</h1><form class="card stack" id="f">${gigForm(blank, await promoters())}
    <div class="row"><button class="primary">Create gig</button><button type="button" onclick="history.back()">Cancel</button></div></form>`;
  el.querySelector('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    d.venue_id = state.venue.venue_id;
    if (can('promoter')) d.promoter_id = state.user.id;
    const g = await q(sb.from('gigs').insert(d).select('id').single());
    toast('Gig created. Now add the line-up.');
    go(`gig/${g.id}/lineup`);
  });
}

export async function render(el, params) {
  if (params[0] === 'new') return renderNew(el, params[1]);
  const gigId = params[0];
  const g = await q(sb.from('gigs').select('*, gig_slots(*), gig_crew(*)').eq('id', gigId).maybeSingle());
  if (!g) { el.innerHTML = '<div class="card">This gig doesn\'t exist or isn\'t shared with you.</div>'; return; }
  g.gig_slots.sort((a, b) => a.position - b.position);
  const ctx = await loadGigContext([g]);
  const isPromoter = can('promoter') && g.promoter_id === state.user.id;
  const canEdit = can('admin') || isPromoter;
  const mySlots = g.gig_slots.filter((s) => ctx.myActIds.has(s.act_id));

  const tabs = [
    ['overview', 'Overview', true],
    ['lineup', 'Line-up', canEdit],
    ['tech', 'Tech sheet', can('admin', 'engineer') || isPromoter],
    ['hosp', 'Hospitality', can('admin', 'bar') || isPromoter],
    ['door', 'Door', can('admin', 'door')],
    ['guests', 'Guest list', canEdit || mySlots.length > 0],
    ['money', can('artist', 'artist_manager') ? 'Your deal' : 'Money', canEdit || mySlots.length > 0],
    ['notes', 'Show notes', can('admin', 'engineer')],
  ].filter((t) => t[2]);
  let tab = tabs.some((t) => t[0] === params[1]) ? params[1] : 'overview';

  const head = g.gig_slots.find((s) => s.is_headliner)?.act_name || g.gig_slots[0]?.act_name || g.title || 'TBC';
  const shell = () => {
    el.innerHTML = `<div class="no-print"><a href="#/calendar/${g.gig_date.slice(0, 7)}" class="small">← Calendar</a></div>
      <div class="row between"><div><div class="muted">${fmtLongDate(g.gig_date)}</div><h1>${esc(head)}</h1></div>${statusPill(g.status)}</div>
      <div class="tabs no-print">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="pane"></div>`;
    el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      tab = b.dataset.tab;
      history.replaceState(null, '', `#/gig/${g.id}/${tab}`);
      shell();
    }));
    const pane = el.querySelector('#pane');
    const fn = { overview, lineup, tech, hosp, door, guests, money: moneyTab, notes }[tab];
    fn(pane).catch((e) => console.error(e));
  };

  const reload = () => render(el, [gigId, tab]);

  async function overview(pane) {
    const todos = computeTodos(g, state.role, ctx);
    const times = TIME_FIELDS.filter(([k]) => g[k]).map(([k, l]) => `<span>${l} <strong>${fmtTime(g[k])}</strong></span>`).join('');
    pane.innerHTML = `<div class="card stack">
        <div class="row">${times || '<span class="muted">Times not set yet</span>'}</div>
        <div><strong>Line-up:</strong> ${g.gig_slots.length ? g.gig_slots.map((s) => `${esc(s.act_name)}${s.set_start ? ` (${fmtTime(s.set_start)})` : ''}`).join(' · ') : '<span class="muted">TBC</span>'}</div>
        ${g.capacity ? `<div>${can('bar') ? 'Expected' : 'Tickets'}: <strong>${g.tickets_sold} / ${g.capacity}</strong>${g.ticket_price && !can('bar', 'door') ? ` at ${money(g.ticket_price)}` : ''}${g.ticket_link ? ` · <a href="${esc(g.ticket_link)}" target="_blank" rel="noopener">ticket page</a>` : ''}</div>` : ''}
        ${g.contact_name ? `<div>Contact: ${esc(g.contact_name)}${can('admin', 'engineer') || isPromoter ? ` ${esc(g.contact_phone || '')} ${esc(g.contact_email || '')}` : ''}</div>` : ''}
        ${g.public_notes ? `<div class="reqbox">${esc(g.public_notes)}</div>` : ''}
        ${todos.length ? `<div><strong>To do</strong><ul class="todo">${todos.map((t) => `<li class="${t.state}">${t.state === 'done' ? '✓' : t.state === 'info' ? '•' : '!'} ${esc(t.text)}</li>`).join('')}</ul></div>` : ''}
      </div>
      ${mySlots.map((s) => `<div class="card stack"><h2 style="margin:0">${esc(s.act_name)}</h2>
        <div class="row">${s.set_start ? `On stage ${fmtTime(s.set_start)}${s.set_end ? '–' + fmtTime(s.set_end) : ''}` : 'Set time TBC'}${s.soundcheck_time ? ` · soundcheck ${fmtTime(s.soundcheck_time)}` : ''}</div>
        <div class="row">
          <a class="btn" href="#/act/${s.act_id}">Edit tech pack and rider</a>
          ${s.tech_confirmed_at ? '<span class="ok">✓ Tech pack confirmed</span>' : `<button class="primary" data-confirm="tech" data-slot="${s.id}">Confirm tech pack is right</button>`}
          ${s.rider_confirmed_at ? '<span class="ok">✓ Rider confirmed</span>' : `<button data-confirm="rider" data-slot="${s.id}">Confirm rider</button>`}
        </div></div>`).join('')}
      ${canEdit ? `<form class="card stack" id="gf"><h2 style="margin-top:0">Gig details</h2>${gigForm(g, await promoters())}
        <div class="row"><button class="primary">Save</button>${can('admin') ? '<button type="button" class="danger" id="del">Delete gig</button>' : ''}</div></form>` : ''}`;
    if (can('admin', 'engineer')) {
      const people = await peopleMap();
      const box = crewBox(g, g.gig_crew || [], people, reload);
      const first = pane.querySelector('.card');
      first ? first.after(box) : pane.append(box);
    }
    const canPoster = canEdit || mySlots.length > 0;
    if (g.poster_path || canPoster) pane.prepend(posterBlock(g, canPoster, reload));
    pane.querySelectorAll('[data-confirm]').forEach((b) => b.addEventListener('click', async () => {
      await q(sb.rpc('confirm_slot', { p_slot: b.dataset.slot, p_part: b.dataset.confirm }));
      toast('Confirmed — thanks');
      reload();
    }));
    pane.querySelector('#gf')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(e.target);
      if (!can('admin')) delete d.promoter_id;
      await q(sb.from('gigs').update(d).eq('id', g.id));
      toast('Saved');
      reload();
    });
    pane.querySelector('#del')?.addEventListener('click', async () => {
      if (!confirm('Delete this gig and everything attached to it? This can\'t be undone.')) return;
      await q(sb.from('gigs').delete().eq('id', g.id));
      toast('Gig deleted');
      go('calendar');
    });
  }

  async function lineup(pane) {
    const known = await q(sb.from('venue_acts').select('act_id, acts(name)').eq('venue_id', state.venue.venue_id));
    const onBill = new Set(g.gig_slots.map((s) => s.act_id));
    const options = known.filter((k) => k.acts && !onBill.has(k.act_id)).sort((a, b) => a.acts.name.localeCompare(b.acts.name));
    pane.innerHTML = `${g.gig_slots.map((s) => `<form class="card stack" data-slot="${s.id}">
        <div class="row between"><h3 style="margin:0">${esc(s.act_name)}</h3><a class="small" href="#/act/${s.act_id}">Tech pack and rider →</a></div>
        <div class="grid">
          ${field('Running order (1 = first on)', 'position', s.position, 'number', 'min="1"')}
          ${field('Soundcheck', 'soundcheck_time', fmtTime(s.soundcheck_time), 'time')}
          ${field('Set start', 'set_start', fmtTime(s.set_start), 'time')}
          ${field('Set end', 'set_end', fmtTime(s.set_end), 'time')}
        </div>
        ${check('Headliner', 'is_headliner', s.is_headliner)}
        ${area('Changeover notes', 'changeover_notes', s.changeover_notes)}
        <div class="row"><button class="primary small">Save</button><button type="button" class="small danger" data-remove="${s.id}">Remove from line-up</button></div>
      </form>`).join('') || '<p class="muted">No acts on this gig yet.</p>'}
      <form class="card stack" id="add"><h2 style="margin-top:0">Add an act</h2>
        ${options.length ? select('Act the venue already knows', 'act_id', [['', 'Choose…'], ...options.map((o) => [o.act_id, o.acts.name])], '') : ''}
        ${field('…or a new act name', 'new_name', '')}
        <button class="primary">Add to line-up</button>
        <p class="small muted">To let the band fill in their own tech pack, invite them from People once they're added.</p>
      </form>`;
    pane.querySelectorAll('form[data-slot]').forEach((f) => f.addEventListener('submit', async (e) => {
      e.preventDefault();
      await q(sb.from('gig_slots').update(formData(f)).eq('id', f.dataset.slot));
      toast('Saved');
      reload();
    }));
    pane.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Remove this act from the gig? Their deal and guest list for this gig go too.')) return;
      await q(sb.from('gig_slots').delete().eq('id', b.dataset.remove));
      reload();
    }));
    pane.querySelector('#add').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(e.target);
      let actId = d.act_id;
      if (!actId && d.new_name) actId = await q(sb.rpc('create_act', { p_venue: state.venue.venue_id, p_name: d.new_name }));
      if (!actId) return toast('Choose an act or type a new name', true);
      const pos = Math.max(0, ...g.gig_slots.map((s) => s.position)) + 1;
      await q(sb.from('gig_slots').insert({ gig_id: g.id, act_id: actId, position: pos, is_headliner: g.gig_slots.length === 0 }));
      toast('Added');
      reload();
    });
  }

  async function tech(pane) {
    const actIds = g.gig_slots.map((s) => s.act_id);
    const tps = actIds.length ? await q(sb.from('tech_packs').select('*').in('act_id', actIds)) : [];
    const tpMap = Object.fromEntries(tps.map((t) => [t.act_id, t]));
    let equipment = null, pastNotes = [];
    if (can('admin', 'engineer')) {
      equipment = await q(sb.from('equipment').select('*').eq('venue_id', state.venue.venue_id));
      if (actIds.length) pastNotes = await q(sb.from('show_notes').select('*').in('act_id', actIds).neq('gig_id', g.id).order('created_at', { ascending: false }).limit(30));
    }
    const flags = stockCheck(g.gig_slots, tpMap, equipment);
    const venuePack = await q(sb.from('venue_packs').select('desk, stagebox, monitors').eq('venue_id', state.venue.venue_id).maybeSingle());
    const crewPeople = (g.gig_crew || []).length ? await peopleMap() : {};
    const crewLine = (g.gig_crew || []).map((c) => `${esc(c.role)}: ${esc(personName(crewPeople, c.user_id))}`).join(' · ');
    pane.innerHTML = `<div class="card sheet">
      <div class="row between"><h2 style="margin:0">Tech sheet</h2><button class="no-print" id="print">Print day sheet</button></div>
      <div class="small muted">${fmtLongDate(g.gig_date)} · ${TIME_FIELDS.filter(([k]) => g[k]).map(([k, l]) => `${l} ${fmtTime(g[k])}`).join(' · ')}</div>
      <div class="small">${crewLine ? 'Crew: ' + crewLine : '<span class="flag">No engineer rostered</span>'}</div>
      ${venuePack?.desk ? `<div class="small muted">Desk: ${esc(venuePack.desk)}${venuePack.stagebox ? ' · Stagebox: ' + esc(venuePack.stagebox) : ''}</div>` : ''}
      ${equipment ? (flags.length ? `<div class="reqbox"><strong>Stock check</strong>${flags.map((f) => `<div class="flag ${f.level === 'amber' ? 'amber' : ''}">${f.level === 'amber' ? '•' : '!'} ${esc(f.text)}</div>`).join('')}</div>`
        : g.gig_slots.length ? '<div class="reqbox ok">Stock check: the venue has enough kit for every act (assuming full changeovers).</div>' : '') : ''}
      ${g.gig_slots.map((s) => renderActSheet(s, tpMap[s.act_id], pastNotes.filter((n) => n.act_id === s.act_id).slice(0, 3))
        + (can('admin', 'engineer') && !s.tech_confirmed_at ? `<button class="small no-print" data-confirm="${s.id}">Mark input list confirmed</button>` : '')).join('<hr style="border-color:var(--line)">') || '<p class="muted">No acts yet.</p>'}
    </div>`;
    pane.querySelector('#print').onclick = () => window.print();
    pane.querySelectorAll('[data-confirm]').forEach((b) => b.addEventListener('click', async () => {
      await q(sb.rpc('confirm_slot', { p_slot: b.dataset.confirm, p_part: 'tech' }));
      reload();
    }));
  }

  async function hosp(pane) {
    const actIds = g.gig_slots.map((s) => s.act_id);
    const riders = actIds.length ? await q(sb.from('riders').select('*').in('act_id', actIds)) : [];
    const sens = actIds.length && can('admin', 'bar') ? await q(sb.from('rider_sensitive').select('act_id, details').in('act_id', actIds)) : [];
    const rMap = Object.fromEntries(riders.map((r) => [r.act_id, r]));
    const sMap = Object.fromEntries(sens.map((r) => [r.act_id, r]));
    const line = (l, v) => (v ? `<div><strong>${l}:</strong> ${esc(v)}</div>` : '');
    pane.innerHTML = `<div class="card"><div>Expected: <strong>${g.tickets_sold}${g.capacity ? ' / ' + g.capacity : ''}</strong> · Doors ${fmtTime(g.doors) || 'TBC'} · Curfew ${fmtTime(g.curfew) || 'TBC'}</div></div>
      ${g.gig_slots.map((s) => {
        const r = rMap[s.act_id] || {};
        return `<div class="card"><div class="row between"><h3 style="margin:0">${esc(s.act_name)}</h3>
          ${s.rider_confirmed_at ? '<span class="ok small">✓ confirmed by act</span>' : '<span class="warn small">not confirmed</span>'}</div>
          <div class="reqbox">${line('Hospitality', r.hospitality) + line('Food', r.food) + line('Drinks', r.drinks) + line('Accommodation', r.accommodation) + line('Other', r.other) || '<span class="muted">No rider yet.</span>'}
          ${sMap[s.act_id] ? `<div class="flag">Allergies / access: ${esc(sMap[s.act_id].details)}</div>` : ''}</div>
          ${can('admin') && !s.rider_confirmed_at ? `<button class="small" data-confirm="${s.id}" style="margin-top:.5rem">Mark rider confirmed</button>` : ''}
        </div>`;
      }).join('') || '<p class="muted">No acts yet.</p>'}`;
    pane.querySelectorAll('[data-confirm]').forEach((b) => b.addEventListener('click', async () => {
      await q(sb.rpc('confirm_slot', { p_slot: b.dataset.confirm, p_part: 'rider' }));
      reload();
    }));
  }

  async function door(pane) {
    const guests = await q(sb.from('guest_list').select('*').eq('gig_id', g.id).order('name'));
    const total = guests.reduce((n, x) => n + 1 + x.plus_ones, 0);
    const inNow = guests.filter((x) => x.checked_in).reduce((n, x) => n + 1 + x.plus_ones, 0);
    pane.innerHTML = `<div class="card stack" style="text-align:center">
        <div class="muted">Through the door</div>
        <div style="font-size:3rem;font-weight:800" id="count">${g.door_count}</div>
        <div class="muted small">Capacity ${g.capacity ?? '?'} · advance tickets ${g.tickets_sold} · guests ${inNow}/${total} in</div>
        <div class="row" style="justify-content:center">
          <button class="big" data-d="-1" aria-label="Minus one">−1</button>
          <button class="big primary" data-d="1" aria-label="Plus one">+1</button>
          <button class="big" data-d="5" aria-label="Plus five">+5</button>
        </div>
        ${g.capacity && g.door_count >= g.capacity ? '<div class="flag">At capacity</div>' : ''}
      </div>
      <div class="card"><h2 style="margin-top:0">Guest list</h2>
        <input id="find" placeholder="Search names…" style="margin-bottom:.5rem">
        <div id="gl">${guests.map((x) => `<label class="check" data-name="${esc(x.name.toLowerCase())}" style="padding:.4rem 0;border-bottom:1px solid var(--line)">
          <input type="checkbox" data-guest="${x.id}" ${x.checked_in ? 'checked' : ''}>${esc(x.name)}${x.plus_ones ? ` +${x.plus_ones}` : ''}</label>`).join('') || '<span class="muted">No guests listed.</span>'}</div>
      </div>`;
    pane.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', async () => {
      const c = await q(sb.rpc('door_adjust', { p_gig: g.id, p_delta: Number(b.dataset.d) }));
      g.door_count = c;
      pane.querySelector('#count').textContent = c;
    }));
    pane.querySelectorAll('[data-guest]').forEach((c) => c.addEventListener('change', async () => {
      await q(sb.rpc('guest_check_in', { p_guest: c.dataset.guest, p_value: c.checked }));
    }));
    pane.querySelector('#find').addEventListener('input', (e) => {
      const t = e.target.value.toLowerCase();
      pane.querySelectorAll('#gl [data-name]').forEach((r) => (r.style.display = r.dataset.name.includes(t) ? '' : 'none'));
    });
  }

  async function guests(pane) {
    const list = await q(sb.from('guest_list').select('*').eq('gig_id', g.id).order('created_at'));
    const actOpts = canEdit ? [['', 'Venue / promoter'], ...g.gig_slots.map((s) => [s.act_id, s.act_name])] : mySlots.map((s) => [s.act_id, s.act_name]);
    const nameOf = (id) => g.gig_slots.find((s) => s.act_id === id)?.act_name || 'Venue / promoter';
    pane.innerHTML = `<div class="card"><div class="table-wrap"><table>
        <thead><tr><th>Name</th><th>+</th><th>For</th><th>In</th><th></th></tr></thead>
        <tbody>${list.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.plus_ones || ''}</td><td class="small">${esc(nameOf(x.act_id))}</td><td>${x.checked_in ? '✓' : ''}</td>
          <td><button class="small danger" data-del="${x.id}">Remove</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nobody on the list yet.</td></tr>'}</tbody></table></div></div>
      <form class="card stack" id="add"><h2 style="margin-top:0">Add a guest</h2>
        <div class="grid">${field('Name', 'name', '', 'text', 'required')}${field('Plus ones', 'plus_ones', 0, 'number', 'min="0" max="10"')}
        ${select('On behalf of', 'act_id', actOpts, actOpts[0]?.[0])}</div>
        <button class="primary">Add</button>
        <p class="small muted">Guest names are deleted 30 days after the gig.</p></form>`;
    pane.querySelector('#add').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(e.target);
      d.gig_id = g.id;
      d.plus_ones = d.plus_ones || 0;
      await q(sb.from('guest_list').insert(d));
      toast('Added');
      reload();
    });
    pane.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      await q(sb.from('guest_list').delete().eq('id', b.dataset.del));
      reload();
    }));
  }

  async function moneyTab(pane) {
    const slotIds = g.gig_slots.map((s) => s.id);
    const deals = slotIds.length ? await q(sb.from('slot_deals').select('*').in('slot_id', slotIds)) : [];
    const dMap = Object.fromEntries(deals.map((d) => [d.slot_id, d]));
    const fin = can('admin') ? await q(sb.from('gig_finance').select('*').eq('gig_id', g.id).maybeSingle()) : null;
    const visibleSlots = canEdit ? g.gig_slots : mySlots;
    const types = [['', 'Not set'], ['guarantee', 'Guarantee (flat fee)'], ['door_split', 'Door split'], ['versus', 'Guarantee vs door split'], ['free', 'Free / expenses only']];
    const fmtMoney = (n) => (n == null ? '' : money(n));
    pane.innerHTML = `${visibleSlots.map((s) => {
        const d = dMap[s.id] || {};
        return `<form class="card stack" data-slot="${s.id}"><h3 style="margin:0">${esc(s.act_name)}</h3>
          <div class="grid">${select('Deal', 'deal_type', types, d.deal_type)}${field('Fee / guarantee (£)', 'fee', d.fee, 'number', 'min="0" step="0.01"')}
          ${field('Door split %', 'door_split_pct', d.door_split_pct, 'number', 'min="0" max="100" step="0.5"')}</div>
          ${area('Deal notes', 'notes', d.notes)}${check('Paid', 'paid', d.paid)}
          ${canEdit ? '<button class="primary small" data-edit-only>Save deal</button>' : ''}</form>`;
      }).join('') || '<p class="muted">No acts yet.</p>'}
      ${fin !== null || can('admin') ? `<form class="card stack" id="fin"><h2 style="margin-top:0">Venue figures <span class="small muted">(venue management only)</span></h2>
        <div class="grid">${field('Door takings (£)', 'door_takings', fin?.door_takings, 'number', 'step="0.01"')}${field('Bar takings (£)', 'bar_takings', fin?.bar_takings, 'number', 'step="0.01"')}
        ${field('Costs (£)', 'costs', fin?.costs, 'number', 'step="0.01"')}</div>
        ${area('Settlement notes', 'settlement_notes', fin?.settlement_notes)}${check('Settled', 'settled', fin?.settled)}
        <div class="muted small">Ticket income (advance): ${fmtMoney((g.ticket_price || 0) * (g.tickets_sold || 0))} · Fees: ${fmtMoney(deals.reduce((n, d) => n + Number(d.fee || 0), 0))}</div>
        <button class="primary small">Save figures</button></form>` : ''}`;
    if (!canEdit) pane.querySelectorAll('form[data-slot]').forEach(lock);
    pane.querySelectorAll('form[data-slot]').forEach((f) => f.addEventListener('submit', async (e) => {
      e.preventDefault();
      await q(sb.from('slot_deals').upsert({ slot_id: f.dataset.slot, ...formData(f) }));
      toast('Deal saved');
    }));
    pane.querySelector('#fin')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(e.target);
      await q(sb.from('gig_finance').upsert({ gig_id: g.id, ...d }));
      if (d.settled && g.status !== 'settled') await q(sb.from('gigs').update({ status: 'settled' }).eq('id', g.id));
      toast('Saved');
    });
  }

  async function notes(pane) {
    const list = await q(sb.from('show_notes').select('*').eq('gig_id', g.id).order('created_at'));
    const nameOf = (id) => g.gig_slots.find((s) => s.act_id === id)?.act_name || 'Whole night';
    pane.innerHTML = `<div class="card">${list.map((n) => `<div style="padding:.4rem 0;border-bottom:1px solid var(--line)">
        <strong>${esc(nameOf(n.act_id))}</strong>${n.scene_name ? ` · scene <code>${esc(n.scene_name)}</code>` : ''}<div>${esc(n.body)}</div>
        <div class="small muted">${new Date(n.created_at).toLocaleString('en-GB')}${n.author === state.user.id ? ` · <a href="#" data-del="${n.id}">delete</a>` : ''}</div></div>`).join('') || '<span class="muted">No notes yet. Notes here show up next time the act plays.</span>'}</div>
      <form class="card stack" id="add"><h2 style="margin-top:0">Add a note</h2>
        ${select('About', 'act_id', [['', 'Whole night'], ...g.gig_slots.map((s) => [s.act_id, s.act_name])], '')}
        ${area('What worked, what to change next time', 'body', '', 'required')}
        ${field('Desk scene / show file name', 'scene_name', '')}
        <button class="primary">Save note</button></form>`;
    pane.querySelector('#add').addEventListener('submit', async (e) => {
      e.preventDefault();
      await q(sb.from('show_notes').insert({ gig_id: g.id, author: state.user.id, ...formData(e.target) }));
      reload();
    });
    pane.querySelectorAll('[data-del]').forEach((a) => a.addEventListener('click', async (e) => {
      e.preventDefault();
      await q(sb.from('show_notes').delete().eq('id', a.dataset.del));
      reload();
    }));
  }

  shell();
}
