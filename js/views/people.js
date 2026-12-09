import { sb, state, go, can } from '../app.js';
import { esc, q, toast, formData, field, select, ROLE_LABEL } from '../ui.js';

export async function render(el, params) {
  if (!can('admin')) return go('home');
  const presetAct = params[0] === 'invite' ? params[1] : '';
  const [people, invites, links] = await Promise.all([
    q(sb.rpc('venue_people', { p_venue: state.venue.venue_id })),
    q(sb.from('invites').select('*, acts(name)').eq('venue_id', state.venue.venue_id).order('created_at', { ascending: false })),
    q(sb.from('venue_acts').select('act_id, acts(name)').eq('venue_id', state.venue.venue_id)),
  ]);
  const acts = links.filter((l) => l.acts).sort((a, b) => a.acts.name.localeCompare(b.acts.name));
  const roles = Object.entries(ROLE_LABEL);
  const siteUrl = location.origin + location.pathname;

  el.innerHTML = `<h1>People</h1>
    <form class="card stack" id="inv"><h2 style="margin-top:0">Invite someone</h2>
      <div class="grid">${field('Their email', 'email', '', 'email', 'required')}
      ${select('Role', 'role', roles, presetAct ? 'artist' : 'engineer')}
      ${select('Act (for artists and artist management)', 'act_id', [['', '—'], ...acts.map((a) => [a.act_id, a.acts.name])], presetAct)}
      ${field('Company (promoters)', 'company', '')}</div>
      <button class="primary">Create invite</button>
      <p class="small muted">The app doesn't send invite emails. After creating the invite, send them the message it gives you. They sign in with this email and land straight in the venue.</p>
    </form>
    <div class="card"><h2 style="margin-top:0">Team and partners</h2>
      <div class="table-wrap"><table><thead><tr><th>Name</th><th>Role</th><th></th></tr></thead><tbody>
      ${people.map((p) => `<tr><td>${esc(p.full_name || p.email)}<div class="small muted">${esc(p.email || '')}${p.phone ? ' · ' + esc(p.phone) : ''}${p.company ? ' · ' + esc(p.company) : ''}</div></td>
        <td>${p.user_id === state.user.id ? ROLE_LABEL[p.role] : `<select data-role="${p.user_id}">${roles.map(([v, l]) => `<option value="${v}" ${v === p.role ? 'selected' : ''}>${l}</option>`).join('')}</select>`}</td>
        <td>${p.user_id === state.user.id ? '<span class="muted small">you</span>' : `<button class="small danger" data-remove="${p.user_id}">Remove</button>`}</td></tr>`).join('')}
      </tbody></table></div></div>
    <div class="card"><h2 style="margin-top:0">Invites</h2>
      ${invites.map((i) => `<div class="row between" style="padding:.35rem 0;border-bottom:1px solid var(--line)">
        <span>${esc(i.email)} <span class="muted small">· ${ROLE_LABEL[i.role]}${i.acts ? ' · ' + esc(i.acts.name) : ''}</span></span>
        <span>${i.accepted_at ? '<span class="ok small">joined</span>' : `<button class="small" data-copy="${i.id}">Copy message</button> <button class="small danger" data-del="${i.id}">Cancel</button>`}</span></div>`).join('') || '<span class="muted">No invites yet.</span>'}
    </div>`;

  const message = (i) => `Hi, ${state.venue.name} is using SJAM Gig Perfect to plan gigs${i.acts ? ` — please add ${i.acts.name}'s tech pack and rider there` : ''}.\n\nSign in here with this email address (${i.email}): ${siteUrl}\n\nNo password needed: you'll get a sign-in link by email.`;
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); toast('Invite message copied — paste it into an email or text'); }
    catch { prompt('Copy this message:', text); }
  };

  el.querySelector('#inv').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    if ((d.role === 'artist' || d.role === 'artist_manager') && !d.act_id) return toast('Choose which act they belong to', true);
    d.email = d.email.toLowerCase();
    d.venue_id = state.venue.venue_id;
    const inv = await q(sb.from('invites').insert(d).select('*, acts(name)').single());
    await copy(message(inv));
    render(el, []);
  });
  el.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => copy(message(invites.find((i) => i.id === b.dataset.copy)))));
  el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    await q(sb.from('invites').delete().eq('id', b.dataset.del)); render(el, []);
  }));
  el.querySelectorAll('[data-role]').forEach((s) => s.addEventListener('change', async () => {
    await q(sb.from('memberships').update({ role: s.value }).eq('venue_id', state.venue.venue_id).eq('user_id', s.dataset.role));
    toast('Role updated');
  }));
  el.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Remove this person from the venue? They will lose access straight away.')) return;
    await q(sb.from('memberships').delete().eq('venue_id', state.venue.venue_id).eq('user_id', b.dataset.remove));
    render(el, []);
  }));
}
