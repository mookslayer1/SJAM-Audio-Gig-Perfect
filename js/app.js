import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { esc, q, toast, ROLE_LABEL } from './ui.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true },
});

export const state = { session: null, user: null, profile: null, venues: [], venue: null, role: null };

const NAV = {
  admin: [['home', '⌂', 'Home'], ['calendar', '▦', 'Calendar'], ['acts', '♫', 'Acts'], ['venue', '⌖', 'Venue'], ['crew', '🎛', 'Crew'], ['stock', '🎤', 'Stock'], ['people', '☺', 'People']],
  engineer: [['home', '⌂', 'Home'], ['crew', '🎛', 'Crew'], ['calendar', '▦', 'Calendar'], ['acts', '♫', 'Acts'], ['venue', '⌖', 'Venue'], ['stock', '🎤', 'Stock']],
  promoter: [['home', '⌂', 'Home'], ['calendar', '▦', 'Calendar'], ['acts', '♫', 'Acts'], ['venue', '⌖', 'Venue']],
  bar: [['home', '⌂', 'Home'], ['calendar', '▦', 'Calendar'], ['venue', '⌖', 'Venue']],
  door: [['home', '⌂', 'Home'], ['calendar', '▦', 'Calendar']],
  artist: [['home', '⌂', 'Home'], ['acts', '♫', 'My act'], ['venue', '⌖', 'Venue']],
  artist_manager: [['home', '⌂', 'Home'], ['acts', '♫', 'My acts'], ['venue', '⌖', 'Venue']],
};

const ROUTES = {
  home: () => import('./views/home.js'),
  calendar: () => import('./views/calendar.js'),
  gig: () => import('./views/gig.js'),
  acts: () => import('./views/acts.js'),
  act: () => import('./views/act.js'),
  venue: () => import('./views/venue.js'),
  stock: () => import('./views/stock.js'),
  crew: () => import('./views/crew.js'),
  people: () => import('./views/people.js'),
  profile: () => import('./views/profile.js'),
};

export const go = (path) => { location.hash = '#/' + path; };
export const can = (...roles) => roles.includes(state.role);

function parseHash() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return { name: parts[0] || 'home', params: parts.slice(1) };
}

async function loadVenues() {
  state.venues = await q(sb.rpc('my_venues'));
  const saved = localStorage.getItem('gp.venue');
  const v = state.venues.find((x) => x.venue_id === saved) || state.venues[0] || null;
  state.venue = v;
  state.role = v?.role || null;
}

function renderChrome() {
  const top = document.getElementById('topbar');
  const tabs = document.getElementById('tabbar');
  if (!state.session) { top.innerHTML = ''; tabs.innerHTML = ''; return; }
  const venuePicker = state.venues.length > 1
    ? `<select id="venuePick" aria-label="Venue">${state.venues.map((v) => `<option value="${v.venue_id}" ${v.venue_id === state.venue?.venue_id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>`
    : `<span class="muted small">${esc(state.venue?.name || '')}</span>`;
  top.innerHTML = `<span class="brand">SJAM <span>Gig Perfect</span></span>${venuePicker}
    <span class="spacer"></span>
    <a href="#/profile" class="small" title="Your profile">${esc(state.profile?.full_name || 'Profile')}${state.role ? ` · ${ROLE_LABEL[state.role]}` : ''}</a>`;
  document.getElementById('venuePick')?.addEventListener('change', (e) => {
    localStorage.setItem('gp.venue', e.target.value);
    state.venue = state.venues.find((x) => x.venue_id === e.target.value);
    state.role = state.venue.role;
    route();
  });
  const current = parseHash().name;
  tabs.innerHTML = (NAV[state.role] || [])
    .map(([p, ic, l]) => `<a href="#/${p}" class="${current === p || (current === 'gig' && p === 'calendar') || (current === 'act' && p === 'acts') ? 'on' : ''}"><span class="ic" aria-hidden="true">${ic}</span>${l}</a>`)
    .join('');
}

export async function route() {
  const el = document.getElementById('view');
  renderChrome();
  if (!state.session) {
    const m = await import('./views/login.js');
    return m.render(el);
  }
  if (!state.venues.length) {
    const m = await import('./views/onboarding.js');
    return m.render(el);
  }
  const { name, params } = parseHash();
  const loader = ROUTES[name] || ROUTES.home;
  el.innerHTML = '<p class="muted">Loading…</p>';
  try {
    const m = await loader();
    await m.render(el, params);
    window.scrollTo(0, 0);
  } catch (err) {
    console.error(err);
    el.innerHTML = `<div class="card"><p class="bad">Couldn't load this page.</p><p class="muted small">${esc(err.message || err)}</p></div>`;
  }
}

export async function refreshSession() {
  const { data } = await sb.auth.getSession();
  state.session = data.session;
  state.user = data.session?.user || null;
  if (state.user) {
    try {
      const accepted = await q(sb.rpc('accept_invites'));
      if (accepted) toast(`Joined ${accepted} venue invite${accepted > 1 ? 's' : ''}`);
      state.profile = await q(sb.from('profiles').select('*').eq('user_id', state.user.id).maybeSingle());
      await loadVenues();
    } catch (e) { console.error(e); }
  } else {
    state.profile = null; state.venues = []; state.venue = null; state.role = null;
  }
}

window.addEventListener('hashchange', route);
sb.auth.onAuthStateChange((event, session) => {
  const changed = (session?.user?.id || null) !== (state.user?.id || null);
  if ((event === 'SIGNED_IN' || event === 'SIGNED_OUT') && changed) {
    // defer: Supabase calls inside this callback can deadlock the auth client
    setTimeout(async () => { await refreshSession(); route(); }, 0);
  }
});

(async () => {
  await refreshSession();
  // tidy the login code out of the address bar
  if (location.search.includes('code=')) history.replaceState(null, '', location.pathname + location.hash);
  route();
})();
