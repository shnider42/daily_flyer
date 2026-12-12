export async function readPublicIssue(input, request=fetch) {
  let url;
  try { if (typeof input === 'string' && !/[\u0000-\u001f\u007f]/.test(input)) url=new URL(input); } catch {}
  const path = url?.pathname.match(/^\/([a-zA-Z0-9-]+)\/([a-zA-Z0-9_.-]+)\/issues\/([1-9][0-9]*)\/?$/);
  if (url?.origin === 'https://github.com' && !url.username && !url.password) {
    if (/^\/[^/]+\/[^/]+\/pull\/\d+\/?$/.test(url.pathname)) throw Error('This is a pull request. Open the repository’s Issues tab, choose an issue and copy its address ending in /issues/123.');
    if (/^\/[^/]+\/[^/]+\/?$/.test(url.pathname)) throw Error('This is a repository link. Open its Issues tab, choose an issue and copy the full address ending in /issues/123.');
    if (/^\/[^/]+\/[^/]+\/issues\/?$/.test(url.pathname)) throw Error('This is the issue list. Open a specific issue and copy its address ending in /issues/123.');
  }
  if (url?.origin !== 'https://github.com' || url.username || url.password || !path) {
    throw Error('Paste a public GitHub issue URL ending in /issues/123.');
  }
  const [, owner, repo, number]=path;
  let response;
  try {
    response=await request('https://api.github.com/repos/'+owner+'/'+repo+'/issues/'+number,{
      credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000),
      headers:{Accept:'application/vnd.github+json'}
    });
  } catch { throw Error('GitHub could not be reached. Try again.'); }
  if ([403,429].includes(response.status)) {
    const retry=response.headers.get('retry-after');
    let seconds=retry ? (/^\d+$/.test(retry) ? Number(retry) : Math.ceil((Date.parse(retry)-Date.now())/1000)) : NaN;
    if (!Number.isFinite(seconds) && response.headers.get('x-ratelimit-remaining') === '0') {
      seconds=Math.ceil(Number(response.headers.get('x-ratelimit-reset'))-Date.now()/1000);
    }
    const wait=Number.isFinite(seconds) && seconds > 0 && seconds <= 86400 ? ' Retry in '+Math.ceil(seconds)+' seconds.' : ' Wait before retrying.';
    throw Error('GitHub declined the public request.'+wait);
  }
  if (response.status===404) throw Error('GitHub could not find a public issue at that address. It may be private, deleted or unavailable; this lookup cannot read private repositories.');
  if (!response.ok) throw Error('GitHub could not return this issue. Try again.');
  let issue;
  try { issue=await response.json(); } catch { throw Error('GitHub returned an unreadable issue. Try again later.'); }
  return normalizeGitHubIssue(issue);
}

/** Normalize a provider response or an explicit sample fixture without a request. */
export function normalizeGitHubIssue(issue) {
  if (!issue || typeof issue !== 'object' || Array.isArray(issue)) throw Error('GitHub returned an unreadable issue.');
  if (issue.pull_request) throw Error('Choose an issue to import as a task.');
  if (!Number.isSafeInteger(issue.id) || issue.id <= 0 || typeof issue.title !== 'string' || !issue.title.trim() ||
      (issue.body != null && typeof issue.body !== 'string') || !['open','closed'].includes(issue.state) ||
      typeof issue.html_url !== 'string' || !/^https:\/\/github\.com\/[a-z\d-]+\/[\w.-]+\/issues\/\d+$/i.test(issue.html_url)) {
    throw Error('GitHub returned an unreadable issue.');
  }
  return {kind:'task',title:issue.title,body:(issue.body||'').slice(0,20000),url:issue.html_url,
    provider:'GitHub',status:issue.state==='closed'?'done':'inbox',importKey:'github:issue:'+issue.id};
}
