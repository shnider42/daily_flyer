// Historical facts are sourced. Karl, the supporting cast, dialogue, and missions are fiction.
// No source text or survivor testimony is presented as invented dialogue.
export const CAMPAIGN_META = {
  title: 'THE LONG RECKONING',
  version: '1.1.1',
  subtitle: 'A soldier. Two wars. The decisions between them.',
  years: '1918–1945',
  protagonist: 'Karl Adler, born in 1900. A German recruit in 1918, an electrician between the wars, and a reserve signals soldier in 1939.',
  disclaimer: 'Historical fiction informed by museum and archival sources. Karl Adler and every supporting character, conversation, letter, local mission, and personal outcome are invented. They are not survivor testimony or a reconstruction of a real military biography. Historical record panels distinguish documented events from these fictional scenes. Military success does not justify aggression; late resistance does not erase complicity.',
  contentNote: 'War, antisemitism, persecution, civilian suffering, and the Holocaust. Violence is stylized. Educational activities can be skipped; reading is never timed.',
  sourceNote: 'Sources open the original institutions. Factual notes are paraphrases; fictional broadcasts are labeled and are not archival quotations.',
};

export const SOURCES = [
  { id: 'michael', title: 'Operation Michael: The German Offensive of March 21 1918', institution: 'Australian War Memorial', url: 'https://www.awm.gov.au/visit/exhibitions/1918/battles/michael' },
  { id: 'amiens', title: 'The Battle of Amiens: 8 August 1918', institution: 'Australian War Memorial', url: 'https://www.awm.gov.au/visit/exhibitions/1918/battles/amiens' },
  { id: 'armistice', title: 'Cabinet meeting minutes, 11 November 1918', institution: 'The National Archives, UK', url: 'https://www.nationalarchives.gov.uk/explore-the-collection/stories/cabinet-meeting-11-November-1918/' },
  { id: 'military-timeline', title: 'Timeline of the German Military and the Nazi Regime', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/timeline-of-the-german-military-and-the-nazi-regime' },
  { id: 'inflation', title: 'Hyperinflation in Deutschland 1923', institution: 'Deutscher Bundestag', url: 'https://www.bundestag.de/parlament/geschichte/100-jahre-weimar/hyperinflation-970722' },
  { id: 'weimar', title: 'The Weimar Republic', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/the-weimar-republic' },
  { id: 'rise', title: 'Adolf Hitler and the Nazi Rise to Power, 1918–1933', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/the-nazi-rise-to-power' },
  { id: 'early-persecution', title: 'Prewar Nazi Germany and the Beginnings of the Holocaust', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/timeline-group/holocaust/1933-1938' },
  { id: 'propaganda', title: 'Nazi Propaganda', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/nazi-propaganda' },
  { id: 'nuremberg-laws', title: 'Nuremberg Race Laws', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/nuremberg-laws' },
  { id: 'expansion', title: 'German Prewar Expansion', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/german-prewar-expansion' },
  { id: 'pogrom', title: 'Kristallnacht', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/kristallnacht' },
  { id: 'poland', title: 'Invasion of Poland, Fall 1939', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/invasion-of-poland-fall-1939' },
  { id: 'france', title: 'German Invasion of Western Europe, May 1940', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/german-invasion-of-western-europe-may-1940' },
  { id: 'barbarossa', title: 'Invasion of the Soviet Union, June 1941', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/invasion-of-the-soviet-union-june-1941' },
  { id: 'wehrmacht', title: 'The German Military and the Holocaust', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/the-german-military-and-the-holocaust' },
  { id: 'occupation', title: 'German Rule in Occupied Europe', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/german-rule-in-occupied-europe' },
  { id: 'resistance', title: 'German Resistance to Hitler', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/german-resistance-to-hitler' },
  { id: 'war-dates', title: 'World War II Dates and Timeline', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/world-war-ii-key-dates' },
  { id: 'stalingrad', title: 'German Defeat at Stalingrad', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/timeline-event/holocaust/1942-1945/german-defeat-at-stalingrad' },
  { id: 'normandy', title: 'Records Relating to D-Day', institution: 'National Archives, United States', url: 'https://www.archives.gov/research/military/ww2/d-day' },
  { id: 'holocaust', title: 'Introduction to the Holocaust', institution: 'United States Holocaust Memorial Museum', url: 'https://encyclopedia.ushmm.org/content/en/article/introduction-to-the-holocaust' },
];

export const ACTS = [
  { id: 'last-war', title: 'I · The war that was ending', years: '1918' },
  { id: 'between', title: 'II · What you choose to believe', years: '1919–1938' },
  { id: 'advance', title: 'III · The arrows on the map', years: '1939–1941' },
  { id: 'east', title: 'IV · What the reports leave out', years: '1941–1943' },
  { id: 'reckoning', title: 'V · A different order', years: '1944–1945' },
];

export const CHAPTERS = [
  {
    id: 'last-offensive', year: 1918, date: '21 March 1918', act: 'last-war', title: 'The last offensive', location: 'Western Front · a fictional sector near Saint-Quentin', kind: 'combat',
    summary: 'Eighteen years old. A field telephone, a rifle, and a promise that this offensive will end the war.',
    scenes: [
      { speaker: 'Karl', text: 'The boots belonged to someone else. His name is still inside the left one. The lieutenant points west and says the line has broken. For an hour I believe that means the war has broken with it.' },
      { speaker: 'Jakob Stein', text: 'Keep the wire out of the water. If we lose the telephone, headquarters will keep moving little flags while we wait here for orders that cannot reach us.' },
      { speaker: 'Narrator', text: 'Karl Adler is a fictional eighteen-year-old recruit. His first task is small enough to understand: reach the forward relay. The battle around him is not. Move between cover, watch the approaches, and do not mistake a clear trench for a clear field.' },
    ],
    facts: [{ text: 'Operation Michael began on 21 March 1918. German forces sought a decisive breakthrough before growing American strength changed the balance on the Western Front. Initial gains did not produce the hoped-for victory.', sourceIds: ['michael'] }],
    sourceIds: ['michael'], reflection: 'How much of a battle can a person see from one trench?',
    mission: { id: 'wire-1918', terrain: 'trench', mode: 'advance', seed: 191801, enemyCount: 5, artillery: 0.2, weather: 'rain', title: 'Reach the forward relay', objective: 'Move through the trench approaches and reach the marked relay. Use cover and keep the squad together.', weapon: 'rifle' },
    debrief: ['The relay answers. The achievement is real and local: a message can get through. The war has not been won.', 'Jakob gives Karl a dry envelope for his notebook. “Write what you saw,” he says. “Someone will tell you what it meant later.”'],
  },
  {
    id: 'through-mist', year: 1918, date: '8 August 1918', act: 'last-war', title: 'Through the mist', location: 'Near Amiens · fictional German position', kind: 'combat',
    summary: 'The sound reaches the trench before the tanks. Yesterday’s map no longer describes the ground.',
    scenes: [
      { speaker: 'Narrator', text: 'Summer has not delivered the victory promised in March. Now an Allied attack is moving through the mist. Telephone lines fall silent one after another. Karl can see a wounded runner at the edge of the ruined lane.' },
      { speaker: 'Karl', text: 'I keep waiting for an officer to make the confusion stop. Jakob takes the telephone from my hand. There is nobody at the other end. He points at the runner instead.' },
      { speaker: 'Jakob Stein', text: 'We cannot hold this road. We can get him off it. Those are different things.' },
    ],
    facts: [{ text: 'The Allied attack at Amiens began on 8 August 1918. Australian and Canadian formations played leading roles, with infantry, tanks, aircraft, and artillery working together. Mist helped conceal the attack.', sourceIds: ['amiens'] }],
    sourceIds: ['amiens'], reflection: 'When a report says “the line held,” whose experience has it left out?',
    mission: { id: 'amiens-runner', terrain: 'trench', mode: 'rescue', seed: 191808, enemyCount: 6, artillery: 0.38, weather: 'rain', title: 'Bring the runner back', objective: 'Reach the wounded runner and return to the extraction point. Moving out of sight is safer than standing in the road.', weapon: 'rifle' },
    debrief: ['The retreat does not look like a betrayal from inside it. It looks like exhausted people trying to leave a position they cannot defend.', 'Karl records the date. Years later, this page will sit beside speeches claiming that the army had never really been beaten.'],
  },
  {
    id: 'until-eleven', year: 1918, date: '11 November 1918', act: 'last-war', title: 'Until eleven', location: 'Western Front · fictional withdrawal route', kind: 'combat',
    summary: 'An armistice is signed. The hours before it takes effect are still dangerous.',
    scenes: [
      { speaker: 'Karl', text: 'Someone says eleven. Someone else says the message is a trick. The number passes along the trench without anything attached to it: eleven, eleven, eleven.' },
      { speaker: 'Jakob Stein', text: 'Take this to the men by the orchard. Tell them to come back. Do not spend the last morning trying to make the last morning matter.' },
      { speaker: 'Narrator', text: 'This encounter is an invented local withdrawal, not a reconstruction of a named battle. Reach the fallback position. When the fighting ends, Karl will be alive, eighteen, and unable to explain what survival has made him.' },
    ],
    facts: [{ text: 'The Armistice was signed at 5 a.m. on 11 November 1918 and took effect at 11 a.m. British War Cabinet minutes recorded both times that morning. It stopped fighting on the Western Front; the peace settlement followed later.', sourceIds: ['armistice'] }],
    sourceIds: ['armistice'], reflection: 'What becomes of a promise of victory when the guns stop?',
    mission: { id: 'last-morning', terrain: 'ruins', mode: 'withdraw', seed: 191811, enemyCount: 5, artillery: 0.2, weather: 'clear', title: 'Reach the fallback position', objective: 'Carry the message to the marked position and withdraw. You do not need to defeat every opponent.', weapon: 'rifle' },
    debrief: ['For a moment the quiet feels like a fault in Karl’s hearing. Then a bird calls. There is nothing grand to say.', 'Jakob writes his home address in Karl’s notebook. They promise to visit. Neither knows what sort of country will be waiting.'],
  },
  {
    id: 'terms', year: 1919, date: '28 June 1919', act: 'between', title: 'Terms of peace', location: 'Germany · Karl’s kitchen table', kind: 'story',
    summary: 'A treaty, a veteran’s notebook, and a handbill offer three explanations for the same defeat.',
    scenes: [
      { speaker: 'Narrator', text: 'Karl has become an apprentice electrician. His rifle is gone; the nightmares have not followed it. On the kitchen table lie newspaper summaries of the treaty and a political handbill blaming enemies at home for the defeat.' },
      { speaker: 'Karl', text: 'The restrictions make me angry. The handbill offers somewhere convenient to put the anger. Then I open the page about Amiens. I remember broken lines, empty stores, and the runner in the road.' },
      { speaker: 'Marta Adler', text: 'You can dislike the peace and still refuse a lie about the war. Jakob was in that trench with you. What does their story make him?' },
    ],
    facts: [
      { text: 'The Treaty of Versailles was signed on 28 June 1919. It limited Germany’s army to 100,000 volunteers and restricted military equipment and deployment.', sourceIds: ['military-timeline'] },
      { text: 'The “stab-in-the-back” story falsely blamed internal enemies for defeat. German military leaders had themselves sought peace after recognizing that the war could not be won.', sourceIds: ['military-timeline'] },
    ],
    sourceIds: ['military-timeline'], reflection: 'Does an explanation become more credible because it protects your pride?',
    decision: { prompt: 'Marta asks what should happen to the papers.', options: [
      { id: 'keep-notebook', label: 'Keep the notebook and Jakob’s letters together.', consequence: 'The account written in 1918 stays available when later stories try to replace it.', remember: 'preserveLetters', value: true },
      { id: 'close-box', label: 'Put the notebook away. Stop discussing the war.', consequence: 'Karl avoids an argument. The memories remain, but the household stops consulting them.', remember: 'preserveLetters', value: false },
    ] },
    debrief: ['Resentment is an emotion, not a historical explanation. The treaty does not make the choices of the following years inevitable.'],
  },
  {
    id: 'bread-and-wire', year: 1923, date: 'Autumn 1923', act: 'between', title: 'Bread and copper wire', location: 'Germany · the Adler household', kind: 'activity',
    summary: 'A day’s pay arrives in a bundle. By evening it buys less than it did at noon.',
    scenes: [
      { speaker: 'Marta Adler', text: 'There is bread to buy, coal to find, and a customer who will pay for the repair if we bring our own wire. Every choice leaves something for tomorrow. Tomorrow has become an expensive word.' },
      { speaker: 'Karl', text: 'Jakob’s shop is struggling too. We trade a repair for a bound ledger. Inside its front cover he has written the names of people who owe him money and people he will not charge.' },
      { speaker: 'Narrator', text: 'Plan one household errand using abstract supply tokens. These are not historical prices. There is no ideal family budget hidden in the puzzle and no penalty for skipping it.' },
    ],
    facts: [{ text: 'Germany’s inflation became extreme in 1923, destroying much of the value of ordinary savings and wages. This crisis was distinct from the Great Depression that began in 1929.', sourceIds: ['inflation', 'weimar'] }],
    sourceIds: ['inflation', 'weimar'], reflection: 'Who benefits when a complicated crisis is given one convenient scapegoat?',
    activity: { type: 'ration', title: 'One household errand', instructions: 'Choose supplies within six tokens. The tokens are a game abstraction, not real prices. You may continue with any affordable selection or skip the activity.', budget: 6, items: [
      { id: 'bread', label: 'Bread for the table', cost: 2 },
      { id: 'coal', label: 'Coal for the stove', cost: 3 },
      { id: 'wire', label: 'Wire for a paid repair', cost: 2 },
      { id: 'postage', label: 'Postage to relatives', cost: 1 },
    ] },
    debrief: ['The household carries on. Practical skill, neighbors, work, and compromise matter more today than a speech.', 'The activity models a difficult choice, not the full economics of hyperinflation. Nothing about scarcity makes persecution a solution.'],
  },
  {
    id: 'years-between', year: 1932, date: '1924–1932', act: 'between', title: 'The years between', location: 'Germany · workshop and street', kind: 'story',
    summary: 'Recovery gives way to another crisis. The loudest voices promise that uncertainty can be abolished.',
    scenes: [
      { speaker: 'Narrator', text: 'There are good years between the bad ones: a regular wage, a rented workshop, evenings when Karl thinks about something other than money. Then customers stop ordering. The radio carries news of another failed negotiation and another street confrontation.' },
      { speaker: 'Karl', text: 'At the veterans’ table, Ernst says a strong government would get things moving. He talks about work and respect. When he talks about who should be excluded, I change the subject and count that as disagreement.' },
      { speaker: 'Marta Adler', text: 'You hear the promise because it concerns you. Ruth hears the threat because it concerns her. They are in the same speech.' },
    ],
    facts: [{ text: 'Weimar Germany experienced a period of relative stabilization in the mid-1920s before the Depression. Nazi gains also depended on propaganda, political violence, conservative political deals, and choices by institutions and individuals.', sourceIds: ['weimar', 'rise'] }],
    sourceIds: ['weimar', 'rise'], reflection: 'Can you accept the part of a movement that benefits you without helping the rest?',
    decision: { prompt: 'Ernst asks Karl to repeat a story he heard at the meeting.', options: [
      { id: 'check-story', label: 'Ask where it came from before repeating it.', consequence: 'Karl begins keeping claims and evidence on separate pages of the ledger.', remember: 'verifyNews', value: true },
      { id: 'let-pass', label: 'Let it pass. Avoid an argument with an old comrade.', consequence: 'The room treats Karl’s silence as agreement. He has made his own evening easier.', remember: 'verifyNews', value: false },
    ] },
    debrief: ['The next change does not arrive as an inevitable final scene. People make decisions, institutions give way, and chances to resist narrow.'],
  },
  {
    id: 'appointment', year: 1933, date: '30 January 1933', act: 'between', title: 'The appointment', location: 'Germany · outside the workshop', kind: 'story',
    summary: 'Karl is thirty-three. The new chancellor promises order. A friend asks what that order will cost.',
    scenes: [
      { speaker: 'Fictional radio summary', text: 'The announcer presents the new government as the end of paralysis and the beginning of national renewal. This is a fictional paraphrase of the message’s appeal, not an archival broadcast.' },
      { speaker: 'Karl', text: 'I want the work orders to come back. I want Marta to stop counting coins under the table. For a few minutes, wanting those things feels the same as believing the announcer.' },
      { speaker: 'Ruth Stein', text: 'My pupils asked whether I would still be their teacher. Children do not invent that question by themselves. Please do not tell me to wait and see as though waiting costs us the same thing.' },
    ],
    facts: [{ text: 'President Paul von Hindenburg appointed Hitler chancellor on 30 January 1933. Hitler was not directly elected dictator. Nazi leaders used their position, terror, and the dismantling of legal protections to establish dictatorship.', sourceIds: ['rise'] }],
    sourceIds: ['rise'], reflection: 'What is the difference between hoping a government succeeds and trusting what it says?',
    decision: { prompt: 'Ruth asks Karl to keep a copy of her employment papers.', options: [
      { id: 'keep-papers', label: 'Make a copy and keep it at the workshop.', consequence: 'Ruth chooses what to share. Karl agrees to preserve a record outside her workplace.', remember: 'helpCoworker', value: true },
      { id: 'decline-papers', label: 'Say that official papers are best left with officials.', consequence: 'Ruth takes the papers elsewhere. Karl has declined a small request before it became a large risk.', remember: 'helpCoworker', value: false },
    ] },
    debrief: ['The scene ends without a revelation. Karl already has the information that someone he knows is afraid; deciding it matters is the next step.'],
  },
  {
    id: 'empty-desk', year: 1933, date: 'February–April 1933', act: 'between', title: 'The empty desk', location: 'Germany · a school and a newspaper office', kind: 'activity',
    summary: 'The newspaper still arrives. Some of the people who used to write it no longer do.',
    scenes: [
      { speaker: 'Narrator', text: 'A newspaper customer cancels Karl’s repair call. The editor’s desk has been cleared, but the next edition announces a return to normality. At Ruth’s school, another teacher has taken her classroom.' },
      { speaker: 'Karl', text: 'I tell Marta the rules are temporary. She asks which rule says that. I cannot find one. What I have is a reassuring phrase printed above a list of names.' },
      { speaker: 'Ruth Stein', text: 'Do not turn me into a rumor to debate. I lost my job. Start there.' },
    ],
    facts: [{ text: 'The Reichstag Fire Decree of 28 February 1933 suspended basic protections. The civil-service law of 7 April excluded Jews and political opponents from many public positions. Nazi control of information worked alongside intimidation and violence.', sourceIds: ['early-persecution', 'propaganda'] }],
    sourceIds: ['early-persecution', 'propaganda'], reflection: 'Does a claim describe what happened, explain it, or merely tell you how to feel?',
    activity: { type: 'press', title: 'Read past the headline', instructions: 'Compare each claim with its evidence. “Unsupported” means the material does not establish it. This is source practice, not a test of victims’ experiences.', items: [
      { claim: 'The editor left voluntarily.', evidence: 'His desk is empty. No resignation, interview, or other account is available.', answer: 'unsupported', explanation: 'An absence establishes an absence, not the person’s reasons. The claim needs evidence.' },
      { claim: 'The civil-service restrictions were ordinary performance reviews.', evidence: 'The law excluded people on political and racial grounds.', answer: 'contradicted', explanation: 'The stated grounds contradict an explanation based only on performance.' },
      { claim: 'A newspaper’s continued publication proves that its writers are free.', evidence: 'The newspaper is printed; previous staff members have been removed and criticism is suppressed.', answer: 'contradicted', explanation: 'The existence of a publication does not establish freedom to report or criticize.' },
    ] },
    debrief: ['Karl can still choose the comforting interpretation. The evidence does not require him to do so.', 'The notebook keeps separate spaces for a claim, its source, and what remains unknown.'],
  },
  {
    id: 'new-uniforms', year: 1935, date: 'March–September 1935', act: 'between', title: 'New uniforms, closed doors', location: 'Germany · recruitment office and Jakob’s shop', kind: 'story',
    summary: 'The army offers Karl a place again. The state is removing the place of people he knows.',
    scenes: [
      { speaker: 'Narrator', text: 'Rearmament brings orders for wire, switches, and repairs. Karl attends reserve training. He is no longer the boy of 1918; younger recruits call him “old man,” and he discovers that he likes being useful.' },
      { speaker: 'Jakob Stein', text: 'You remember the trench. So do I. The law does not forget that I served. It decides that serving never mattered.' },
      { speaker: 'Karl', text: 'I nearly answer that it is only paperwork. Then I look at Jakob’s hand on the counter. The ink is paperwork. What it takes away is not.' },
    ],
    facts: [
      { text: 'Germany reintroduced conscription on 16 March 1935 in open violation of Versailles.', sourceIds: ['expansion'] },
      { text: 'The Nuremberg Laws announced on 15 September 1935 imposed racial exclusion, removed Jews’ citizenship rights, and prohibited marriages and sexual relationships between Jews and people classified as German or related blood.', sourceIds: ['nuremberg-laws'] },
    ],
    sourceIds: ['expansion', 'nuremberg-laws'], reflection: 'What does “only paperwork” allow someone to avoid seeing?',
    decision: { prompt: 'A contractor asks Karl to stop sending work to Jakob.', options: [
      { id: 'keep-trading', label: 'Keep trading with Jakob and say why.', consequence: 'Karl makes a visible objection. It protects neither family from the state, but it refuses this particular exclusion.', remember: 'rejectExclusion', value: true },
      { id: 'accept-contract', label: 'Accept the condition to keep the contract.', consequence: 'Karl keeps the work. Jakob loses an order and learns what Karl is willing to trade for security.', remember: 'rejectExclusion', value: false },
    ] },
    debrief: ['Karl’s benefit and Jakob’s exclusion happen in the same economy, on the same street. They cannot honestly be entered in unrelated ledgers.'],
  },
  {
    id: 'applause', year: 1936, date: '7 March 1936', act: 'between', title: 'The applause', location: 'Germany · workshop radio', kind: 'activity',
    summary: 'The radio needs a repair. Its message is much clearer than its signal.',
    scenes: [
      { speaker: 'Narrator', text: 'The workshop fills with customers listening to news from the Rhineland. Someone claps before the announcer finishes. Karl finds the loose connection, and the voice becomes clear.' },
      { speaker: 'Ernst', text: 'There. No one stopped it. He knew what he was doing.' },
      { speaker: 'Karl', text: 'I repeat the sentence at supper. Marta asks whether getting away with a decision proves it was right. I say that is not what I meant, although it is exactly what I meant.' },
    ],
    facts: [{ text: 'German forces entered the demilitarized Rhineland on 7 March 1936. Britain and France condemned the action but did not intervene militarily. German rearmament had begun covertly before Nazi rule and expanded greatly under it.', sourceIds: ['expansion'] }],
    sourceIds: ['expansion'], reflection: 'Is an action justified by the absence of immediate punishment?',
    activity: { type: 'signal', title: 'Restore the relay signal', instructions: 'Watch the numbered signal and repeat it using the three relay keys. This is an abstract memory puzzle, not historical radio procedure. Skip whenever you prefer.', pattern: [1, 2, 3, 2, 1] },
    debrief: ['The repaired radio says the same thing more clearly. Technical competence has not made its message true.', 'Karl has become good at fixing the apparatus and reluctant to examine what it carries.'],
  },
  {
    id: 'street-we-knew', year: 1938, date: '9–10 November 1938', act: 'between', title: 'The street we knew', location: 'Germany · Jakob’s shop', kind: 'story',
    summary: 'Broken windows, neighbors at their doors, and a request that cannot be mistaken for an argument.',
    scenes: [
      { speaker: 'Narrator', text: 'By morning the bookshop window is gone. Pages lie wet in the gutter. Jakob has been taken away; Ruth does not know where. Karl knows enough to stop calling this a misunderstanding.' },
      { speaker: 'Ruth Stein', text: 'I have somewhere to go tonight if I can reach it. I need to leave a parcel here until my cousin comes. Do not promise me everything. Tell me whether you will do that.' },
      { speaker: 'Karl', text: 'Across the street a man who watched the damage now complains about the glass. I hear how familiar his excuse sounds. He only means that he did not break the window himself.' },
    ],
    facts: [{ text: 'The November pogrom of 9–10 November 1938, often called Kristallnacht, was state-sponsored anti-Jewish violence. Synagogues, homes, and businesses were attacked; Jews were assaulted, murdered, and sent to concentration camps.', sourceIds: ['pogrom'] }],
    sourceIds: ['pogrom'], reflection: 'What is the difference between not attacking someone and helping them remain safe?',
    decision: { prompt: 'Ruth waits for an answer.', options: [
      { id: 'take-parcel', label: 'Keep the parcel and help Ruth reach her contact.', consequence: 'Ruth makes her own plan; Karl provides one part of it. Her later fate is not guaranteed by this help.', remember: 'shelterNeighbour', value: true },
      { id: 'close-door', label: 'Decline. Say the household cannot take the risk.', consequence: 'Ruth leaves with the parcel. Karl has seen the violence and chosen the protection of his own door.', remember: 'shelterNeighbour', value: false },
    ] },
    debrief: ['There is no puzzle to solve here and no score for the damage. The chapter records a decision about a person.', 'Karl will not be able to say, honestly, that the regime’s violence first became visible to him during the war.'],
  },
  {
    id: 'across-border', year: 1939, date: 'September 1939', act: 'advance', title: 'Across the border', location: 'Poland · fictional bridge approach', kind: 'combat',
    summary: 'At thirty-nine, Karl returns to uniform as a reserve signals soldier. This army is crossing someone else’s border.',
    scenes: [
      { speaker: 'Narrator', text: 'Karl’s task is to establish a relay beyond a bridge. The orders use technical words he understands. Around the road, families are carrying things that do not fit on carts.' },
      { speaker: 'Karl', text: 'Ernst says the campaign will be quick. I catch myself hoping speed will make it smaller. The woman at the gate asks when her son can come back. I do not have a word in either language that answers her.' },
      { speaker: 'Narrator', text: 'The opposing soldiers are defending Poland. They can threaten Karl in this encounter without becoming the moral villains of the campaign. Your local objective is the relay, not a verdict on the invasion.' },
    ],
    facts: [{ text: 'Germany invaded Poland on 1 September 1939, beginning WWII in Europe. Britain and France declared war on Germany on 3 September. The Soviet Union invaded eastern Poland on 17 September.', sourceIds: ['poland'] }],
    sourceIds: ['poland'], reflection: 'Does carrying out a limited task make its larger purpose irrelevant?',
    mission: { id: 'poland-bridge', terrain: 'village', mode: 'advance', seed: 193909, enemyCount: 6, artillery: 0.2, weather: 'clear', title: 'Establish the bridge relay', objective: 'Reach the signal position beyond the village. Watch lanes between buildings and use cover.', weapon: 'carbine' },
    debrief: ['The relay works. The report calls the movement successful. Karl can write those sentences accurately and still leave out almost everything that matters to the people who live here.', 'The campaign’s map advances. The civilian family does not return to its house because a mission card has changed color.'],
  },
  {
    id: 'easy-report', year: 1940, date: 'May–June 1940', act: 'advance', title: 'The easy report', location: 'France · fictional communications route', kind: 'combat',
    summary: 'Another road, another breakthrough. It becomes easy to confuse effectiveness with legitimacy.',
    scenes: [
      { speaker: 'Narrator', text: 'The column moves faster than the letters home. Karl keeps equipment working and receives praise for it. His notebook contains distances, cable lengths, and a list of lost tools. Fewer pages describe the people at the roadside.' },
      { speaker: 'Ernst', text: 'You worried in Poland. You worried before that. Yet here we are.' },
      { speaker: 'Karl', text: 'I want the argument to end, so I let the map answer for me. That evening I see a child carrying a birdcage with no bird inside. I write down the road number.' },
    ],
    facts: [{ text: 'Germany attacked France and the neutral Low Countries on 10 May 1940. France signed an armistice on 22 June. German military success produced occupation; it did not establish the justice of the invasion.', sourceIds: ['france'] }],
    sourceIds: ['france'], reflection: 'What disappears when a person records only the things they are asked to measure?',
    mission: { id: 'france-relay', terrain: 'village', mode: 'advance', seed: 194005, enemyCount: 7, artillery: 0.2, weather: 'clear', title: 'Reconnect the moving column', objective: 'Use the side lanes to reach the communications post. Breaking line of sight gives you room to reposition.', weapon: 'carbine' },
    debrief: ['Another completed assignment strengthens Karl’s belief that he is simply a useful technician.', 'He is useful to an army of occupation. The distinction is not something the equipment can decide for him.'],
  },
  {
    id: 'east', year: 1941, date: '22 June 1941', act: 'advance', title: 'East', location: 'Occupied Soviet territory · fictional forward position', kind: 'combat',
    summary: 'The border crossing is enormous. The language in the orders has become more revealing.',
    scenes: [
      { speaker: 'Narrator', text: 'The unit has moved east. Officers describe a different kind of enemy and a different kind of war. Karl hears permissions being smuggled into the language: people who can be treated differently, protections that need not apply.' },
      { speaker: 'Karl', text: 'In 1918 I wanted someone to explain what was happening. Now the explanations are everywhere. That is part of what frightens me.' },
      { speaker: 'Ernst', text: 'Keep the set working. We are not the people who make the policy.' },
    ],
    facts: [{ text: 'Operation Barbarossa began on 22 June 1941. Nazi Germany’s invasion pursued conquest and ideological goals. Occupation policy and mass shootings brought catastrophic suffering to Jews, Soviet civilians, and prisoners of war.', sourceIds: ['barbarossa'] }],
    sourceIds: ['barbarossa'], reflection: 'When an order removes protections from a whole category of people, what has already happened?',
    mission: { id: 'barbarossa-relay', terrain: 'forest', mode: 'advance', seed: 194106, enemyCount: 8, artillery: 0.28, weather: 'clear', title: 'Reach the forward signal post', objective: 'Move through the wooded approaches and reconnect the post. Cover blocks both movement and sight.', weapon: 'carbine' },
    debrief: ['The military advance is not the beginning of an innocent adventure that later goes wrong. The purposes and methods of this invasion are already criminal.', 'Karl’s question is becoming harder to dodge: what does his ordinary work enable?'],
  },
  {
    id: 'behind-arrow', year: 1941, date: 'Autumn 1941', act: 'east', title: 'Behind the arrow', location: 'Occupied Soviet territory · fictional supply office', kind: 'story',
    summary: 'A supply sheet, an order, and a witness describe the same place in incompatible language.',
    scenes: [
      { speaker: 'Narrator', text: 'Karl repairs a telephone at a depot. A requisition lists trucks, fuel, escorts, and a place name. A local woman asks whether he can find her brother, who was taken with a group of civilians. An army clerk tells her the office is closed.' },
      { speaker: 'Karl', text: 'I used to tell myself that other organizations did the terrible things. The trucks on this sheet are ours. The signature is an officer I greet every morning.' },
      { speaker: 'Zofia Nowak', text: 'You keep asking whether I am certain. I am certain of who was taken. If you do not know where they went, say that. Do not turn what I know into nothing.' },
    ],
    facts: [{ text: 'The Wehrmacht participated in Nazi crimes, including support for mass murder and responsibility for the deadly treatment of Soviet POWs. Complicity was not confined to a separate SS apparatus or to a few senior leaders.', sourceIds: ['wehrmacht'] }],
    sourceIds: ['wehrmacht'], reflection: 'What responsibility belongs to the person who supplies a process without watching its final act?',
    decision: { prompt: 'The clerk leaves Karl alone with the requisition.', options: [
      { id: 'copy-record', label: 'Copy names, dates, and the supply reference.', consequence: 'Karl preserves a fragment that could be checked against other evidence. Possessing it increases his risk; it does not stop the crimes.', remember: 'copyRecords', value: true },
      { id: 'refuse-support', label: 'Refuse the related repair assignment and state why.', consequence: 'The officer records the refusal and replaces Karl on that assignment. The objection is concrete, but the system continues.', remember: 'refuseOrder', value: true },
      { id: 'finish-repair', label: 'Finish the repair and leave without a record.', consequence: 'The work is completed. Karl can no longer plausibly confuse uncertainty about every detail with innocence about the purpose.', remember: 'refuseOrder', value: false },
    ] },
    debrief: ['The record is partial. The woman’s knowledge is partial. Neither limitation makes the violence imaginary.', 'Karl does not need complete knowledge of the Holocaust to recognize that the machinery he supports is harming civilians.'],
  },
  {
    id: 'no-short-war', year: 1941, date: 'December 1941', act: 'east', title: 'No short war', location: 'Eastern Front · fictional withdrawal route', kind: 'combat',
    summary: 'The weather changes. So do the arrows. Neither change alters what the invasion was for.',
    scenes: [
      { speaker: 'Karl', text: 'The cable sheath cracks when I bend it. My hands take longer to obey. A younger soldier asks whether the orders are still to hold. He asks me because I am older, as if age means I have an answer.' },
      { speaker: 'Narrator', text: 'The withdrawal route runs past houses stripped of supplies. The civilians who remain cannot withdraw with the army. Karl’s fear is real; it does not become the only fear in this landscape.' },
      { speaker: 'Ernst', text: 'Get them to the next line. Then we can talk about the rest.' },
    ],
    facts: [
      { text: 'The German advance failed to take Moscow. A Soviet counteroffensive began in December 1941. The war in the east continued for years.', sourceIds: ['barbarossa'] },
      { text: 'Germany declared war on the United States in December 1941. U.S. involvement against Germany therefore began long before the Normandy landings.', sourceIds: ['war-dates'] },
    ],
    sourceIds: ['barbarossa', 'war-dates'], reflection: 'How often can “later” be used before it becomes a decision?',
    mission: { id: 'winter-withdrawal', terrain: 'winter', mode: 'withdraw', seed: 194112, enemyCount: 8, artillery: 0.25, weather: 'snow', title: 'Find the withdrawal route', objective: 'Reach the fallback position through the snow. Keep moving between cover; do not wait to clear the whole map.', weapon: 'carbine' },
    debrief: ['Karl gets another chance to act. The existence of a chance does not make it easy, and its difficulty does not make it meaningless.', 'He writes to Marta: “I cannot keep saying I am only repairing wires.” It is the first honest sentence in several letters.'],
  },
  {
    id: 'what-staying-means', year: 1942, date: 'Spring 1942', act: 'east', title: 'What staying means', location: 'Occupied eastern Europe · fictional rear-area posting', kind: 'story',
    summary: 'A local contact offers a narrow route out. Karl must choose an action, not another interpretation.',
    scenes: [
      { speaker: 'Narrator', text: 'Months pass in repair stations and requisitioned rooms. Karl hears more accounts of shootings and deportations. He cannot verify every fate. He can verify that civilians disappear, that records conceal their treatment, and that his work keeps the system moving.' },
      { speaker: 'Zofia Nowak', text: 'I know someone who might hide you. You will do what she says, and you will not bring the patrol to her door. This is not your unit and you will not command it.' },
      { speaker: 'Karl', text: 'Leaving is dangerous. Staying is familiar. I have been using the first truth to avoid admitting the second.' },
    ],
    facts: [
      { text: 'Nazi occupation relied on confiscation, forced labor, deportation, and terror. Jews and other targeted people also made their own decisions to resist, hide, escape, document, and sustain life under extreme constraints.', sourceIds: ['occupation', 'holocaust'] },
      { text: 'Resistance to the regime took different forms. Desertion could bring severe punishment; neither resistance nor survival was guaranteed.', sourceIds: ['resistance', 'wehrmacht'] },
    ],
    sourceIds: ['occupation', 'resistance', 'wehrmacht', 'holocaust'], reflection: 'Is staying neutral when the institution you serve is carrying out crimes?',
    decision: { prompt: 'Zofia can arrange one meeting. The next chapter will follow your decision.', options: [
      { id: 'leave-now', label: 'Leave the unit and accept the contact’s conditions.', consequence: 'Karl becomes a deserter. The next mission is an escape from German patrols, followed by hiding in occupied territory—not instant acceptance by an Allied army.', remember: 'leaveEarly', value: true },
      { id: 'stay-for-now', label: 'Stay. Tell yourself you can do more from inside.', consequence: 'Karl remains in the army. He may preserve evidence and help individuals, but his continuing service remains part of the account.', remember: 'leaveEarly', value: false },
    ] },
    debrief: ['The campaign remembers whether Karl leaves here. The alternative routes do not make either history clean or painless.'],
  },
  {
    id: 'road-out', year: 1942, date: 'Late 1942', act: 'east', title: 'The road out', location: 'Eastern Front · fictional evacuation position', kind: 'combat',
    summary: 'Still in uniform, Karl is ordered to recover a wounded signals team from a failing position.',
    alternateLocation: 'Occupied eastern Europe · fictional escape route',
    alternateSummary: 'Karl has left his unit. Now he must reach a hiding place before a German patrol cuts off the lane.',
    scenes: [
      { speaker: 'Narrator', text: 'Karl has stayed. Now the unit needs him on a road under fire. He knows the injured men by name. Going back for them is a real act of care, and it does not settle the other question.' },
      { speaker: 'Karl', text: 'It is easier to be brave for people I know. I am beginning to understand how that can be true and still leave so much undone.' },
      { speaker: 'Narrator', text: 'Recover the isolated team and return. This local action is fictional and is not a claim that Karl served at Stalingrad.' },
    ],
    alternateScenes: [
      { speaker: 'Narrator', text: 'Karl leaves after the watch changes. He carries a little food, his notebook, and whatever records he chose to preserve. The people arranging his hiding place have their own lives at risk; they owe him neither trust nor admiration.' },
      { speaker: 'Zofia Nowak', text: 'The house with the damaged gate. Wait behind the wall. If the signal does not come, go back to the trees. Do not knock on every door because you are frightened.' },
      { speaker: 'Karl', text: 'For the first time, the patrol on the road is looking for me. I cannot pretend the feeling tells me what years of occupation have been like for the people guiding me.' },
    ],
    facts: [{ text: 'People opposing Nazi rule faced different risks and had different resources. A fictional deserter’s escape is one limited story, not a model of the experiences of persecuted civilians or organized resistance.', sourceIds: ['resistance', 'occupation'] }],
    sourceIds: ['resistance', 'occupation'], reflection: 'What changes when help is something you must ask for rather than order?',
    mission: { id: 'rear-road-rescue', terrain: 'ruins', mode: 'rescue', seed: 194210, enemyCount: 8, artillery: 0.28, weather: 'rain', title: 'Recover the isolated team', objective: 'Reach the wounded signals team and bring them to the withdrawal point. Survival is the objective, not a kill count.', weapon: 'carbine' },
    alternateMission: { id: 'deserter-road', terrain: 'forest', mode: 'escape', seed: 194211, enemyCount: 6, artillery: 0, weather: 'rain', title: 'Reach the hidden route', objective: 'Evade the German patrol and reach the contact point. Use trees and broken walls to break sight; fighting is not required.', weapon: 'carbine' },
    debrief: ['The team returns with Karl. Later, a report praises his reliability. He cannot decide whether the word reassures or condemns him.', 'An injury during the following months leads to treatment and reassignment. His journey west is administrative, not a moral departure.'],
    alternateDebrief: ['Karl reaches the contact. In this fictional branch, months of hiding and carefully arranged travel bring him into occupied Poland. He does not join an Allied army or acquire a clean identity.', 'A person who escaped the institution still has to describe what he did while he served it.'],
  },
  {
    id: 'missing-names', year: 1943, date: 'February–December 1943', act: 'east', title: 'The missing names', location: 'Germany, then occupied France · fictional postings', kind: 'story',
    summary: 'Treatment and transfer take Karl west. The names in the notebook travel with him.',
    alternateLocation: 'Occupied Poland · fictional hiding places',
    alternateSummary: 'Hiding lasts much longer than the escape. The news arrives in fragments; the notebook becomes harder to carry.',
    scenes: [
      { speaker: 'Narrator', text: 'Karl hears the news from Stalingrad while recovering from an injury. Later he is reassigned to communications work in France. At forty-three, he can no longer move like a recruit. The clerks change his address without asking what he has seen.' },
      { speaker: 'Marta Adler', text: 'Ruth’s letters stopped. I have asked the people whose names she left. Some do not answer; some are gone too. I will not invent a reassuring ending just because we need one.' },
      { speaker: 'Karl', text: 'I make three columns: what I witnessed, what someone told me, and what I do not know. The empty spaces no longer feel like permission to stop looking.' },
    ],
    alternateScenes: [
      { speaker: 'Narrator', text: 'A hayloft, a storeroom, a cellar. Karl survives by other people’s decisions. His escape does not grant him the right to question why someone refuses the next request.' },
      { speaker: 'Zofia Nowak', text: 'Write down how you know something. A date you saw is different from a date you guessed. We may need these pages when you are not here to explain them.' },
      { speaker: 'Karl', text: 'I hear that Stalingrad has fallen. It is possible to fear the next months and still know that this army must lose. I am finally able to say both things.' },
    ],
    facts: [
      { text: 'The surviving German forces at Stalingrad surrendered by early February 1943 after months of fighting. The defeat was a major psychological and military turning point.', sourceIds: ['stalingrad'] },
      { text: 'The Holocaust was the systematic persecution and murder of six million European Jews by Nazi Germany and its allies and collaborators. The regime also persecuted and murdered millions of other people. A soldier’s partial knowledge does not define the scale of the crime.', sourceIds: ['holocaust'] },
    ],
    sourceIds: ['stalingrad', 'holocaust'], reflection: 'How do you preserve an account honestly when some people can no longer correct it?',
    decision: { prompt: 'There is space for a second copy of the notebook in a parcel.', options: [
      { id: 'duplicate-ledger', label: 'Make a copy, separating witnessed facts from reports.', consequence: 'Another record can survive if Karl’s is lost. Unknown fates remain unknown.', remember: 'duplicateLedger', value: true },
      { id: 'one-copy', label: 'Keep only the original to reduce the immediate risk.', consequence: 'The record has fewer opportunities to survive. Karl’s caution is understandable, but the cost remains.', remember: 'duplicateLedger', value: false },
    ] },
    debrief: ['Karl arrives in occupied France with the same history he carried out of the east. A transfer has changed the landscape, not his responsibility.'],
    alternateDebrief: ['Karl remains in hiding in occupied Poland. His future depends on contacts and events he cannot control. This route will continue there; he is not silently transported to Normandy.'],
  },
  {
    id: 'second-shore', year: 1944, date: '6 June 1944', act: 'reckoning', title: 'The second shore', location: 'Normandy · fictional inland withdrawal route', kind: 'combat',
    summary: 'The Allied landings begin. Karl is forty-four, and the old language of certainty has run out.',
    alternateLocation: 'Occupied Poland · fictional courier route',
    alternateSummary: 'News of Normandy reaches a hiding place far to the east. Karl must move a packet before a local search closes the route.',
    scenes: [
      { speaker: 'Narrator', text: 'The first reports contradict each other. Parachutists, ships, missing lines, orders to hold roads that are already cut. Karl has heard this kind of confusion before. In 1918 he was a boy; today a boy in uniform is asking him what to do.' },
      { speaker: 'Karl', text: 'I tell him where the next wall is. It is the only answer I can give immediately. But I know the larger answer now, and knowing it without acting has become another kind of lie.' },
      { speaker: 'Claire Martin', text: 'There are wounded people in the house. Whatever your orders say, you will not turn it into a firing position.' },
    ],
    alternateScenes: [
      { speaker: 'Narrator', text: 'The news is of France: Allied troops have landed in Normandy. Karl is still in occupied Poland. Liberation is neither immediate nor something he can accomplish with a rifle.' },
      { speaker: 'Zofia Nowak', text: 'There will be a search along the road. Take the packet to the next place. If the route is watched, come back. The papers are not worth someone else’s arrest.' },
      { speaker: 'Karl', text: 'I used to carry orders across a map. Today I carry a record of what some of those orders did.' },
    ],
    facts: [
      { text: 'The Allied landings in Normandy began on 6 June 1944 as part of Operation Overlord. They were a multinational effort, including American, British, and Canadian forces.', sourceIds: ['normandy'] },
      { text: 'U.S. and British forces had landed in North Africa in November 1942 and Sicily in July 1943. D-Day was not the United States’ entry into the war against Germany.', sourceIds: ['war-dates'] },
    ],
    sourceIds: ['normandy', 'war-dates'], reflection: 'What does responsibility require once “I did not understand” is no longer available?',
    mission: { id: 'normandy-withdrawal', terrain: 'bocage', mode: 'withdraw', seed: 194406, enemyCount: 9, artillery: 0.36, weather: 'clear', title: 'Withdraw through the hedgerows', objective: 'Reach the fallback route beyond the hedgerows. Keep the squad moving and avoid exposed lanes.', weapon: 'carbine' },
    alternateMission: { id: 'eastern-courier', terrain: 'forest', mode: 'escape', seed: 194407, enemyCount: 7, artillery: 0, weather: 'clear', title: 'Move the packet', objective: 'Avoid German search patrols and carry the packet to the contact point. Breaking sight gives you another route.', weapon: 'carbine' },
    decision: { prompt: 'Claire identifies a possible route beyond the withdrawal. What will Karl do once his team is out?', options: [
      { id: 'leave-late', label: 'Then leave the unit and seek surrender with the records.', consequence: 'After the immediate withdrawal, Karl’s next route will lead away from German control and toward surrender. He will enter custody, not receive a hero’s welcome.', remember: 'leaveLate', value: true },
      { id: 'stay-late', label: 'Return to the unit despite what you know.', consequence: 'After the withdrawal, Karl will continue serving. Later defeat will not turn that decision into an involuntary one.', remember: 'leaveLate', value: false },
    ] },
    alternateDecision: { prompt: 'The contact asks permission to make another copy of the packet.', options: [
      { id: 'share-packet', label: 'Share it, with clear notes about what Karl witnessed.', consequence: 'The evidence is no longer Karl’s private possession. Others can question and corroborate it.', remember: 'trustLocalContact', value: true },
      { id: 'retain-packet', label: 'Keep it together until Karl can give an account himself.', consequence: 'Karl retains control of the packet and the risk of losing its only available account.', remember: 'trustLocalContact', value: false },
    ] },
    debrief: ['An Allied advance does not decide Karl’s next action for him. He must decide whether to keep resisting it.'],
    alternateDebrief: ['The route is crossed. The war around Karl continues. His choice to leave in 1942 has changed what he is doing in 1944, but cannot change what preceded it.'],
  },
  {
    id: 'different-order', year: 1944, date: 'Summer 1944', act: 'reckoning', title: 'A different order', location: 'France · fictional German retreat route', kind: 'combat',
    summary: 'Karl has remained with the army. A retreat can preserve lives while carrying the same obedience onward.',
    alternateLocation: 'Occupied Poland · fictional route toward the changing front',
    alternateSummary: 'Karl leaves a hiding place as the front approaches. He must reach a meeting point and prepare to surrender.',
    lateLocation: 'France · fictional route to Allied lines',
    lateSummary: 'Karl has left the unit. The last armed passage leads toward surrender, not victory.',
    scenes: [
      { speaker: 'Narrator', text: 'Karl has stayed again. The unit withdraws along a damaged road. Orders speak of another defensive line; the men speak of getting home. Neither conversation explains why they should keep fighting for this government.' },
      { speaker: 'Karl', text: 'I tell the younger men to stay low. I know their names. I still do not say the sentence that would take us out of this column.' },
      { speaker: 'Narrator', text: 'Reach the fallback position. In this route, Karl continues in uniform until the end of the war; the game will not rename that choice resistance.' },
    ],
    alternateScenes: [
      { speaker: 'Narrator', text: 'The eastern front is moving. Karl’s contacts tell him the hiding place cannot be used again. He has no claim to safe passage simply because he deserted. He will have to surrender and explain himself.' },
      { speaker: 'Zofia Nowak', text: 'Do not lead with the good thing you did. Start with your name, your unit, and when you were there. Let the pages be checked.' },
      { speaker: 'Karl', text: 'The gate is ahead. Beyond it is uncertainty. Behind me are decisions I can no longer describe as someone else’s.' },
    ],
    lateScenes: [
      { speaker: 'Narrator', text: 'Karl has left the unit. Claire’s directions avoid a checkpoint, not every danger. The Allied soldiers ahead do not know him. At the end of this route he must put the weapon down.' },
      { speaker: 'Claire Martin', text: 'Tell them what you brought. Tell them where it came from. Do not expect my name to be a certificate of who you are.' },
      { speaker: 'Karl', text: 'I thought leaving would make the past stop following me. Instead, it is the first time I have agreed to carry it somewhere it can be examined.' },
    ],
    facts: [{ text: 'German resistance was diverse and limited; opponents did not share one set of motives. Military participation in crimes and individual acts against the regime can both be part of an account. One does not erase the other.', sourceIds: ['resistance', 'wehrmacht'] }],
    sourceIds: ['resistance', 'wehrmacht'], reflection: 'What would an honest account include that a defense of yourself would omit?',
    mission: { id: 'continued-retreat', terrain: 'ruins', mode: 'withdraw', seed: 194408, enemyCount: 9, artillery: 0.3, weather: 'rain', title: 'Reach the next position', objective: 'Lead the remaining squad through the ruined approaches. Karl is still serving in this branch.', weapon: 'carbine' },
    alternateMission: { id: 'eastern-surrender', terrain: 'forest', mode: 'escape', seed: 194409, enemyCount: 6, artillery: 0.12, weather: 'clear', title: 'Reach the meeting point', objective: 'Move beyond the German patrol route to the marked contact. Surrender follows in the story after extraction.', weapon: 'carbine' },
    lateMission: { id: 'western-surrender', terrain: 'bocage', mode: 'escape', seed: 194410, enemyCount: 6, artillery: 0.12, weather: 'rain', title: 'Leave the patrol road', objective: 'Evade German patrols and reach the approach to Allied lines. At extraction Karl puts down his weapon and surrenders.', weapon: 'carbine' },
    debrief: ['Karl survives this withdrawal. Months of further service follow. In 1945, defeat finally ends the obedience he did not end himself.', 'The notebook remains an account of choices, including the choices to postpone making a different one.'],
    alternateDebrief: ['In this fictional branch, Karl reaches Soviet-held territory and enters custody. His desertion is a claim to be examined, not a guarantee of favorable treatment.', 'The game does not invent a judicial verdict or promise that preserving evidence purchases forgiveness.'],
    lateDebrief: ['Karl lays down his weapon before approaching the Allied position. He is searched, disarmed, and taken into custody. His records can now be questioned alongside his account.', 'Leaving in 1944 changes his last actions. It does not turn the years before them into resistance.'],
  },
  {
    id: 'what-you-say', year: 1945, date: '1945', act: 'reckoning', title: 'What you will say', location: 'Custody · a fictional account after the war', kind: 'ending',
    summary: 'The fighting has ended. A notebook lies open, and an account must begin somewhere.',
    scenes: [
      { speaker: 'Narrator', text: 'No single scene can close the lives touched by this war. Some people return. Some are displaced for years. Many never come back. Karl’s survival is not the center of that history, even though it has been the center of his attention.' },
      { speaker: 'Karl', text: 'I can list the things I was frightened of. I can list the things I was told. If I stop there, I will have left out the things I chose.' },
      { speaker: 'Marta’s remembered words', text: 'Keep the dates. Keep the names. Leave room for the people whose story you do not get to finish.' },
    ],
    facts: [
      { text: 'The war in Europe ended with Germany’s surrender in May 1945. Liberation did not restore the lives, families, communities, and homes destroyed by Nazi persecution and genocide.', sourceIds: ['war-dates', 'holocaust'] },
      { text: 'This campaign’s individual outcomes are fiction. The source archive provides an entry point to documented history, including perspectives that Karl’s narrow story cannot represent.', sourceIds: ['holocaust'] },
    ],
    sourceIds: ['war-dates', 'holocaust'], reflection: 'Which parts of the account would change if someone else were holding the notebook?',
    decision: { prompt: 'How does Karl give his account?', options: [
      { id: 'testify', label: 'Describe the service, the knowledge, the choices, and their limits.', consequence: 'Karl offers an account others can challenge and compare with records. Honesty begins an obligation; it does not complete one.', remember: 'testify', value: true },
      { id: 'self-protection', label: 'Describe the danger and keep the worst omissions to himself.', consequence: 'The surviving pages and other witnesses may tell a fuller story than Karl does. Protecting himself becomes another recorded choice.', remember: 'testify', value: false },
    ] },
    debrief: ['There is no score for becoming a good person. There is a record of what Karl encountered, what he chose, whom he helped, and when he stopped serving.', 'Read the record beside the sources. The question is not whether he eventually felt regret. It is what he did when another action was possible.'],
  },
];

// Objectives use the engine's generated route positions. All local actions are
// fictional tactical composites; no operation of persecution is a player task.
const missionDetails = {
  'wire-1918': {
    enemyLabel: 'British defenders',
    tasks: [
      { kind: 'reach', label: 'Reach the forward trench' },
      { kind: 'interact', label: 'Reconnect the field telephone', duration: 2.5 },
      { kind: 'extract', label: 'Reach the signals rally point' },
    ],
    completionText: 'The field telephone answers. The local relay is working.',
  },
  'amiens-runner': {
    enemyLabel: 'Allied infantry',
    tasks: [
      { kind: 'reach', label: 'Reach the ruined lane' },
      { kind: 'rescue', label: 'Help the wounded runner', duration: 3 },
      { kind: 'extract', label: 'Bring the runner to the fallback position' },
    ],
    completionText: 'The runner reaches the fallback position. The withdrawal continues.',
  },
  'last-morning': {
    enemyLabel: 'Allied infantry', ceasefireAt: 35,
    tasks: [
      { kind: 'reach', label: 'Find the orchard approach' },
      { kind: 'interact', label: 'Deliver the armistice message', duration: 2.5 },
      { kind: 'extract', label: 'Return to the fallback position' },
    ],
    completionText: 'The message is delivered. At eleven the weapons fall silent.',
  },
  'poland-bridge': {
    enemyLabel: 'Polish defenders',
    tasks: [
      { kind: 'reach', label: 'Reach the bridge approach' },
      { kind: 'interact', label: 'Connect the bridge relay', duration: 3 },
      { kind: 'extract', label: 'Rally the signals team' },
    ],
    completionText: 'The relay works. A successful assignment does not justify the invasion.',
  },
  'france-relay': {
    enemyLabel: 'French defenders',
    tasks: [
      { kind: 'reach', label: 'Reach the sheltered side lane' },
      { kind: 'interact', label: 'Repair the communications cable', duration: 3 },
      { kind: 'extract', label: 'Rejoin the moving column' },
    ],
    completionText: 'The column is connected again. The people beside its route remain under occupation.',
  },
  'barbarossa-relay': {
    enemyLabel: 'Soviet defenders',
    tasks: [
      { kind: 'reach', label: 'Move through the wooded approach' },
      { kind: 'interact', label: 'Connect the forward signal post', duration: 3 },
      { kind: 'extract', label: 'Regroup beyond the tree line' },
    ],
    completionText: 'The forward post is connected. The work serves a war of conquest.',
  },
  'winter-withdrawal': {
    enemyLabel: 'Soviet infantry',
    tasks: [
      { kind: 'reach', label: 'Reach the sheltered wall' },
      { kind: 'interact', label: 'Gather the scattered team', duration: 2.5 },
      { kind: 'extract', label: 'Find the winter fallback route' },
    ],
    completionText: 'Karl reaches the next position. Another chance to act remains.',
  },
  'rear-road-rescue': {
    enemyLabel: 'Soviet infantry',
    tasks: [
      { kind: 'reach', label: 'Reach the ruined outpost' },
      { kind: 'rescue', label: 'Recover the wounded operator', duration: 3 },
      { kind: 'extract', label: 'Return along the evacuation route' },
    ],
    completionText: 'The wounded operator is brought back. Karl remains in the army.',
  },
  'deserter-road': {
    enemyLabel: 'German patrols',
    tasks: [
      { kind: 'reach', label: 'Get beyond the patrol road' },
      { kind: 'interact', label: 'Wait for the contact’s signal', duration: 2.5 },
      { kind: 'extract', label: 'Enter the hidden lane' },
    ],
    completionText: 'Karl reaches a contact and a hiding place. This is an escape, not the end of the danger.',
  },
  'normandy-withdrawal': {
    enemyLabel: 'Allied infantry',
    tasks: [
      { kind: 'reach', label: 'Find the gap in the hedgerow' },
      { kind: 'rescue', label: 'Help the wounded signals soldier', duration: 3 },
      { kind: 'extract', label: 'Reach the inland fallback route' },
    ],
    completionText: 'The withdrawal is complete. Karl must decide whether to return to his unit.',
  },
  'eastern-courier': {
    enemyLabel: 'German search patrols',
    tasks: [
      { kind: 'reach', label: 'Cross the unobserved approach' },
      { kind: 'interact', label: 'Leave the packet with the contact', duration: 3 },
      { kind: 'extract', label: 'Leave by the sheltered route' },
    ],
    completionText: 'The packet has reached another pair of hands. Karl remains in occupied Poland.',
  },
  'continued-retreat': {
    enemyLabel: 'Allied infantry',
    tasks: [
      { kind: 'reach', label: 'Reach the next ruined wall' },
      { kind: 'rescue', label: 'Help a straggler rejoin the column', duration: 2.5 },
      { kind: 'extract', label: 'Reach the next German position' },
    ],
    completionText: 'Karl reaches his unit’s next position. He has continued serving.',
  },
  'eastern-surrender': {
    enemyLabel: 'German patrols',
    tasks: [
      { kind: 'reach', label: 'Find the forest-edge route' },
      { kind: 'interact', label: 'Signal the waiting contact', duration: 2.5 },
      { kind: 'extract', label: 'Reach the meeting point' },
    ],
    completionText: 'Beyond the route, Karl puts down his weapon. His account will be examined in custody.',
  },
  'western-surrender': {
    enemyLabel: 'German patrols',
    tasks: [
      { kind: 'reach', label: 'Leave the checkpoint road' },
      { kind: 'interact', label: 'Find Claire’s marked passage', duration: 2.5 },
      { kind: 'extract', label: 'Reach the approach to Allied lines' },
    ],
    completionText: 'Karl puts down his rifle and surrenders. His papers accompany him into custody.',
  },
};

for (const chapter of CHAPTERS) {
  for (const key of ['mission', 'alternateMission', 'lateMission']) {
    const mission = chapter[key];
    if (mission) { Object.assign(mission, missionDetails[mission.id] || {}); if (mission.mode === 'escape') mission.squadSize = 0; }
  }
}
