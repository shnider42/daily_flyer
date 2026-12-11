import {config} from './config.mjs';
import {authStorage} from './cloud.mjs';

export function canSendAccountEmail() {
  return config.emailCallbacksReady === true;
}

export function accountClient() {
  if (!config.url || !config.key || !window.supabase) return null;
  let id = sessionStorage.getItem('moneyboard.auth.tab');
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem('moneyboard.auth.tab', id);
  }
  const storageKey = 'moneyboard.auth.' + id;
  return window.supabase.createClient(config.url, config.key, {
    auth: {
      flowType: 'pkce', storageKey,
      storage: authStorage(sessionStorage, localStorage, storageKey),
      persistSession: true, autoRefreshToken: true, detectSessionInUrl: true
    }
  });
}

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button = (action, label, cls = 'btn') => `<button type="button" class="${cls}" data-action="${action}">${label}</button>`;
const emailInput = '<label class="field"><span>Email address</span><input name="email" type="email" autocomplete="username" inputmode="email" required maxlength="254" placeholder="you@example.com"></label>';
const passwordInput = fresh => `<label class="field"><span>${fresh ? 'Choose a password' : 'Password'}</span><input name="password" type="password" required ${fresh ? 'minlength="12" autocomplete="new-password"' : 'autocomplete="current-password"'}></label>`;

export function accessView(view, {notice = '', email = ''} = {}) {
  const emailReady = canSendAccountEmail();
  const emailSetupNote = '<p id="email-setup-note" class="warning-box">Email links are pending operator setup. Creating a new account and requesting password recovery are temporarily unavailable. Existing accounts can still sign in.</p>';
  const form = (id, fields, submit, disabled = false) => `<form id="${id}" class="accessform">${fields}<button type="submit" class="btn primary"${disabled ? ' disabled aria-describedby="email-setup-note"' : ''}>${submit}</button></form>`;
  let title = 'Your money. Your next step.';
  let intro = 'Sign in to open your personal budget and keep your learning progress.';
  let body = '';
  switch (view) {
    case 'signing-out':
      title = 'Signing out'; intro = 'Your personal budget has been cleared from this screen.';
      break;
    case 'loading':
      title = 'Opening your budget'; intro = 'Checking your account…';
      break;
    case 'offline':
      title = 'Accounts are temporarily unavailable';
      intro = 'You can still explore the fictional example while the account connection is unavailable.';
      body = button('retry-access', 'Try again');
      break;
    case 'load-error':
      title = 'Your budget could not be opened';
      intro = 'Check your connection, then try again. Your saved budget has not been replaced.';
      body = button('reload-cloud', 'Retry', 'btn primary') + button('sign-out', 'Sign out');
      break;
    case 'setup':
      title = 'Start with your own numbers';
      intro = 'Create a personal budget. You can fill it in a little at a time.';
      body = `<p class="hint">Signed in as ${esc(email)}</p>` + form('cloudCreate', '<label class="field"><span>What should we call you?</span><input name="name" required maxlength="80" autocomplete="given-name" placeholder="Your first name"></label>', 'Create my budget') + button('sign-out', 'Sign out');
      break;
    case 'signup':
      title = 'Make room for your future';
      intro = emailReady ? 'Create an account with your email and a password of at least 12 characters. Confirm your email before opening your budget.' : 'New accounts will be available after email-link setup is complete. You can explore the fictional example now.';
      body = (emailReady ? '' : emailSetupNote) + form('authSignup', emailInput + passwordInput(true), 'Create account', !emailReady) + button('sign-in', 'I already have an account');
      break;
    case 'forgot':
      title = 'Reset your password';
      intro = emailReady ? 'We will email you a recovery link. Open it in this browser to choose a new password.' : 'Password recovery will be available after email-link setup is complete. You can sign in with your existing password or explore the example.';
      body = (emailReady ? '' : emailSetupNote) + form('authForgot', emailInput, 'Send recovery email', !emailReady) + button('sign-in', 'Back to sign in');
      break;
    case 'recovery':
      title = 'Choose a new password'; intro = 'Use at least 12 characters.';
      body = form('authUpdate', passwordInput(true), 'Save new password') + button('sign-out', 'Sign out');
      break;
    default:
      body = form('authSignin', emailInput + passwordInput(false), 'Sign in') + '<div class="accesslinks">' + button('sign-up', 'Create an account') + button('forgot', 'Forgot password?') + '</div>' + (emailReady ? '' : emailSetupNote);
  }
  return `<div class="access-layout"><aside class="access-story" aria-labelledby="access-story-title"><div class="accessbrand"><img class="brand-mark" src="./mark.svg" width="40" height="40" alt=""><span>budgetboard<span class="brand-sub">YOUR MONEY FIELD GUIDE</span></span></div><h2 id="access-story-title">Your money.<br>Your next move.</h2><p class="access-story-intro">A budget you can use. Room to learn as you go.</p><div class="access-principles"><div class="access-principle"><span class="entry-number" aria-hidden="true">01</span><div><strong>Make a plan</strong><p>See bills, spending and room until payday.</p></div></div><div class="access-principle"><span class="entry-number" aria-hidden="true">02</span><div><strong>Try the decision</strong><p>Explore everyday tradeoffs before you spend.</p></div></div><div class="access-principle"><span class="entry-number" aria-hidden="true">03</span><div><strong>Find your pace</strong><p>Simple, Moderate or Expert. One budget throughout.</p></div></div></div><p class="access-story-note">Small steps count. Your learning progress is yours to keep.</p></aside><section class="card accesspanel" aria-labelledby="accessTitle"><p class="eyebrow">YOUR ACCOUNT</p><h1 id="accessTitle">${title}</h1><p class="accessintro">${intro}</p><div id="accessNotice" role="status" aria-live="polite">${esc(notice)}</div>${body}${['signin','signup','forgot','offline'].includes(view) ? `<div class="accessalt">${button('example', 'Explore Alex’s example')}<small>Fictional money · no sign-in needed</small></div>` : ''}<p class="accessprivacy hint">Your budget belongs to your account. The example is separate. Budgetboard uses the same account service as Mayhem Managed; an existing Mayhem Managed login also works here.</p></section></div>`;
}

export function authRequestError(error) {
  if (error?.code === 'over_email_send_rate_limit' || error?.status === 429) return 'Too many email requests. Wait a few minutes before trying again.';
  if (error?.code === 'email_address_not_authorized') return 'Email delivery is restricted for this account service. Contact the site operator.';
  if (error?.code === 'weak_password') return 'Choose a stronger password of at least 12 characters and try again.';
  if (error?.code === 'email_not_confirmed') return 'Confirm your email first, then sign in.';
  return 'The account request could not be completed. Check your details and try again.';
}
