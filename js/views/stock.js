import { sb, state, go, can } from '../app.js';
import { esc, q, toast, formData, field, select, modal } from '../ui.js';

const CATS = [['mic', 'Mics'], ['di', 'DI boxes'], ['stand', 'Stands'], ['cable', 'Cables'], ['wedge', 'Wedges'], ['iem', 'IEM packs'], ['stagebox', 'Stageboxes'], ['backline', 'Backline'], ['other', 'Other']];

export async function render(el) {
  if (!can('admin', 'engineer')) return go('home');
  const items = await q(sb.from('equipment').select('*').eq('venue_id', state.venue.venue_id).order('name'));
  el.innerHTML = `<div class="row between"><h1>Equipment stock</h1><button class="primary" id="add">+ Add item</button></div>
    <p class="muted small">This list feeds the stock check on each gig's tech sheet. Personal kit counts too, so set its quantity to 0 when it isn't in the building.</p>
    ${CATS.map(([c, l]) => {
      const list = items.filter((i) => i.category === c);
      if (!list.length) return '';
      return `<div class="card tight"><h2 style="margin:0 0 .4rem">${l} <span class="muted small">${list.reduce((n, i) => n + i.quantity - i.in_repair, 0)} working</span></h2>
        <table><tbody>${list.map((i) => `<tr data-id="${i.id}" style="cursor:pointer">
          <td><strong>${esc(i.name)}</strong>${i.owner_id ? ` <span class="pill">${i.owner_id === state.user.id ? 'your kit' : 'personal'}</span>` : ''}${i.notes ? `<div class="small muted">${esc(i.notes)}</div>` : ''}</td>
          <td class="num">${i.quantity}</td><td class="small ${i.in_repair ? 'bad' : 'muted'}">${i.in_repair ? `${i.in_repair} in repair` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    }).join('') || '<div class="card muted">No equipment listed yet. Start with mics, DIs, stands and wedges.</div>'}`;

  const edit = (item = { category: 'mic', quantity: 1, in_repair: 0 }) => {
    const d = modal(`<form method="dialog" class="stack" id="ef"><h2 style="margin-top:0">${item.id ? 'Edit item' : 'Add item'}</h2>
      ${select('Type', 'category', CATS, item.category)}
      ${field('Name / model', 'name', item.name, 'text', 'required placeholder="SM58"')}
      <div class="grid">${field('Quantity', 'quantity', item.quantity, 'number', 'min="0"')}${field('In repair', 'in_repair', item.in_repair, 'number', 'min="0"')}</div>
      ${field('Notes', 'notes', item.notes)}
      <label class="check"><input type="checkbox" name="personal" ${item.owner_id ? 'checked' : ''}>My personal kit (not the venue's)</label>
      <div class="row"><button class="primary" value="save">Save</button><button type="button" data-close>Cancel</button>
      ${item.id ? '<button type="button" class="danger" id="del">Delete</button>' : ''}</div></form>`);
    d.querySelector('#ef').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = formData(e.target);
      const row = { venue_id: state.venue.venue_id, category: f.category, name: f.name, quantity: f.quantity ?? 0, in_repair: f.in_repair ?? 0, notes: f.notes,
        owner_id: f.personal ? (item.owner_id || state.user.id) : null };
      if (item.id) await q(sb.from('equipment').update(row).eq('id', item.id));
      else await q(sb.from('equipment').insert(row));
      d.close(); toast('Saved'); render(el);
    });
    d.querySelector('#del')?.addEventListener('click', async () => {
      await q(sb.from('equipment').delete().eq('id', item.id));
      d.close(); render(el);
    });
  };
  el.querySelector('#add').onclick = () => edit();
  el.querySelectorAll('tr[data-id]').forEach((r) => r.addEventListener('click', () => edit(items.find((i) => i.id === r.dataset.id))));
}
