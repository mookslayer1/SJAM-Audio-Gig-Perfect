import { sb, state, go, can } from '../app.js';
import { esc, q, toast, fmtDate, fmtTime, statusPill, todayISO, daysUntil } from '../ui.js';
import { peopleMap, personName, CREW_ROLES } from '../crew.js';

const headline = (g) => (g.gig_slots || []).find((s) => s.is_headliner)?.act_name || g.gig_slots?.[0]?.act_name || g.title || 'TBC';

export async function render(el) {
  if (!can('admin', 'engineer')) return go('home');
  const [gigs, people] = await Promise.all([
    q(sb.from('gigs').select('id, gig_date, title, status, load_in, soundcheck, doors, curfew, gig_slots(act_id, act_name, is_headliner, position, tech_confirmed_at), gig_crew(user_id, role, note)')
      .eq('venue_id', state.venue.venue_id).gte('gig_date', todayISO()).neq('status', 'cancelled').order('gig_date')),
    peopleMap(),
  ]);
  const actIds = [...new Set(gigs.flatMap((g) => g.gig_slots.map((s) => s.act_id)))];
  const tps = actIds.length ? await q(sb.from('tech_packs').select('act_id, inputs').in('act_id', actIds)) : [];
  const inputs = Object.fromEntries(tps.map((t) => [t.act_id, (t.inputs || []).length]));
  const live = gigs.filter((g) => ['confirmed', 'on_sale', 'settled'].includes(g.status));
  const mine = live.filter((g) => g.gig_crew.some((c) => c.user_id === state.user.id));
  const uncovered = live.filter((g) => !g.gig_crew.length);
  const engineers = Object.values(people).filter((p) => ['engineer', 'admin'].includes(p.role));

  const techStatus = (g) => {
    const n = g.gig_slots.length;
    if (!n) return '<span class="muted small">no acts</span>';
    const packs = g.gig_slots.filter((s) => inputs[s.act_id]).length;
    const conf = g.gig_slots.filter((s) => s.tech_confirmed_at).length;
    return `<span class="small ${packs < n ? 'bad' : conf < n ? 'warn' : 'ok'}">${packs}/${n} input lists · ${conf}/${n} confirmed</span>`;
  };
  const crewChips = (g) => g.gig_crew.length
    ? g.gig_crew.map((c) => `<span class="pill" style="margin:0 .25rem .25rem 0">${esc(c.role)}: ${esc(personName(people, c.user_id))}</span>`).join('')
    : '<span class="flag small">Needs an engineer</span>';

  el.innerHTML = `<div class="row between"><h1>Crew</h1>${can('admin') ? '<a class="btn" href="#/people">+ Invite an engineer</a>' : ''}</div>
    ${can('engineer') || mine.length ? `<h2>Your gigs</h2>
      ${mine.length ? `<div class="grid">${mine.map((g) => {
        const c = g.gig_crew.find((x) => x.user_id === state.user.id);
        const d = daysUntil(g.gig_date);
        return `<div class="card tight" data-gig="${g.id}" style="cursor:pointer">
          <div class="row between"><span class="muted small">${d === 0 ? 'Tonight' : d === 1 ? 'Tomorrow' : fmtDate(g.gig_date)}</span><span class="pill">${esc(c.role)}</span></div>
          <h3 style="margin:.3rem 0">${esc(headline(g))}</h3>
          <div class="small">${[['Load-in', g.load_in], ['Soundcheck', g.soundcheck], ['Doors', g.doors]].filter(([, t]) => t).map(([l, t]) => `${l} ${fmtTime(t)}`).join(' · ') || '<span class="muted">Times not set</span>'}</div>
          <div style="margin-top:.4rem">${techStatus(g)}</div></div>`;
      }).join('')}</div>` : '<p class="muted">You\'re not on any upcoming gigs yet.</p>'}` : ''}
    <h2>Needs an engineer ${uncovered.length ? `<span class="pill" style="color:var(--bad)">${uncovered.length}</span>` : ''}</h2>
    <div class="card tight">${uncovered.length ? uncovered.map((g) => `<div class="row between" style="padding:.45rem 0;border-bottom:1px solid var(--line)">
        <span style="cursor:pointer" data-gig="${g.id}">${fmtDate(g.gig_date)} · <strong>${esc(headline(g))}</strong></span>
        <span class="row">${can('engineer') ? `<select data-role="${g.id}" style="width:auto">${CREW_ROLES.map((r) => `<option>${r}</option>`).join('')}</select><button class="small primary" data-take="${g.id}">I'll do it</button>`
          : `<button class="small" data-gig="${g.id}">Assign</button>`}</span></div>`).join('')
      : '<span class="ok">Every confirmed gig has an engineer.</span>'}</div>
    <h2>All upcoming</h2>
    <div class="card tight"><div class="table-wrap"><table>
      <thead><tr><th>Date</th><th>Gig</th><th>Crew</th><th>Tech</th></tr></thead>
      <tbody>${gigs.map((g) => `<tr data-gig="${g.id}" style="cursor:pointer">
        <td style="white-space:nowrap">${fmtDate(g.gig_date)}${['enquiry', 'pencil'].includes(g.status) ? `<div>${statusPill(g.status)}</div>` : ''}</td>
        <td>${esc(headline(g))}</td><td>${crewChips(g)}</td><td>${techStatus(g)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No upcoming gigs.</td></tr>'}</tbody>
    </table></div></div>
    <h2>Engineers</h2>
    <div class="card tight">${engineers.map((p) => {
      const n = live.filter((g) => g.gig_crew.some((c) => c.user_id === p.user_id)).length;
      return `<div class="row between" style="padding:.35rem 0;border-bottom:1px solid var(--line)">
        <span>${esc(p.full_name || p.email)}${p.user_id === state.user.id ? ' (you)' : ''} <span class="muted small">· ${p.role === 'admin' ? 'Venue management' : 'Engineer'}</span></span>
        <span class="small muted">${n} upcoming gig${n === 1 ? '' : 's'}</span></div>`;
    }).join('') || '<span class="muted">No engineers yet.</span>'}</div>`;

  el.querySelectorAll('[data-gig]').forEach((r) => r.addEventListener('click', (e) => {
    if (e.target.closest('button[data-take], select')) return;
    go(`gig/${r.dataset.gig}/${can('admin') ? 'overview' : 'tech'}`);
  }));
  el.querySelectorAll('[data-take]').forEach((b) => b.addEventListener('click', async () => {
    const role = el.querySelector(`[data-role="${b.dataset.take}"]`).value;
    await q(sb.from('gig_crew').insert({ gig_id: b.dataset.take, user_id: state.user.id, role }));
    toast("You're on that gig");
    render(el);
  }));
}
