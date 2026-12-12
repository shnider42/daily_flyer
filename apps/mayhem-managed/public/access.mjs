import { esc } from './ui.mjs';
import { config } from './config.mjs';
import { authStorage } from './cloud.mjs';

export function accountClient() {
  if (!config.url || !window.supabase) return null;
  let id = sessionStorage.getItem('mm.auth.tab');
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem('mm.auth.tab', id);
  }
  const storageKey = 'mm.auth.' + id;
  return window.supabase.createClient(config.url, config.key, {
    auth: {flowType:'pkce', storageKey, storage:authStorage(sessionStorage, localStorage, storageKey)}
  });
}

const button = (action, label) => '<button type="button" class="btn" data-action="'+action+'">'+label+'</button>';
const emailInput = '<label class="field"><span>Email address</span><input name="email" type="email" autocomplete="username" required maxlength="254"></label>';
const passInput = (fresh) => '<label class="field"><span>'+ (fresh?'New password':'Password') +'</span><input name="password" type="password" required '+(fresh?'minlength="12" autocomplete="new-password"':'autocomplete="current-password"')+'></label>';
export function accessView(view, {notice='', email='', legacy=false}={}) {
  const signedIn = email ? '<p class="hint">Signed in as '+esc(email)+'</p>' : '';
  const form = (id, fields, label) => '<form id="'+id+'" class="accessform">'+fields+'<button class="btn primary" type="submit">'+label+'</button></form>';
  let title = 'Sign in', intro = 'Open your private client workspace.', body = '';
  switch (view) {
    case 'loading': title='Opening your workspace'; intro='Checking your session…'; break;
    case 'offline': title='Accounts unavailable'; intro='The account service could not start in this browser.'; body=button('retry-access','Retry'); break;
    case 'load-error': title='Workspace unavailable'; intro='Your client data could not be loaded.'; body=button('reload-cloud','Retry')+button('sign-out','Sign out'); break;
    case 'setup':
      title='Set up your client'; intro='Your signed-in account has no client workspace yet.';
      body=signedIn+form('cloudCreate','<label class="field"><span>Client name</span><input name="name" maxlength="100" required></label>','Create private workspace');
      if (legacy) body+='<div class="accessalt"><p>An older client workspace is saved on this browser.</p>'+button('review-legacy','Review browser workspace for import')+'</div>';
      body+=button('sign-out','Sign out');
      break;
    case 'signup':
      title='Create an account'; intro='Use your email and a unique password of at least 12 characters. Verify your email to open your workspace.';
      body=form('authSignup', emailInput+passInput(true), 'Create account')+button('sign-in','Back to sign in'); break;
    case 'forgot':
      title='Reset your password'; intro='Request a recovery email and open its link in this browser.';
      body=form('authForgot',emailInput,'Send recovery email')+button('sign-in','Back to sign in'); break;
    case 'recovery':
      title='Choose a new password'; intro='Use at least 12 characters.';
      body=form('authUpdate',passInput(true),'Save new password')+button('sign-out','Sign out'); break;
    default:
      body=form('authSignin', emailInput+passInput(false), 'Sign in')+'<div class="accesslinks">'+button('sign-up','Create account')+button('forgot','Forgot password?')+'</div>';
  }
  return '<section class="accesspanel"><div class="accessbrand"><img src="./mark.svg" width="35" height="35" alt=""> Mayhem<strong>Managed</strong></div><h1>'+title+'</h1><p>'+intro+'</p><div id="accessNotice" role="status">'+esc(notice)+'</div>'+body+
    (['signin','signup','forgot','offline'].includes(view)?'<div class="accessalt">'+button('example','Explore the example')+'<small>Fictional client · saved on this device</small></div>':'')+'</section>';
}
