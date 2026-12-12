import {TEAM_CONFIG} from './team-config.mjs';
import {applyDisplayPreferences, readDisplayPreferences} from './display.mjs';
import {authOptions} from './team-auth.mjs';

// Read only display preferences. This page never reads or uploads a board,
// instantiates an Auth client, or makes a backend request.
try { applyDisplayPreferences(readDisplayPreferences(window.localStorage)); }
catch { /* The document is readable without browser storage. */ }

if (TEAM_CONFIG.enabled === true) {
  const methods = authOptions(TEAM_CONFIG);
  const personal = TEAM_CONFIG.personalEnabled === true;
  const shared = TEAM_CONFIG.sharedEnabled !== false;
  document.querySelector('#status-title').textContent = personal ? 'Private account boards and browser-local boards' : 'Personal mode and invitation-only shared workspaces';
  document.querySelector('#sharing-status').textContent = personal
    ? 'My Dayboard is saved to your account and can open in another browser after you sign in. Saving this browser’s board to your account requires your review and confirmation. The original browser copy remains independent. A private account board cannot be joined or invited into.' + (shared ? ' Shared workspaces are separate destinations.' : ' Shared workspaces are not active in this build.')
    : 'A personal board stays in this browser. Hosted workspaces are available only to approved organizers and invited members. Signing in does not upload your personal board; you choose any content to copy.';
  const emailProvider = typeof TEAM_CONFIG.emailProvider === 'string' ? TEAM_CONFIG.emailProvider.trim() : '';
  document.querySelector('#shared-account-notice').hidden = !methods.sharedAccounts;
  if (methods.sharedAccounts) document.querySelector('#account-admission-notice').textContent = personal
    ? 'Existing verified MayhemManaged accounts can sign in and deliberately create one private Dayboard each. Each private board belongs only to its account. Signing in loads an existing account board without uploading the board in this browser. Creating shared workspaces still requires separate organizer approval.'
    : 'Existing MayhemManaged accounts can sign in. Dayboard board access still requires an explicit invitation or organizer approval. Signing in does not create a workspace, join a team, or upload a personal board.';
  document.querySelector('#email-provider-notice').textContent = !methods.emailLink
    ? 'This Dayboard release uses email and password for existing verified accounts. It does not send sign-in links, registration messages, or password-reset emails. Manage account verification and password changes through the account application.'
    : emailProvider
    ? `Sign-in email is delivered through ${emailProvider}. The delivery provider processes your destination email address and the sign-in message, including its access link, to send and protect delivery of that message. A sign-in message does not include your board content.`
    : 'The sign-in email provider has not been identified in this build. Shared sign-in must remain unavailable until the provider is identified and delivery is verified. Email delivery processes the destination address and sign-in message, including its access link.';
}
