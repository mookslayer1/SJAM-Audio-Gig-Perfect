import { sb } from '../app.js';
import { toast } from '../ui.js';

export function render(el) {
  el.innerHTML = `<div class="login card">
    <div class="brand">SJAM <span>Gig Perfect</span></div>
    <p class="muted">Gig planning for venues, crews and artists.</p>
    <div class="tabs" role="tablist">
      <button type="button" data-mode="password" class="on" role="tab">Password</button>
      <button type="button" data-mode="link" role="tab">Email me a link</button>
    </div>
    <form id="pwForm" class="stack">
      <label>Email<input type="email" name="email" required autocomplete="username" placeholder="you@example.com"></label>
      <label>Password<input type="password" name="password" required autocomplete="current-password" minlength="6"></label>
      <button class="primary" type="submit">Sign in</button>
      <p class="small muted">No password yet, or forgotten it? Use “Email me a link”, then set a password on your profile page.</p>
    </form>
    <form id="emailForm" class="stack" hidden>
      <label>Your email<input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>
      <button class="primary" type="submit">Email me a sign-in link</button>
    </form>
    <form id="codeForm" class="stack" hidden>
      <p>Check your inbox. Tap the link in the email, or type the 6-digit code here if the email shows one.</p>
      <label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,8}" placeholder="123456"></label>
      <div class="row"><button class="primary" type="submit">Sign in</button><button type="button" id="back">Use a different email</button></div>
    </form>
    <p class="small muted" style="margin-top:1rem">By signing in you agree to how we handle your information in the privacy policy.</p>
  </div>`;
  let email = '';
  const pf = el.querySelector('#pwForm');
  const ef = el.querySelector('#emailForm');
  const cf = el.querySelector('#codeForm');
  const show = (mode) => {
    el.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    pf.hidden = mode !== 'password';
    ef.hidden = mode !== 'link';
    cf.hidden = true;
  };
  el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => show(b.dataset.mode)));

  pf.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = pf.querySelector('button[type=submit]'); btn.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: pf.email.value.trim(), password: pf.password.value });
    btn.disabled = false;
    if (error) toast(error.message === 'Invalid login credentials' ? 'Email or password not recognised' : error.message, true);
  });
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
  el.querySelector('#back').addEventListener('click', () => show('link'));
}
