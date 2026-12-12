/** Build compatibility fixtures without inheriting either app's live connection. */
export function compatibilityBuildEnvironment(source = process.env) {
  const env = {...source};
  for (const key of Object.keys(env)) {
    if (/^(?:DAYBOARD_|MAYHEM_SUPABASE_|RENDER(?:_|$))/.test(key)) delete env[key];
  }
  env.DAYBOARD_TEAMS_ENABLED = 'false';
  env.DAYBOARD_PERSONAL_ENABLED = 'false';
  return env;
}
