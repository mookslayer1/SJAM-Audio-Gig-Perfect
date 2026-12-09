import { sb, state, refreshSession, route } from '../app.js';
import { esc, q, toast } from '../ui.js';

export async function render(el) {
  // Tour-only people (e.g. a tour manager) belong in Tour Perfect
  const { data: tours } = await sb.rpc('my_tours');
  if (tours && tours.length) { location.href = 'tour/'; return; }
  el.innerHTML = `<div class="card stack" style="max-width:560px;margin:4vh auto">
    <h1>Welcome${state.profile?.full_name ? ', ' + esc(state.profile.full_name) : ''}</h1>
    <p>You're signed in as <strong>${esc(state.user.email)}</strong>, but you're not part of a venue yet.</p>
    <p class="muted">If a venue has invited you, ask them to check they used this exact email address, then tap the button below.</p>
    <button id="recheck">Check for invites again</button>
    <hr style="border-color:var(--line);width:100%">
    <h2>Setting up a venue?</h2>
    <form id="newVenue" class="stack">
      <label>Venue name<input name="name" required placeholder="Little Buildings"></label>
      <button class="primary">Create venue</button>
    </form>
    <p class="small muted">Touring artist or tour manager? <a href="tour/">Open Tour Perfect</a>.</p>
    <button id="out" class="small">Sign out</button>
  </div>`;
  el.querySelector('#recheck').onclick = async () => { await refreshSession(); route(); };
  el.querySelector('#out').onclick = () => sb.auth.signOut();
  el.querySelector('#newVenue').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = await q(sb.rpc('create_venue', { p_name: e.target.name.value }));
    localStorage.setItem('gp.venue', id);
    toast('Venue created. You are its manager.');
    await refreshSession();
    location.hash = '#/venue';
    route();
  });
}
