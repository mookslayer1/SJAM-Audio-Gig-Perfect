import { daysUntil } from './ui.js';

/**
 * Work out a gig's to-dos for the person looking at it.
 * Returns [{ text, state }] where state is 'open' (red), 'info' (amber) or 'done' (ticked).
 */
export function computeTodos(gig, role, { myActIds = new Set(), techPacks = {} } = {}) {
  const out = [];
  const add = (cond, openText, doneText, state = 'open') => {
    if (cond) out.push({ text: openText, state });
    else if (doneText) out.push({ text: doneText, state: 'done' });
  };
  const slots = (gig.gig_slots || []).slice().sort((a, b) => a.position - b.position);
  const soon = daysUntil(gig.gig_date) <= 3;

  if (role === 'admin' || role === 'promoter') {
    add(gig.status === 'enquiry' || gig.status === 'pencil', 'Not confirmed yet', null, 'info');
    add(!slots.length, 'No acts added to the line-up', null);
    add(!gig.contract_signed, 'Contract not signed', 'Contract signed');
    add(gig.status !== 'on_sale' && gig.status !== 'settled' && !gig.ticket_link, 'Tickets not on sale', 'Tickets on sale');
    add(!gig.poster_received, 'Poster / artwork not received', 'Artwork received');
    for (const s of slots) {
      add(!s.tech_confirmed_at, `Tech pack not confirmed: ${s.act_name}`, `Tech pack confirmed: ${s.act_name}`);
      add(!s.rider_confirmed_at, `Rider not confirmed: ${s.act_name}`, null, 'info');
    }
    if (soon) add(!gig.day_sheet_sent, 'Day sheet not sent to staff', 'Day sheet sent');
  } else if (role === 'engineer') {
    for (const s of slots) {
      const tp = techPacks[s.act_id];
      const empty = !tp || !(tp.inputs || []).length;
      add(empty, `No input list yet: ${s.act_name}`, null);
      if (!empty) add(!s.tech_confirmed_at, `Input list not confirmed for this gig: ${s.act_name}`, `Input list confirmed: ${s.act_name}`, 'info');
    }
    add(!gig.soundcheck && !slots.some((s) => s.soundcheck_time), 'Soundcheck times not set', null, 'info');
  } else if (role === 'bar') {
    for (const s of slots) add(!s.rider_confirmed_at, `Rider not confirmed: ${s.act_name}`, `Rider confirmed: ${s.act_name}`, 'info');
  } else if (role === 'door') {
    add(!gig.doors, 'Doors time not set', null, 'info');
  } else if (role === 'artist' || role === 'artist_manager') {
    for (const s of slots.filter((s) => myActIds.has(s.act_id))) {
      const tp = techPacks[s.act_id];
      add(tp && !(tp.inputs || []).length, 'Fill in your tech pack', null);
      add(!s.tech_confirmed_at, 'Confirm your tech pack for this gig', 'Tech pack confirmed');
      add(!s.rider_confirmed_at, 'Confirm your rider for this gig', 'Rider confirmed');
    }
  }
  return out;
}

export const openCount = (todos) => todos.filter((t) => t.state === 'open').length;
