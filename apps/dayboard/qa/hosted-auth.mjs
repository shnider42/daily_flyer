import {TeamService} from '../public/shared.mjs';

const service = new TeamService({enabled: true, personalEnabled: true, sharedEnabled: false, hostingMode: 'shared-project', authMode: 'password', url: DAYBOARD_CHECK_URL, publishableKey: DAYBOARD_CHECK_KEY}, {storage: null, storeOptions: {autoSubscribe: false}});
const form = document.querySelector('#account-check');
const status = document.querySelector('#status');
const error = document.querySelector('#error');
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (form.dataset.busy) return;
  form.dataset.busy = 'true';
  const controls = [...form.querySelectorAll('input,button')];
  const email = form.elements.email.value;
  let password = form.elements.password.value;
  form.elements.password.value = '';
  controls.forEach(control => { control.disabled = true; });
  error.hidden = true;
  status.textContent = 'Checking your account connection…';
  let first, second, signedOut = false;
  try {
    await service.signInWithPassword(email, password);
    password = '';
    // Keep each returned store so a failure in the second read can still
    // release the first snapshot. These reads never create or upload a board.
    first = await service.getPersonalWorkspace();
    second = await service.getPersonalWorkspace();
    if ((first?.workspace.id || null) !== (second?.workspace.id || null)) throw new Error('The board status changed during this check. Please try again.');
    document.querySelector('#board-status').textContent = first ? 'Your private account board already exists. Activation will open it without replacing it.' : 'No private account board exists yet. After activation, use your usual browser to save the board you want to bring online.';
    await service.signOut();
    signedOut = true;
    status.textContent = '';
    document.querySelector('#verified').hidden = false;
    form.hidden = true;
  } catch (cause) {
    try { await service.signOut(); signedOut = true; } catch { /* Discard this page if revocation could not be confirmed. */ }
    status.textContent = '';
    const detail = cause.message || 'The connection could not be verified. Your board has not changed.';
    error.textContent = detail + (signedOut ? '' : ' Close this page to discard its temporary in-memory session; sign-out could not be confirmed.');
    error.hidden = false;
  } finally {
    password = '';
    first?.dispose(); second?.dispose();
    delete form.dataset.busy;
    controls.forEach(control => { control.disabled = false; });
  }
});
