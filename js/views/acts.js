import { sb, state, go, can } from '../app.js';
import { esc, q, toast } from '../ui.js';

export async function render(el) {
  let acts;
  if (can('artist', 'artist_manager')) {
    const mine = await q(sb.from('act_members').select('act_id').eq('user_id', state.user.id));
    acts = mine.length ? await q(sb.from('acts').select('id, name, genre, hometown').in('id', mine.map((m) => m.act_id)).order('name')) : [];
    if (acts.length === 1) return go('act/' + acts[0].id);
  } else {
    const links = await q(sb.from('venue_acts').select('act_id, acts(id, name, genre, hometown)').eq('venue_id', state.venue.venue_id));
    acts = links.map((l) => l.acts).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  }
  el.innerHTML = `<div class="row between"><h1>${can('artist', 'artist_manager') ? 'Your acts' : 'Acts'}</h1>
      ${can('admin', 'engineer', 'promoter') ? '<form id="new" class="row"><input name="name" placeholder="New act name" required style="width:auto"><button class="primary">Add act</button></form>' : ''}</div>
    <input id="find" placeholder="Search acts…" style="margin-bottom:.75rem">
    <div class="card tight" id="list">${acts.map((a) => `<div class="row between" style="padding:.45rem 0;border-bottom:1px solid var(--line);cursor:pointer" data-act="${a.id}" data-name="${esc(a.name.toLowerCase())}">
      <span><strong>${esc(a.name)}</strong> <span class="muted small">${esc([a.genre, a.hometown].filter(Boolean).join(' · '))}</span></span><span class="muted">›</span></div>`).join('')
      || `<span class="muted">${can('artist', 'artist_manager') ? 'You are not linked to an act yet. Ask the venue to invite you for your act.' : 'No acts yet.'}</span>`}</div>`;
  el.querySelectorAll('[data-act]').forEach((r) => r.addEventListener('click', () => go('act/' + r.dataset.act)));
  el.querySelector('#find').addEventListener('input', (e) => {
    const t = e.target.value.toLowerCase();
    el.querySelectorAll('[data-name]').forEach((r) => (r.style.display = r.dataset.name.includes(t) ? '' : 'none'));
  });
  el.querySelector('#new')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = await q(sb.rpc('create_act', { p_venue: state.venue.venue_id, p_name: e.target.name.value }));
    toast('Act added');
    go('act/' + id);
  });
}
