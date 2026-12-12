// Use the user session for every query. The database assigns ownership.
export function workspaceStore(client) {
  const columns = 'document,revision';
  return {
    async load(owner) {
      const {data, error} = await client.from('mm_workspaces').select(columns).eq('owner_id', owner).maybeSingle();
      if (error) throw Error('Could not load your private workspace. Check the connection and retry.');
      return data;
    },
    async create(document) {
      const {data, error} = await client.from('mm_workspaces').insert({document}).select(columns).single();
      if (error) throw Error(error.code === '23505' ? 'This account already has a workspace. Reload to open it.' : 'Workspace creation failed. Your original data is still available.');
      return data;
    },
    async save(owner, revision, document) {
      const {data, error} = await client.from('mm_workspaces').update({document}).eq('owner_id', owner).eq('revision', revision).select(columns).maybeSingle();
      if (error) throw Error('Save failed. Keep this form open, check the connection and try again.');
      if (!data) throw Error('Another session changed this workspace. Copy any unsaved text, then reload to use the latest revision.');
      return data;
    }
  };
}

export function authStorage(tab, shared, prefix) {
  // Email links can open a new tab. Only PKCE verifiers cross that boundary.
  const store = key => key.endsWith('-code-verifier') ? shared : tab;
  const name = key => key.endsWith('-code-verifier') ? 'mm.email' + key.slice(prefix.length) : key;
  return {
    getItem: key => store(key).getItem(name(key)),
    setItem: (key, value) => store(key).setItem(name(key), value),
    removeItem: key => store(key).removeItem(name(key))
  };
}
