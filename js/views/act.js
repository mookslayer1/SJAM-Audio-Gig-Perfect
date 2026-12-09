import { sb, state, go, can } from '../app.js';
import { esc, q, toast, formData, field, area, check, select, lock, fmtDate, statusPill } from '../ui.js';

const STANDS = [['', '—'], ['Tall boom', 'Tall boom'], ['Short boom', 'Short boom'], ['Straight', 'Straight'], ['Clip-on', 'Clip-on'], ['None', 'None']];
const QUICK = [
  ['Kick', 'Kick mic', 'Short boom', false], ['Snare', 'SM57', 'Short boom', false], ['Hi-hat', 'Condenser', 'Short boom', true],
  ['Tom', 'Tom mic', 'Clip-on', false], ['Overhead', 'Condenser', 'Tall boom', true], ['Bass DI', 'DI', 'None', false],
  ['Guitar amp', 'SM57', 'Short boom', false], ['Acoustic DI', 'DI', 'None', true], ['Keys L', 'DI', 'None', false],
  ['Keys R', 'DI', 'None', false], ['Lead vox', 'SM58', 'Tall boom', false], ['Backing vox', 'SM58', 'Tall boom', false],
];

export async function render(el, params) {
  const actId = params[0];
  const act = await q(sb.from('acts').select('*').eq('id', actId).maybeSingle());
  if (!act) { el.innerHTML = '<div class="card">This act doesn\'t exist or isn\'t shared with you.</div>'; return; }
  const membership = await q(sb.from('act_members').select('role').eq('act_id', actId).eq('user_id', state.user.id).maybeSingle());
  const isMember = !!membership;
  const canEditDetails = isMember || can('admin', 'promoter');
  const canEditTech = isMember || can('admin', 'engineer');
  const canSeeRider = isMember || can('admin', 'promoter', 'bar');
  const canEditRider = isMember || can('admin');
  const canSeeSensitive = isMember || can('admin', 'bar');

  let tp = await q(sb.from('tech_packs').select('*').eq('act_id', actId).maybeSingle());
  if (!tp && canEditTech) tp = await q(sb.from('tech_packs').insert({ act_id: actId }).select().single());
  let rider = canSeeRider ? await q(sb.from('riders').select('*').eq('act_id', actId).maybeSingle()) : null;
  const sens = canSeeSensitive ? await q(sb.from('rider_sensitive').select('*').eq('act_id', actId).maybeSingle()) : null;
  const slots = await q(sb.from('gig_slots').select('id, set_start, gigs!inner(id, gig_date, status, venue_id)').eq('act_id', actId).eq('gigs.venue_id', state.venue.venue_id));
  slots.sort((a, b) => b.gigs.gig_date.localeCompare(a.gigs.gig_date));

  let tab = params[1] || (isMember ? 'tech' : 'details');
  const tabs = [['details', 'Details'], ['tech', 'Tech pack'], canSeeRider && ['rider', 'Rider'], ['gigs', `Gigs here (${slots.length})`]].filter(Boolean);

  const shell = () => {
    el.innerHTML = `<div><a href="#/acts" class="small">← Acts</a></div>
      <div class="row between"><h1>${esc(act.name)}</h1>
        ${can('admin') ? `<a class="btn small" href="#/people/invite/${act.id}">Invite this act to log in</a>` : ''}</div>
      <div class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="pane"></div>`;
    el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      tab = b.dataset.tab; history.replaceState(null, '', `#/act/${actId}/${tab}`); shell();
    }));
    ({ details, tech, rider: riderTab, gigs }[tab] || details)(el.querySelector('#pane'));
  };

  function details(pane) {
    pane.innerHTML = `<form class="card stack" id="f">
      <div class="grid">${field('Act name', 'name', act.name, 'text', 'required')}${field('Genre', 'genre', act.genre)}${field('Hometown', 'hometown', act.hometown)}</div>
      <div class="grid">${field('Website', 'website', act.website, 'url')}${field('Socials', 'socials', act.socials)}</div>
      <h3>Main contact</h3>
      <div class="grid">${field('Name', 'contact_name', act.contact_name)}${field('Email', 'contact_email', act.contact_email, 'email')}${field('Phone', 'contact_phone', act.contact_phone, 'tel')}</div>
      <button class="primary" data-edit-only>Save</button></form>`;
    const f = pane.querySelector('#f');
    if (!canEditDetails) return lock(f);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      Object.assign(act, await q(sb.from('acts').update(formData(f)).eq('id', actId).select().single()));
      toast('Saved'); shell();
    });
  }

  function tech(pane) {
    if (!tp) { pane.innerHTML = '<div class="card muted">No tech pack yet.</div>'; return; }
    const inputs = (tp.inputs || []).map((i) => ({ ...i }));
    const mons = (tp.monitors || []).map((m) => ({ ...m }));
    const draw = () => {
      pane.innerHTML = `<div class="card">
        <div class="row between"><h2 style="margin:0">Input list</h2><span class="muted small">Version ${tp.version} · updated ${new Date(tp.updated_at).toLocaleDateString('en-GB')}</span></div>
        <div class="table-wrap"><table id="inputs"><thead><tr><th class="num">Ch</th><th>Source</th><th>Mic / DI</th><th>Stand</th><th>48V</th><th>Own</th><th>Notes</th><th></th></tr></thead>
        <tbody>${inputs.map((i, n) => `<tr data-i="${n}">
          <td class="num"><input data-k="ch" value="${esc(i.ch ?? n + 1)}" inputmode="numeric" style="min-width:44px"></td>
          <td><input data-k="source" value="${esc(i.source)}" placeholder="Lead vox"></td>
          <td><input data-k="mic" value="${esc(i.mic)}" placeholder="SM58 / DI / any"></td>
          <td><select data-k="stand">${STANDS.map(([v, l]) => `<option value="${v}" ${v === (i.stand || '') ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
          <td><input type="checkbox" data-k="phantom" ${i.phantom ? 'checked' : ''} aria-label="Phantom power"></td>
          <td><input type="checkbox" data-k="own" ${i.own ? 'checked' : ''} aria-label="Bringing own"></td>
          <td><input data-k="notes" value="${esc(i.notes)}"></td>
          <td class="row" style="flex-wrap:nowrap" data-edit-only><button class="small" data-up="${n}" aria-label="Move up">↑</button><button class="small danger" data-del="${n}" aria-label="Remove">✕</button></td></tr>`).join('')
          || '<tr><td colspan="8" class="muted">No inputs yet. Add rows below.</td></tr>'}</tbody></table></div>
        <div class="row" style="margin-top:.5rem" data-edit-only><button id="addRow" class="small">+ Add row</button>
          <span class="muted small">Quick add:</span>${QUICK.map((qk, n) => `<button class="small" data-quick="${n}">${qk[0]}</button>`).join('')}</div>
        <p class="small muted">“Own” = you bring that mic/DI, so the venue doesn't need to supply it.</p>
      </div>
      <div class="card"><h2 style="margin-top:0">Monitors</h2>
        <div class="table-wrap"><table><thead><tr><th>Mix</th><th>Type</th><th class="num">Qty</th><th>What's in it</th><th></th></tr></thead>
        <tbody>${mons.map((m, n) => `<tr data-m="${n}">
          <td><input data-k="name" value="${esc(m.name)}" placeholder="Vox wedge"></td>
          <td><select data-k="type">${['wedge', 'iem', 'sidefill'].map((t) => `<option ${t === (m.type || 'wedge') ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
          <td class="num"><input data-k="qty" type="number" min="1" value="${esc(m.qty || 1)}" style="min-width:52px"></td>
          <td><input data-k="contents" value="${esc(m.contents)}" placeholder="Vox, acoustic, bit of fiddle"></td>
          <td data-edit-only><button class="small danger" data-mdel="${n}" aria-label="Remove">✕</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">No monitor mixes listed.</td></tr>'}</tbody></table></div>
        <button class="small" id="addMon" style="margin-top:.5rem" data-edit-only>+ Add mix</button>
      </div>
      <form class="card stack" id="rest">
        ${area('Backline needed from the venue', 'backline', tp.backline)}
        ${area('Power needs', 'power', tp.power)}
        ${area('Stage plot (describe positions, left to right from the audience)', 'stage_plot', tp.stage_plot)}
        ${area('Anything unusual', 'special', tp.special)}
        ${check('Bringing our own engineer', 'own_engineer', tp.own_engineer)}
      </form>
      <div class="row" data-edit-only><button class="primary" id="save">Save tech pack</button></div>`;
      if (!canEditTech) return lock(pane);
      const sync = () => {
        pane.querySelectorAll('tr[data-i]').forEach((r) => r.querySelectorAll('[data-k]').forEach((x) => {
          inputs[r.dataset.i][x.dataset.k] = x.type === 'checkbox' ? x.checked : x.value.trim();
        }));
        pane.querySelectorAll('tr[data-m]').forEach((r) => r.querySelectorAll('[data-k]').forEach((x) => {
          mons[r.dataset.m][x.dataset.k] = x.dataset.k === 'qty' ? Number(x.value) || 1 : x.value.trim();
        }));
      };
      const nextCh = () => Math.max(0, ...inputs.map((i) => Number(i.ch) || 0)) + 1;
      pane.querySelector('#addRow').onclick = () => { sync(); inputs.push({ ch: nextCh() }); draw(); };
      pane.querySelectorAll('[data-quick]').forEach((b) => (b.onclick = () => {
        sync(); const [source, mic, stand, phantom] = QUICK[b.dataset.quick];
        inputs.push({ ch: nextCh(), source, mic, stand, phantom }); draw();
      }));
      pane.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { sync(); inputs.splice(b.dataset.del, 1); draw(); }));
      pane.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => {
        sync(); const n = Number(b.dataset.up); if (!n) return;
        [inputs[n - 1], inputs[n]] = [inputs[n], inputs[n - 1]];
        [inputs[n - 1].ch, inputs[n].ch] = [inputs[n].ch, inputs[n - 1].ch]; draw();
      }));
      pane.querySelector('#addMon').onclick = () => { sync(); mons.push({ type: 'wedge', qty: 1 }); draw(); };
      pane.querySelectorAll('[data-mdel]').forEach((b) => (b.onclick = () => { sync(); mons.splice(b.dataset.mdel, 1); draw(); }));
      pane.querySelector('#save').onclick = async () => {
        sync();
        const clean = inputs.filter((i) => i.source || i.mic).map((i) => ({ ...i, ch: Number(i.ch) || i.ch }));
        tp = await q(sb.from('tech_packs').update({ inputs: clean, monitors: mons.filter((m) => m.name || m.contents), ...formData(pane.querySelector('#rest')) })
          .eq('act_id', actId).select().single());
        toast(`Tech pack saved (version ${tp.version})`);
        draw();
      };
    };
    draw();
  }

  function riderTab(pane) {
    const r = rider || {};
    pane.innerHTML = `<form class="card stack" id="rf">
        ${area('Hospitality (green room, towels, water…)', 'hospitality', r.hospitality)}
        ${area('Food (including dietary choices like vegan or vegetarian)', 'food', r.food)}
        ${area('Drinks', 'drinks', r.drinks)}
        ${area('Accommodation', 'accommodation', r.accommodation)}
        ${area('Anything else', 'other', r.other)}
        <button class="primary" data-edit-only>Save rider</button></form>
      ${canSeeSensitive ? `<form class="card stack" id="sf"><h2 style="margin-top:0">Allergies and access needs <span class="small muted">(optional)</span></h2>
        <p class="small muted">This is health information. Only venue management and the staff preparing food, drink or access can see it. It's deleted 7 days after your gig unless you choose to keep it on your profile.</p>
        ${area('Details', 'details', sens?.details, isMember ? '' : 'disabled')}
        ${isMember ? `${check('I consent to the venue storing this so they can look after us', 'consent', !!sens)}
          ${check('Keep it on our profile for future gigs', 'keep_on_profile', sens?.keep_on_profile)}
          <div class="row"><button class="primary">Save</button>${sens ? '<button type="button" class="danger" id="sdel">Delete it</button>' : ''}</div>` : (sens ? '' : '<p class="muted">None given.</p>')}
      </form>` : ''}`;
    const rf = pane.querySelector('#rf');
    if (!canEditRider) lock(rf);
    else rf.addEventListener('submit', async (e) => {
      e.preventDefault();
      rider = await q(sb.from('riders').upsert({ act_id: actId, ...formData(rf) }).select().single());
      toast('Rider saved');
    });
    const sf = pane.querySelector('#sf');
    if (sf && isMember) {
      sf.addEventListener('submit', async (e) => {
        e.preventDefault();
        const d = formData(sf);
        if (!d.details) return toast('Add the details, or use Delete', true);
        if (!d.consent) return toast('Tick the consent box to save this', true);
        await q(sb.from('rider_sensitive').upsert({ act_id: actId, details: d.details, keep_on_profile: d.keep_on_profile, consent_by: state.user.id, consent_at: new Date().toISOString() }));
        toast('Saved'); render(el, [actId, 'rider']);
      });
      sf.querySelector('#sdel')?.addEventListener('click', async () => {
        await q(sb.from('rider_sensitive').delete().eq('act_id', actId));
        toast('Deleted'); render(el, [actId, 'rider']);
      });
    }
  }

  function gigs(pane) {
    pane.innerHTML = `<div class="card tight">${slots.map((s) => `<div class="row between" style="padding:.4rem 0;cursor:pointer" data-gig="${s.gigs.id}">
      <span>${fmtDate(s.gigs.gig_date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>${statusPill(s.gigs.status)}</div>`).join('')
      || '<span class="muted">No gigs at this venue yet.</span>'}</div>`;
    pane.querySelectorAll('[data-gig]').forEach((r) => r.addEventListener('click', () => go('gig/' + r.dataset.gig)));
  }

  shell();
}
