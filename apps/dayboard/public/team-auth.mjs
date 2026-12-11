/** Authentication choices are explicit; account identity never grants board membership. */
export function authOptions(config = {}) {
  const hostingMode = config.hostingMode || 'dedicated';
  const authMode = config.authMode || 'email-link';
  if (!['dedicated', 'shared-project'].includes(hostingMode)) throw new TypeError('Choose a supported Dayboard hosting mode.');
  if (!['email-link', 'password', 'password-and-email-link'].includes(authMode)) throw new TypeError('Choose a supported Dayboard authentication mode.');
  return {
    hostingMode,
    authMode,
    sharedAccounts: hostingMode === 'shared-project',
    password: authMode === 'password' || authMode === 'password-and-email-link',
    emailLink: authMode === 'email-link' || authMode === 'password-and-email-link',
  };
}
