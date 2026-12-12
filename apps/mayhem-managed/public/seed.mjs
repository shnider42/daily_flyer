import {
  blank,
  editRecord,
  savePersona,
  today,
  verify
} from './account.mjs';

export function example() {
  const a = blank('Fieldwork Supply', 'Turn first-time trail shoppers into repeat customers.');
  const people = [
    ['hikers', 'Weekend hikers', 'Local hikers buying their first lightweight daypack. They want an easy fit and a clear gear list.'],
    ['runners', 'Trail runners', 'Regular runners balancing pack weight, hydration and comfort on longer routes.'],
    ['leaders', 'Trip leaders', 'Volunteer leaders and guides buying dependable gear for groups.']
  ];
  people.forEach(([id, name, body]) => savePersona(a, {
    id,
    name,
    body
  }));
  const records = [{
      id: 'search',
      kind: 'campaign',
      title: 'First trail kit',
      persona: 'hikers',
      channel: 'Google Ads',
      status: 'Running',
      date: today(-24),
      body: 'Search ads for first-time hikers looking for a complete day kit.'
    },
    {
      id: 'social',
      kind: 'campaign',
      title: 'Miles before breakfast',
      persona: 'runners',
      channel: 'Meta Ads',
      status: 'Running',
      date: today(-17),
      body: 'Compare two hydration-vest messages with regular trail runners.'
    },
    {
      id: 'trade',
      kind: 'campaign',
      title: 'Outfit the whole group',
      persona: 'leaders',
      channel: 'LinkedIn Ads',
      status: 'Planned',
      date: today(5),
      body: 'Test interest in group pricing with guides and outdoor program leads.'
    },
    {
      id: 'landing',
      kind: 'task',
      title: 'Approve the trail kit landing page',
      persona: 'hikers',
      status: 'doing',
      provider: 'ClickUp',
      date: today(1),
      body: 'Check sizing, photography and the first-order offer.'
    },
    {
      id: 'vest',
      kind: 'task',
      title: 'Review hydration vest creative',
      persona: 'runners',
      status: 'next',
      provider: 'Slack',
      date: today(2)
    },
    {
      id: 'kickoff',
      kind: 'event',
      title: 'Landing page review',
      persona: 'hikers',
      date: today(1),
      body: 'Walk through the new search landing page before Friday’s creative handoff.'
    },
    {
      id: 'creative',
      kind: 'event',
      title: 'Creative check-in',
      persona: 'runners',
      date: today(3),
      body: 'Review the first set of hydration-vest ads.'
    },
    {
      id: 'interview',
      kind: 'note',
      title: 'A simpler kit earns the first click',
      persona: 'hikers',
      date: today(-3),
      category: 'Learning',
      body: 'In four shop interviews, three hikers asked what they could leave at home. Test a packing-list headline against the product-led version.'
    },
    {
      id: 'guides',
      kind: 'note',
      title: 'Group buyers need a shareable quote',
      persona: 'leaders',
      date: today(-5),
      category: 'Observation',
      body: 'Two volunteer leads asked for an itemized quote they could send to their club treasurer.'
    },
    {
      id: 'google1',
      kind: 'result',
      title: 'First trail kit · search report',
      campaign: 'search',
      date: today(-6),
      spend: 1280,
      leads: 82,
      sales: 18,
      revenue: 3270
    },
    {
      id: 'meta1',
      kind: 'result',
      title: 'Hydration creative · paid social report',
      campaign: 'social',
      date: today(-4),
      spend: 860,
      leads: 46,
      sales: 6,
      revenue: 1040
    },
    {
      id: 'google2',
      kind: 'result',
      title: 'First trail kit · second report',
      campaign: 'search',
      date: today(-2),
      spend: 320,
      leads: 20,
      sales: 5,
      revenue: 920
    },
    {
      id: 'brief',
      kind: 'source',
      title: 'Trail kit creative brief',
      persona: 'hikers',
      provider: 'Google Drive',
      body: 'Example reference. Add the client’s document URL to open the original.'
    },
    {
      id: 'handoff',
      kind: 'source',
      title: 'Creative handoff thread',
      persona: 'runners',
      provider: 'Slack',
      body: 'Use this space for a permalink and a brief summary of the decision.'
    }
  ];
  records.forEach(r => editRecord(a, r));
  for (const [p, k, id, n] of [
      ['hikers', 'campaign', 'search', 'The offer matches the first-time hiker brief.'],
      ['hikers', 'event', 'kickoff', 'A landing page review is on the calendar.'],
      ['hikers', 'note', 'interview', 'The observation includes an interview count and a follow-up test.'],
      ['hikers', 'result', 'google1', 'Spend and orders were reconciled for this report.'],
      ['runners', 'campaign', 'social', 'Two hydration messages are in the test.'],
      ['runners', 'task', 'vest', 'The creative review has a due date.']
    ]) verify(a, p, k, id, n, today(-1));
  return a;
}
