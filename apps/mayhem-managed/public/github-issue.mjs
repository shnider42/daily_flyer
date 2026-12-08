export async function readPublicIssue(input, request=fetch) {
  let url;
  try { url=new URL(input); } catch {}
  const path = url?.pathname.match(/^\/([a-zA-Z0-9-]+)\/([a-zA-Z0-9_.-]+)\/issues\/([1-9][0-9]*)\/?$/);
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
  if ([403,429].includes(response.status)) throw Error('GitHub declined the public request. Wait before retrying.');
  if (response.status===404) throw Error('GitHub could not find a public issue at that address.');
  if (!response.ok) throw Error('GitHub could not return this issue. Try again.');
  const issue=await response.json();
  if (issue.pull_request) throw Error('Choose an issue to import as a task.');
  if (!Number.isSafeInteger(issue.id) || !issue.title?.trim() || !['open','closed'].includes(issue.state) ||
      !/^https:\/\/github\.com\/[a-z\d-]+\/[\w.-]+\/issues\/\d+$/i.test(issue.html_url)) {
    throw Error('GitHub returned an unreadable issue.');
  }
  return {kind:'task',title:issue.title,body:(issue.body||'').slice(0,20000),url:issue.html_url,
    provider:'GitHub',status:issue.state==='closed'?'done':'inbox',importKey:'github:issue:'+issue.id};
}
