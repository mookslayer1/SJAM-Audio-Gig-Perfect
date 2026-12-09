import { sb, state, can } from '../app.js';
import { esc, q, toast, formData, field, area, lock } from '../ui.js';

const SECTIONS = [
  ['Getting in', [['load_in', 'Load-in and access'], ['parking', 'Parking'], ['curfew', 'Curfew and noise limits']]],
  ['Room and stage', [['capacity', 'Capacity'], ['stage', 'Stage size and layout'], ['power', 'Power on stage']]],
  ['Sound', [['desk', 'Mixing desk'], ['stagebox', 'Stagebox / inputs'], ['pa', 'PA system'], ['monitors', 'Monitors'], ['backline', 'House backline'], ['recording', 'Recording (e.g. Setmixer multitrack)']]],
  ['Hospitality', [['hospitality', 'What we provide'], ['green_room', 'Green room']]],
  ['Contacts and other', [['contacts', 'Who to contact'], ['other', 'Anything else']]],
];

export async function render(el) {
  const [venue, pack] = await Promise.all([
    q(sb.from('venues').select('*').eq('id', state.venue.venue_id).single()),
    q(sb.from('venue_packs').select('*').eq('venue_id', state.venue.venue_id).maybeSingle()),
  ]);
  const p = pack || {};
  const canEdit = can('admin', 'engineer');
  el.innerHTML = `<div class="row between"><h1>${esc(venue.name)} venue pack</h1><button id="print" class="no-print">Print / save PDF</button></div>
    ${can('admin') ? `<form class="card stack no-print" id="vf"><h2 style="margin-top:0">Venue</h2>
      <div class="grid">${field('Venue name', 'name', venue.name, 'text', 'required')}${field('Address', 'address', venue.address)}${field('Capacity (number, used for new gigs)', 'capacity', venue.capacity, 'number', 'min="0"')}</div>
      <button class="primary small">Save venue</button></form>` : venue.address ? `<p class="muted">${esc(venue.address)}</p>` : ''}
    <form id="pf">${SECTIONS.map(([title, fields]) => `<div class="card stack"><h2 style="margin-top:0">${title}</h2>
      ${fields.map(([k, l]) => area(l, k, p[k], 'rows="2"')).join('')}</div>`).join('')}
      ${canEdit ? '<button class="primary" data-edit-only>Save venue pack</button>' : ''}</form>
    <p class="small muted">Last updated ${p.updated_at ? new Date(p.updated_at).toLocaleDateString('en-GB') : 'never'}.</p>`;
  el.querySelector('#print').onclick = () => window.print();
  const pf = el.querySelector('#pf');
  if (!canEdit) lock(pf);
  else pf.addEventListener('submit', async (e) => {
    e.preventDefault();
    await q(sb.from('venue_packs').update({ ...formData(pf), updated_by: state.user.id }).eq('venue_id', state.venue.venue_id));
    toast('Venue pack saved');
  });
  el.querySelector('#vf')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await q(sb.from('venues').update(formData(e.target)).eq('id', state.venue.venue_id));
    state.venue.name = e.target.name.value;
    toast('Saved');
  });
}
