import { esc, fmtTime } from './ui.js';

const isDI = (i) => /\bdi\b|d\.i\.|direct box|di box/i.test(i.mic || '');
const usesStand = (i) => i.stand && !/^(none|no|-|clip|clip-on)$/i.test(i.stand.trim());
const available = (e) => Math.max(0, (e.quantity || 0) - (e.in_repair || 0));

/**
 * Check what the night needs against the venue's stock.
 * Changeovers between acts mean kit is reused, so the night needs the most any single act needs.
 */
export function stockCheck(slots, techPacks, equipment) {
  const flags = [];
  if (!equipment) return flags;
  const catTotal = (cat) => equipment.filter((e) => e.category === cat).reduce((n, e) => n + available(e), 0);
  const need = { di: 0, stand: 0, wedge: 0, iem: 0 };
  const whoNeeds = {};
  const models = {}; // model -> {n, act}
  for (const s of slots) {
    const tp = techPacks[s.act_id];
    if (!tp) continue;
    const inputs = (tp.inputs || []).filter((i) => !i.own);
    const counts = {
      di: inputs.filter(isDI).length,
      stand: inputs.filter(usesStand).length,
      wedge: (tp.monitors || []).filter((m) => (m.type || 'wedge') === 'wedge').reduce((n, m) => n + (Number(m.qty) || 1), 0),
      iem: (tp.monitors || []).filter((m) => m.type === 'iem').reduce((n, m) => n + (Number(m.qty) || 1), 0),
    };
    for (const k in counts) if (counts[k] > need[k]) { need[k] = counts[k]; whoNeeds[k] = s.act_name; }
    const per = {};
    for (const i of inputs) {
      if (isDI(i) || !i.mic) continue;
      const key = i.mic.trim().toLowerCase();
      per[key] = per[key] || { n: 0, label: i.mic.trim() };
      per[key].n += 1;
    }
    for (const [k, v] of Object.entries(per)) if (!models[k] || v.n > models[k].n) models[k] = { n: v.n, act: s.act_name, key: k, label: v.label };
  }
  const label = { di: 'DIs', stand: 'mic stands', wedge: 'wedges', iem: 'IEM packs' };
  for (const k of Object.keys(need)) {
    if (!need[k]) continue;
    const have = catTotal(k);
    if (have < need[k]) flags.push({ level: 'red', text: `${whoNeeds[k]} needs ${need[k]} ${label[k]}, venue has ${have} working` });
  }
  const mics = equipment.filter((e) => e.category === 'mic');
  for (const m of Object.values(models)) {
    if (/^(any|tbc|venue|house)/i.test(m.key)) continue;
    const match = mics.filter((e) => e.name.toLowerCase().includes(m.key) || m.key.includes(e.name.toLowerCase()));
    if (!match.length) flags.push({ level: 'amber', text: `"${m.label}" isn't in the stock list (${m.act}) — check or substitute` });
    else {
      const have = match.reduce((n, e) => n + available(e), 0);
      if (have < m.n) flags.push({ level: 'red', text: `${m.act} needs ${m.n} × ${m.label}, venue has ${have} working` });
    }
  }
  return flags;
}

export function renderActSheet(slot, tp, notes = []) {
  const inputs = (tp?.inputs || []).slice().sort((a, b) => (Number(a.ch) || 999) - (Number(b.ch) || 999));
  const times = [
    slot.soundcheck_time && `Soundcheck ${fmtTime(slot.soundcheck_time)}`,
    slot.set_start && `On ${fmtTime(slot.set_start)}${slot.set_end ? '–' + fmtTime(slot.set_end) : ''}`,
  ].filter(Boolean).join(' · ');
  const mons = tp?.monitors || [];
  return `<div class="act">
    <h3>${esc(slot.act_name)}${slot.is_headliner ? ' <span class="pill">Headliner</span>' : ''}</h3>
    <div class="muted small">${esc(times) || 'Times not set'}${tp ? ` · tech pack v${tp.version}` : ''}${slot.tech_confirmed_at ? ' · <span class="ok">confirmed</span>' : ' · <span class="warn">not confirmed</span>'}</div>
    ${inputs.length ? `<div class="table-wrap"><table>
      <thead><tr><th class="num">Ch</th><th>Source</th><th>Mic / DI</th><th>Stand</th><th>48V</th><th>Notes</th></tr></thead>
      <tbody>${inputs.map((i) => `<tr>
        <td class="num">${esc(i.ch)}</td><td>${esc(i.source)}</td>
        <td>${esc(i.mic)}${i.own ? ' <span class="flag amber">own</span>' : ''}</td>
        <td>${esc(i.stand)}</td><td>${i.phantom ? '✓' : ''}</td><td>${esc(i.notes)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="flag">No input list yet.</p>'}
    <div class="reqbox">
      <div><strong>${inputs.length}</strong> inputs${inputs.filter((i) => i.phantom).length ? ` · ${inputs.filter((i) => i.phantom).length} need phantom` : ''}${tp?.own_engineer ? ' · <strong>bringing own engineer</strong>' : ''}</div>
      ${mons.length ? `<div><strong>Monitors:</strong> ${mons.map((m) => `${esc(m.name || 'Mix')} (${esc(m.qty || 1)} × ${esc(m.type || 'wedge')})${m.contents ? ': ' + esc(m.contents) : ''}`).join('; ')}</div>` : ''}
      ${tp?.backline ? `<div><strong>Backline:</strong> ${esc(tp.backline)}</div>` : ''}
      ${tp?.power ? `<div><strong>Power:</strong> ${esc(tp.power)}</div>` : ''}
      ${tp?.stage_plot ? `<div><strong>Stage plot:</strong> ${esc(tp.stage_plot)}</div>` : ''}
      ${tp?.special ? `<div class="flag amber"><strong>Special:</strong> ${esc(tp.special)}</div>` : ''}
      ${slot.changeover_notes ? `<div><strong>Changeover:</strong> ${esc(slot.changeover_notes)}</div>` : ''}
    </div>
    ${notes.length ? `<div class="reqbox"><strong>Notes from past shows</strong>${notes.map((n) => `<div class="small">${esc(n.body)}${n.scene_name ? ` — scene: ${esc(n.scene_name)}` : ''} <span class="muted">(${new Date(n.created_at).toLocaleDateString('en-GB')})</span></div>`).join('')}</div>` : ''}
  </div>`;
}
