// Budget content is queried with the signed-in user's token. Ownership and
// revision numbers are assigned by Postgres, never accepted from the form.
export function workspaceStore(client) {
  const table = 'mb_budgets';
  const columns = 'document,revision,updated_at';
  const validOwner = owner => {
    if (typeof owner !== 'string' || !/^[0-9a-f-]{36}$/i.test(owner)) throw Error('Sign in again to open your budget.');
  };
  const validRevision = revision => {
    if (!Number.isSafeInteger(Number(revision)) || Number(revision) < 1) throw Error('Reload your budget before saving.');
  };
  return {
    async load(owner) {
      validOwner(owner);
      const {data, error} = await client.from(table).select(columns).eq('owner_id', owner).maybeSingle();
      if (error) throw Error('Your budget could not be loaded. Check your connection and retry.');
      return data;
    },
    async create(document) {
      const {data, error} = await client.from(table).insert({document}).select(columns).single();
      if (error) throw Error(error.code === '23505'
        ? 'This account already has a budget. Reload to open it.'
        : 'Your budget could not be created. Verify your email, then try again.');
      return data;
    },
    async save(owner, revision, document) {
      validOwner(owner); validRevision(revision);
      const {data, error} = await client.from(table).update({document})
        .eq('owner_id', owner).eq('revision', revision).select(columns).maybeSingle();
      if (error) throw Error('This change was not saved. Keep your edits open, check your connection, and retry.');
      if (!data) throw Error('Your budget changed in another tab or device. Keep a copy of your edits, then reload the latest budget.');
      return data;
    },
    async remove(owner, revision) {
      validOwner(owner); validRevision(revision);
      const {data, error} = await client.from(table).delete()
        .eq('owner_id', owner).eq('revision', revision).select('owner_id').maybeSingle();
      if (error) throw Error('Your budget was not deleted. Check your connection and retry.');
      if (!data) throw Error('Your budget changed in another session. Reload before deleting it.');
      return true;
    }
  };
}

export function authStorage(tab, shared, prefix) {
  // An email confirmation may open a second tab. Only its short-lived PKCE
  // verifier is shared; sessions and personal budgets never enter localStorage.
  const verifier = key => key.endsWith('-code-verifier');
  const storage = key => verifier(key) ? shared : tab;
  const name = key => verifier(key) ? 'moneyboard.email' + key.slice(prefix.length) : key;
  return {
    getItem: key => storage(key).getItem(name(key)),
    setItem: (key, value) => storage(key).setItem(name(key), value),
    removeItem: key => storage(key).removeItem(name(key))
  };
}
