import { SUPABASE_URL } from './config.js';
import { sb } from './app.js';
import { q, toast } from './ui.js';

export const posterUrl = (path) => (path ? `${SUPABASE_URL}/storage/v1/object/public/posters/${path}` : '');

/** Shrink an image on the device before upload: longest side 1400px, JPEG. */
async function shrink(file, max = 1400, quality = 0.85) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
}

export async function uploadPoster(gig, file) {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file (JPG, PNG or WebP)');
  const blob = await shrink(file);
  const path = `${gig.id}/${Date.now()}.jpg`;
  await q(sb.storage.from('posters').upload(path, blob, { contentType: 'image/jpeg', upsert: false }));
  await q(sb.rpc('set_gig_poster', { p_gig: gig.id, p_path: path }));
  if (gig.poster_path) await sb.storage.from('posters').remove([gig.poster_path]); // tidy the old one
  return path;
}

export async function removePoster(gig) {
  await q(sb.rpc('set_gig_poster', { p_gig: gig.id, p_path: null }));
  if (gig.poster_path) await sb.storage.from('posters').remove([gig.poster_path]);
}

/** Poster block for the gig page, with upload controls when allowed. */
export function posterBlock(gig, canEdit, onChange) {
  const wrap = document.createElement('div');
  wrap.className = 'card poster-card';
  wrap.innerHTML = `${gig.poster_path
      ? `<a href="${posterUrl(gig.poster_path)}" target="_blank" rel="noopener"><img class="poster" src="${posterUrl(gig.poster_path)}" alt="Gig poster"></a>`
      : `<div class="poster-empty">No poster yet</div>`}
    ${canEdit ? `<div class="row no-print" style="margin-top:.6rem">
      <label class="btn primary" style="cursor:pointer">${gig.poster_path ? 'Replace poster' : 'Add poster'}
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden></label>
      ${gig.poster_path ? '<button type="button" class="danger small" data-rm>Remove</button>' : ''}
      <span class="small muted" data-status></span></div>` : ''}`;
  const input = wrap.querySelector('input[type=file]');
  input?.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    const status = wrap.querySelector('[data-status]');
    status.textContent = 'Uploading…';
    try {
      gig.poster_path = await uploadPoster(gig, file);
      gig.poster_received = true;
      toast('Poster added');
      onChange();
    } catch (e) {
      status.textContent = '';
      toast(e.message || 'Upload failed', true);
    }
  });
  wrap.querySelector('[data-rm]')?.addEventListener('click', async () => {
    if (!confirm('Remove this poster?')) return;
    await removePoster(gig);
    gig.poster_path = null;
    onChange();
  });
  return wrap;
}
