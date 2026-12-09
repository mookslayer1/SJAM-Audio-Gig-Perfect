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
  <form class="card stack" id="pw"><h2 style="margin-top:0">Password</h2>
    <p class="small muted">Set or change a password so you can sign in without an email link. At least 8 characters.</p>
    <label>New password<input type="password" name="password" minlength="8" required autocomplete="new-password"></label>
    <label>Type it again<input type="password" name="again" minlength="8" required autocomplete="new-password"></label>
    <button class="primary">Save password</button>
  </form>
  <button id="out">Sign out</button>`;
  el.querySelector('#pw').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.password.value !== f.again.value) return toast('The two passwords don\'t match', true);
    const { error } = await sb.auth.updateUser({ password: f.password.value });
    if (error) return toast(error.message, true);
    f.reset();
    toast('Password saved. You can now sign in with it.');
  });
  el.querySelector('#pf').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    state.profile = await q(sb.from('profiles').update(d).eq('user_id', state.user.id).select().single());
    toast('Saved');
  });
  el.querySelector('#out').onclick = async () => { await sb.auth.signOut(); location.hash = ''; };
}
