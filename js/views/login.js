import { sb } from '../app.js';
import { toast } from '../ui.js';

export function render(el) {
  el.innerHTML = `<div class="login card">
    <div class="brand">SJAM <span>Gig Perfect</span></div>
    <p class="muted">Gig planning for venues, crews and artists.</p>
    <form id="emailForm" class="stack">
      <label>Your email<input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>
      <button class="primary" type="submit">Email me a sign-in link</button>
    </form>
    <form id="codeForm" class="stack" hidden>
      <p>Check your inbox. Tap the link in the email, or type the 6-digit code here if the email shows one.</p>
      <label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,8}" placeholder="123456"></label>
      <div class="row"><button class="primary" type="submit">Sign in</button><button type="button" id="back">Use a different email</button></div>
    </form>
    <p class="small muted" style="margin-top:1rem">No password needed. By signing in you agree to how we handle your information in the privacy policy.</p>
  </div>`;
  let email = '';
  const ef = el.querySelector('#emailForm');
  const cf = el.querySelector('#codeForm');
  ef.addEventListener('submit', async (e) => {
    e.preventDefault();
    email = ef.email.value.trim();
    const btn = ef.querySelector('button'); btn.disabled = true;
    const { error } = await sb.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: location.origin + location.pathname },
    });
    btn.disabled = false;
    if (error) return toast(error.message, true);
    ef.hidden = true; cf.hidden = false;
  });
  cf.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await sb.auth.verifyOtp({ email, token: cf.code.value.trim(), type: 'email' });
    if (error) toast(error.message, true);
  });
  el.querySelector('#back').addEventListener('click', () => { cf.hidden = true; ef.hidden = false; });
}
