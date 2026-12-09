import { sb, state } from '../app.js';
import { field, formData, q, toast, ROLE_LABEL, esc } from '../ui.js';

export function render(el) {
  const p = state.profile || {};
  el.innerHTML = `<h1>Your profile</h1>
  <form class="card stack" id="pf">
    ${field('Full name', 'full_name', p.full_name, 'text', 'required autocomplete="name"')}
    ${field('Phone (shown only to people who need to reach you)', 'phone', p.phone, 'tel', 'autocomplete="tel"')}
    <p class="muted small">Email: ${esc(state.user.email)}</p>
    <button class="primary">Save</button>
  </form>
  <div class="card"><h2 style="margin-top:0">Your venues</h2>
    ${state.venues.map((v) => `<div>${esc(v.name)} <span class="muted">· ${ROLE_LABEL[v.role]}</span></div>`).join('')}
  </div>
  <button id="out">Sign out</button>`;
  el.querySelector('#pf').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    state.profile = await q(sb.from('profiles').update(d).eq('user_id', state.user.id).select().single());
    toast('Saved');
  });
  el.querySelector('#out').onclick = async () => { await sb.auth.signOut(); location.hash = ''; };
}
