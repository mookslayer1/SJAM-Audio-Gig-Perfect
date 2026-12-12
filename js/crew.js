import { sb, state, can } from './app.js';
import { esc, q, toast } from './ui.js';

export const CREW_ROLES = ['FOH', 'Monitors', 'Lighting', 'Stage', 'Tech'];

/** Everyone at the venue the current user is allowed to see, keyed by user id. */
export async function peopleMap() {
  const rows = await q(sb.rpc('venue_people', { p_venue: state.venue.venue_id }));
  return Object.fromEntries(rows.map((p) => [p.user_id, p]));
}
export const personName = (people, id) => {
  const p = people[id];
  return p ? (p.full_name || (p.email || '').split('@')[0] || 'Engineer') : 'Engineer';
};

/**
 * Crew box for a gig. Managers can roster any engineer; engineers can put
 * themselves on or take themselves off.
 */
export function crewBox(gig, crew, people, onChange) {
  const wrap = document.createElement('div');
  wrap.className = 'card';
  const mine = crew.find((c) => c.user_id === state.user.id);
  const candidates = Object.values(people).filter((p) => ['engineer', 'admin'].includes(p.role) && !crew.some((c) => c.user_id === p.user_id));
  wrap.innerHTML = `<h2 style="margin-top:0">Crew</h2>
    ${crew.length ? `<ul class="todo">${crew.map((c) => `<li class="done" style="color:var(--text)">
        <strong>${esc(c.role)}</strong>&nbsp;${esc(personName(people, c.user_id))}${c.user_id === state.user.id ? ' (you)' : ''}${c.note ? ` <span class="muted small">· ${esc(c.note)}</span>` : ''}
        ${can('admin') || c.user_id === state.user.id ? `<button class="small danger" data-off="${c.user_id}" style="margin-left:auto">Remove</button>` : ''}</li>`).join('')}</ul>`
      : '<p class="flag">No engineer on this gig yet.</p>'}
    <div class="row no-print" style="margin-top:.5rem">
      ${can('engineer') && !mine ? `<select data-myrole style="width:auto">${CREW_ROLES.map((r) => `<option>${r}</option>`).join('')}</select><button class="primary" data-me>I'll do this gig</button>` : ''}
      ${can('admin') && candidates.length ? `<select data-who style="width:auto">${candidates.map((p) => `<option value="${p.user_id}">${esc(p.full_name || p.email)}${p.user_id === state.user.id ? ' (you)' : ''}</option>`).join('')}</select>
        <select data-role style="width:auto">${CREW_ROLES.map((r) => `<option>${r}</option>`).join('')}</select><button data-add>Add to crew</button>` : ''}
      ${can('admin') && !candidates.length && !Object.values(people).some((p) => p.role === 'engineer') ? '<span class="small muted">No engineers yet. <a href="#/people">Invite one from People</a>.</span>' : ''}
    </div>`;
  wrap.querySelector('[data-me]')?.addEventListener('click', async () => {
    await q(sb.from('gig_crew').insert({ gig_id: gig.id, user_id: state.user.id, role: wrap.querySelector('[data-myrole]').value }));
    toast("You're on this gig");
    onChange();
  });
  wrap.querySelector('[data-add]')?.addEventListener('click', async () => {
    await q(sb.from('gig_crew').insert({ gig_id: gig.id, user_id: wrap.querySelector('[data-who]').value, role: wrap.querySelector('[data-role]').value }));
    toast('Added to crew');
    onChange();
  });
  wrap.querySelectorAll('[data-off]').forEach((b) => b.addEventListener('click', async () => {
    await q(sb.from('gig_crew').delete().eq('gig_id', gig.id).eq('user_id', b.dataset.off));
    onChange();
  }));
  return wrap;
}
