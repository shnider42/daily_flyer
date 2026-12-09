const form = document.querySelector('#invite-form');
const input = document.querySelector('#invite');
const status = document.querySelector('#status');
const button = document.querySelector('#open');
const params = new URLSearchParams(location.hash.slice(1));
let initialKey = params.get('invite');
// Remove the invitation from the address before any third-party player is loaded.
if (location.hash) history.replaceState(null, '', location.pathname);

function extractKey(value) {
  const text = value.trim();
  try {
    const link = new URL(text);
    return new URLSearchParams(link.hash.slice(1)).get('invite') || '';
  } catch { return text; }
}

async function unlock(key) {
  button.disabled = true;
  status.textContent = 'Opening your collection…';
  try {
    const response = await fetch('/api/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }), credentials: 'same-origin' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Please try the complete invitation link again.');
    input.value = '';
    initialKey = null;
    location.replace('/');
  } catch (error) {
    status.textContent = error.message || 'Could not connect. Please try again.';
    button.disabled = false;
    input.focus();
  }
}

form.addEventListener('submit', event => { event.preventDefault(); unlock(extractKey(input.value)); });
if (initialKey) unlock(initialKey);
