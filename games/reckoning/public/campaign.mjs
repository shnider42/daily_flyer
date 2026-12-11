// Historical facts are sourced. Karl, the supporting cast, dialogue, and missions are fiction.
// No source text or survivor testimony is presented as invented dialogue.
export const CAMPAIGN_META = {
  title: 'THE LONG RECKONING',
  version: '1.5.0-preview.2',
  subtitle: 'A soldier. Two wars. The decisions between them.',
  years: '1918–1945',
  protagonist: 'Karl Adler, born in 1900. A German recruit in 1918, an electrician between the wars, and a reserve signals soldier in 1939.',
  disclaimer: 'Historical fiction informed by museum and archival sources. Karl Adler and every supporting character, conversation, letter, local mission, and personal outcome are invented. They are not survivor testimony or a reconstruction of a real military biography. Historical record panels distinguish documented events from these fictional scenes. Military success does not justify aggression; late resistance does not erase complicity.',
  contentNote: 'War, antisemitism, persecution, civilian suffering, and the Holocaust. Combat includes blood and occasional severe blast injuries, with a Reduced casualty-detail setting. Educational activities can be skipped; reading is never timed.',
  sourceNote: 'Sources open the original institutions. Factual notes are paraphrases; fictional broadcasts are labeled and are not archival quotations.',
};

export const SOURCES = [
  { id: 'spring-1918', title: 'German Spring Offensive 1918', institution: 'National Records of Scotland', url: 'https://nrscotland.gov.uk/learning-and-events/first-world-war/german-spring-offensive-1918/' },
  { id: 'aisne-1918', title: 'Lance-Corporal Talbot Mohan: the Aisne offensive, May 1918', institution: 'National Army Museum', url: 'https://ww1.nam.ac.uk/stories/lance-corporal-talbot-mohan/' },
  { id: 'meuse-argonne', title: 'Final Allied offensive of World War I decided fate of Europe', institution: 'U.S. Army Center of Military History / Army News Service', url: 'https://www.army.mil/article/212491/final_allied_offensive_of_world_war_i_decided_fate_of_europe' },
  { id: 'us-entry', title: 'America Enters the Great War', institution: 'National Archives, United States', url: 'https://www.archives.gov/publications/prologue/2017/spring/wwi-america-enters' },
  { id: 'american-combat', title: 'Into the Fight, April–June 1918', institution: 'U.S. Army Center of Military History', url: 'https://history.army.mil/Publications/Publications-Catalog/Into-the-Fight/' },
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
    "id": "last-offensive",
    "year": 1918,
    "date": "April 1918",
    "act": "last-war",
    "title": "Under orders",
    "location": "Somme sector · a fictional German trench",
    "kind": "combat",
    "summary": "A long trench, too many men, and one voice trying to carry above the guns.",
    "scenes": [
      {
        "speaker": "Karl",
        "heading": "Someone else’s boots",
        "text": "The boots still have another man’s name inside. A runner squeezes past me. Then a stretcher. Then a box of cartridges. There is hardly room to turn, and everyone seems to know where he belongs except me.",
        "stage": "parapet",
        "cue": "distant-shell"
      },
      {
        "speaker": "Feldwebel Weber",
        "heading": "Listen for your name",
        "text": "Adler. Centre bay. British infantry are moving beyond the orchard; French troops have been reported on the right. Watch your section and stay down between shots. You move when I give the order.",
        "stage": "orders"
      },
      {
        "speaker": "Jakob Stein",
        "heading": "A face in the traffic",
        "text": "I am carrying messages along the trench. If you see me run, it does not mean you should follow. Listen to Weber. We will find each other when this is over.",
        "stage": "letter",
        "cue": "paper"
      },
      {
        "speaker": "Ernst",
        "heading": "The next bay",
        "text": "Over here, Adler. Remember to work the bolt. You have time to do it properly. It only feels as though you haven’t.",
        "stage": "parapet"
      },
      {
        "speaker": "Karl",
        "heading": "No view of the battle",
        "text": "I can see a strip of wet ground and the man beside me. Somewhere beyond it, headquarters has a map. Here, I wait for Weber to say my name again.",
        "stage": "map"
      }
    ],
    "facts": [
      {
        "text": "Germany launched its major spring offensives in March 1918. Fighting spread across the British and French fronts; German troops also had to defend the flanks of their advances. This local trench defense is fictional, not a reconstruction of a named Allied offensive.",
        "sourceIds": [
          "spring-1918"
        ]
      }
    ],
    "sourceIds": [
      "spring-1918"
    ],
    "reflection": "What can obedience tell you about the purpose of an order?",
    "mission": {
      "id": "wire-1918",
      "operation": "trench-defense",
      "terrain": "trench",
      "mode": "hold",
      "seed": 191804,
      "enemyCount": 18,
      "artillery": 0.23,
      "weather": "rain",
      "title": "Hold your place in the line",
      "objective": "You are a rifleman under Feldwebel Weber’s orders. Survive the attack, respond to his directions, and fall back when released. The other soldiers act independently; you do not command a squad yet.",
      "weapon": "rifle",
      "boltCycle": 1.35,
      "reloadTime": 3.6,
      "squadSize": 0,
      "commandRole": "rifleman",
      "npcCommander": "Feldwebel Weber",
      "enemyLabel": "British and French infantry",
      "completionText": "The local attack has been held off. Weber releases the surviving men to the support trench."
    },
    "debrief": [
      "Weber counts the men who reach the support trench. Karl waits until Jakob and Ernst answer before he remembers to answer for himself. The position has held. It has cost more than the word “held” can contain.",
      "Jakob gives him a dry envelope for his notebook. “Write what you saw,” he says. “Someone will tell you what it meant later.”"
    ],
    "presentation": {
      "setting": "trench",
      "motif": "A place in the line",
      "kicker": "April 1918 · No command of your own",
      "ambience": "trench"
    }
  },
  {
    "id": "through-mist",
    "year": 1918,
    "date": "27 May 1918",
    "act": "last-war",
    "title": "Across the wire",
    "location": "Aisne sector · a fictional assault near the Chemin des Dames",
    "kind": "combat",
    "summary": "Three names on separate orders. The same trench marked at the far end of each route.",
    "scenes": [
      {
        "speaker": "Narrator",
        "heading": "Before the signal",
        "text": "Weeks later, the battalion is moved south. Men wait shoulder to shoulder below the firestep. Beyond the parapet, broken wire and shell holes interrupt the route to the opposing trench.",
        "stage": "parapet",
        "cue": "distant-shell"
      },
      {
        "speaker": "Feldwebel Weber",
        "heading": "One objective, three approaches",
        "text": "Adler takes the centre approach. Stein, the left. Ernst, the right. Follow the men assigned to your route. When the forward trench is secured, report at the captured junction. Do not leave early. Wait for the whistle.",
        "stage": "orders",
        "cue": "paper"
      },
      {
        "speaker": "Jakob Stein",
        "heading": "A meeting place",
        "text": "The junction. If the sign is gone, look for the split timber beside the dugout. That is where we meet.",
        "stage": "map"
      },
      {
        "speaker": "Karl",
        "heading": "The space above us",
        "text": "I can see the whistle against Weber’s coat. Nobody looks at his face now. The waiting has become a thing with weight.",
        "stage": "whistle"
      }
    ],
    "facts": [
      {
        "text": "The German offensive on the Aisne began on 27 May 1918 against French and British positions along the Chemin des Dames. It gained substantial ground without producing a decisive end to the war. Karl’s routes, captured junction and comrades are invented.",
        "sourceIds": [
          "aisne-1918"
        ]
      }
    ],
    "sourceIds": [
      "aisne-1918"
    ],
    "reflection": "When you finally reach the place marked on the map, what has the map failed to record?",
    "mission": {
      "id": "amiens-runner",
      "operation": "trench-assault",
      "terrain": "trench",
      "mode": "advance",
      "seed": 191805,
      "enemyCount": 22,
      "artillery": 0.26,
      "weather": "clear",
      "title": "Reach the captured junction",
      "objective": "Wait for Weber’s whistle, advance with the soldiers on your approach, and help secure the enemy trench. Jakob and Ernst have separate assignments. Meet them at the junction after it is taken.",
      "weapon": "rifle",
      "boltCycle": 1.35,
      "reloadTime": 3.6,
      "squadSize": 0,
      "commandRole": "rifleman",
      "npcCommander": "Feldwebel Weber",
      "enemyLabel": "French and British defenders",
      "completionText": "The trench junction is secured. Karl, Jakob and Ernst finally arrive at the same position."
    },
    "debrief": [
      "Jakob is already at the split timber. Ernst arrives from the other end of the trench. For the first time that morning, the three men can speak without shouting across a distance.",
      "Someone changes a mark on a map. Karl looks at a cup left on the firestep and realizes that, an hour ago, another soldier was waiting here for orders of his own."
    ],
    "presentation": {
      "setting": "assault",
      "motif": "The whistle and the waiting",
      "kicker": "27 May 1918 · Separate assignments",
      "ambience": "assault"
    }
  },
  {
    "id": "until-eleven",
    "year": 1918,
    "date": "26 September 1918",
    "act": "last-war",
    "title": "Three names",
    "location": "Meuse–Argonne sector · a fictional village position",
    "kind": "combat",
    "summary": "Karl is given command of two men. The order is to hold a square while the company withdraws.",
    "scenes": [
      {
        "speaker": "Narrator",
        "heading": "A vacancy in the line",
        "text": "The summer gains are gone. Orders send the survivors east to another part of the front. In a damaged village, Weber unfolds a list with more names crossed out than Karl wants to count.",
        "stage": "map",
        "cue": "paper"
      },
      {
        "speaker": "Feldwebel Weber",
        "heading": "Acting section leader",
        "text": "The lieutenant has put you in charge, Adler. Stein and Ernst are with you. Hold the square until the company clears the road. Keep them together. When the withdrawal order comes, bring them back.",
        "stage": "orders"
      },
      {
        "speaker": "Ernst",
        "heading": "Across the square",
        "text": "Americans. Look at the men coming through the lane. We have been reading about them for a year. These are the first I have seen this close.",
        "stage": "window",
        "cue": "distant-shell"
      },
      {
        "speaker": "Karl",
        "heading": "The order in my hand",
        "text": "They do not look like the caricatures in the papers. They look tired, and careful, and alive. I fold the order so I can still see the three names written beneath it.",
        "stage": "letter"
      },
      {
        "speaker": "Jakob Stein",
        "heading": "What command means",
        "text": "Tell us where you need us, Karl. And tell us when it is time to go.",
        "stage": "orders"
      }
    ],
    "facts": [
      {
        "text": "The American First Army opened the Meuse–Argonne offensive on 26 September 1918 against extensive German defenses. It formed part of the wider Allied offensives that continued until the Armistice. The village defense and Karl’s acting command are fictional.",
        "sourceIds": [
          "meuse-argonne"
        ]
      },
      {
        "text": "The United States declared war on Germany on 6 April 1917. American forces had fought before September 1918. This chapter depicts Karl’s first personal encounter with them, not their arrival in the war.",
        "sourceIds": [
          "us-entry",
          "american-combat"
        ]
      },
      {
        "text": "The Armistice was signed early on 11 November 1918 and took effect at 11 a.m. The November scenes after this action are separated from the September battle by an explicit jump in time.",
        "sourceIds": [
          "armistice"
        ]
      }
    ],
    "sourceIds": [
      "meuse-argonne",
      "us-entry",
      "american-combat",
      "armistice"
    ],
    "reflection": "What are you responsible for once other people must follow your decisions?",
    "mission": {
      "id": "last-morning",
      "operation": "village-command",
      "terrain": "village",
      "mode": "hold",
      "seed": 191809,
      "enemyCount": 20,
      "artillery": 0.22,
      "weather": "clear",
      "title": "Hold the square, then bring them back",
      "objective": "You now command Jakob and Ernst. Hold the village position while the company withdraws, use Hold and Regroup to direct your squad, and leave together when Weber gives the fallback order.",
      "weapon": "rifle",
      "boltCycle": 1.35,
      "reloadTime": 3.6,
      "squadSize": 2,
      "commandRole": "acting squad leader",
      "npcCommander": "Feldwebel Weber",
      "companionNames": [
        "Jakob Stein",
        "Ernst"
      ],
      "enemyLabel": "American infantry",
      "completionText": "The squad reaches the fallback position. The Americans continue advancing; the war does not end with this local action."
    },
    "debrief": [
      "Karl brings the order back with the names still visible. He has held the square long enough for others to leave. He cannot make that achievement answer the question of what any of them are still fighting to obtain.",
      "The days after the square become weeks of retreat. Jakob and Ernst remain with Karl. He learns their silences as well as their voices; each new order leaves less room for an explanation."
    ],
    "presentation": {
      "setting": "village",
      "motif": "A command written in pencil",
      "kicker": "26 September 1918 · First command",
      "ambience": "village"
    },
    "aftermath": [
      {
        "speaker": "Feldwebel Weber",
        "heading": "A different order",
        "text": "Eleven o’clock. Pass it to the next position. No firing after eleven. Make sure they have heard you.",
        "stage": "orders",
        "cue": "paper",
        "date": "11 November 1918 · before 11:00",
        "location": "Western Front · a later fictional position",
        "setting": "trench",
        "ambience": "trench"
      },
      {
        "speaker": "Karl",
        "heading": "Eleven",
        "text": "For a moment the quiet feels like a fault in my hearing. Then a bird calls. Nobody cheers in our part of the trench. I put my hand on the rifle and leave it there.",
        "stage": "silence",
        "cue": "silence",
        "date": "11 November 1918 · 11:00",
        "location": "Western Front · a later fictional position",
        "setting": "trench",
        "ambience": "quiet"
      },
      {
        "speaker": "Jakob Stein",
        "heading": "An address to keep",
        "text": "My shop is only a room behind my uncle’s. Come anyway. Bring the notebook. I want us to remember the same war when people start explaining it to us.",
        "stage": "letter",
        "cue": "paper",
        "date": "November 1918 · the journey home",
        "location": "A railway platform · the journey home",
        "setting": "station",
        "ambience": "quiet"
      }
    ]
  },
  {
    "id": "terms",
    "year": 1919,
    "date": "28 June 1919",
    "act": "between",
    "title": "Terms of peace",
    "location": "Germany · Karl’s kitchen table",
    "kind": "story",
    "summary": "On the kitchen table: a treaty, a handbill, and the notebook Karl brought home.",
    "scenes": [
      {
        "speaker": "Narrator",
        "heading": "The things he brought back",
        "text": "Karl has found work as an apprentice electrician. His old equipment is in a box beneath the table. The notebook is beside Marta’s cup. A handbill has arrived with the newspaper.",
        "stage": "table",
        "cue": "paper"
      },
      {
        "speaker": "Karl",
        "heading": "An explanation that asks so little",
        "text": "The treaty’s restrictions make me angry. The handbill says we were betrayed at home. It gives the anger an address and asks me to forget the road out of that village.",
        "stage": "letter"
      },
      {
        "speaker": "Karl",
        "heading": "Three names, still in pencil",
        "text": "I open the September page. Jakob. Ernst. Adler. I remember the company withdrawing behind us. Nobody on that road believed we were an unbeaten army.",
        "stage": "ledger",
        "cue": "pencil"
      },
      {
        "speaker": "Marta Adler",
        "heading": "Keep the evidence",
        "text": "You can dislike the peace and still refuse a lie about the war. Jakob was there with you. What does their story make him?",
        "stage": "table"
      }
    ],
    "facts": [
      {
        "text": "The Treaty of Versailles was signed on 28 June 1919. It limited Germany’s army to 100,000 volunteers and restricted military equipment and deployment.",
        "sourceIds": [
          "military-timeline"
        ]
      },
      {
        "text": "The “stab-in-the-back” story falsely blamed internal enemies for defeat. German military leaders had themselves sought peace after recognizing that the war could not be won.",
        "sourceIds": [
          "military-timeline"
        ]
      }
    ],
    "sourceIds": [
      "military-timeline"
    ],
    "reflection": "Does an explanation become more credible because it protects your pride?",
    "decision": {
      "prompt": "Marta asks what should happen to the papers.",
      "options": [
        {
          "id": "keep-notebook",
          "label": "Keep the notebook and Jakob’s letters together.",
          "consequence": "The account written in 1918 stays available when later stories try to replace it.",
          "remember": "preserveLetters",
          "value": true
        },
        {
          "id": "close-box",
          "label": "Put the notebook away. Stop discussing the war.",
          "consequence": "Karl avoids an argument. The memories remain, but the household stops consulting them.",
          "remember": "preserveLetters",
          "value": false
        }
      ]
    },
    "debrief": [
      "Resentment is an emotion, not a historical explanation. The treaty does not make the choices of the following years inevitable."
    ],
    "presentation": {
      "setting": "kitchen",
      "motif": "Three accounts of the same defeat",
      "kicker": "28 June 1919 · At home",
      "ambience": "kitchen"
    }
  },
  {
    "id": "bread-and-wire",
    "year": 1923,
    "date": "Autumn 1923",
    "act": "between",
    "title": "Bread and copper wire",
    "location": "Germany · the Adler household",
    "kind": "activity",
    "summary": "Bread for today, coal for tonight, wire for tomorrow’s work. The money will not wait.",
    "scenes": [
      {
        "speaker": "Marta Adler",
        "heading": "Before the price changes",
        "text": "Buy the bread first. If there is coal, ask what they want for it. The repair customer will pay, but only if we bring the wire.",
        "stage": "table",
        "cue": "paper"
      },
      {
        "speaker": "Karl",
        "heading": "A bundle instead of a wage",
        "text": "I carry my pay home in paper. By the time I reach the kitchen, Marta has crossed out the figures she wrote at noon.",
        "stage": "ledger",
        "cue": "pencil"
      },
      {
        "speaker": "Karl",
        "heading": "The ledger from Jakob’s shop",
        "text": "Jakob trades a bound ledger for an electrical repair. Inside the cover are two lists: people who owe him money, and people he will not charge.",
        "stage": "letter"
      },
      {
        "speaker": "Narrator",
        "heading": "One errand",
        "text": "Choose supplies with six abstract tokens. These are not historical prices, and there is no perfect answer hidden in the exercise. You can skip it and continue.",
        "stage": "table"
      }
    ],
    "facts": [
      {
        "text": "Germany’s inflation became extreme in 1923, destroying much of the value of ordinary savings and wages. This crisis was distinct from the Great Depression that began in 1929.",
        "sourceIds": [
          "inflation",
          "weimar"
        ]
      }
    ],
    "sourceIds": [
      "inflation",
      "weimar"
    ],
    "reflection": "Who benefits when a complicated crisis is given one convenient scapegoat?",
    "activity": {
      "type": "ration",
      "title": "One household errand",
      "instructions": "Choose supplies within six tokens. The tokens are a game abstraction, not real prices. You may continue with any affordable selection or skip the activity.",
      "budget": 6,
      "items": [
        {
          "id": "bread",
          "label": "Bread for the table",
          "cost": 2
        },
        {
          "id": "coal",
          "label": "Coal for the stove",
          "cost": 3
        },
        {
          "id": "wire",
          "label": "Wire for a paid repair",
          "cost": 2
        },
        {
          "id": "postage",
          "label": "Postage to relatives",
          "cost": 1
        }
      ]
    },
    "debrief": [
      "The household carries on. Practical skill, neighbors, work, and compromise matter more today than a speech.",
      "The activity models a difficult choice, not the full economics of hyperinflation. Nothing about scarcity makes persecution a solution."
    ],
    "presentation": {
      "setting": "kitchen",
      "motif": "The household ledger",
      "kicker": "Autumn 1923 · An ordinary errand",
      "ambience": "kitchen"
    }
  },
  {
    "id": "years-between",
    "year": 1932,
    "date": "1924–1932",
    "act": "between",
    "title": "The years between",
    "location": "Germany · workshop and street",
    "kind": "activity",
    "summary": "A lit workshop window. Then fewer customers. Then the table where old comrades meet.",
    "activity": {
      "type": "neighborhood",
      "title": "Lights in the windows",
      "instructions": "Walk a fictional district in 1926 and return in 1930. Take a repair call from Karl’s workshop, visit the customer, restore a table lamp, and bring the job back to the ledger. An interruption may pass quietly. The later visit brings a changed appointment. Your response to Ernst in 1932 remains separate below."
    },
    "scenes": [
      {
        "speaker": "Karl",
        "heading": "1926 · Open until late",
        "text": "For a while, work is regular. We rent a workshop. In the evening I leave the lamp burning above the bench because I can afford to finish tomorrow.",
        "stage": "window",
        "cue": "workshop"
      },
      {
        "speaker": "Narrator",
        "heading": "1930 · No new orders",
        "text": "Customers put off repairs. The spaces between entries in the ledger grow longer. The street outside becomes louder.",
        "stage": "ledger",
        "cue": "pencil"
      },
      {
        "speaker": "Ernst",
        "heading": "1932 · The veterans’ table",
        "text": "We need somebody who will get things moving. Work. Respect. A government that can make a decision.",
        "stage": "table"
      },
      {
        "speaker": "Karl",
        "heading": "The part I let pass",
        "text": "When Ernst starts naming the people he thinks should be excluded, I ask about something else. I go home telling myself that I disagreed.",
        "stage": "street"
      },
      {
        "speaker": "Marta Adler",
        "heading": "The same speech",
        "text": "You hear the promise because it concerns you. Ruth hears the threat because it concerns her. They are in the same speech.",
        "stage": "window"
      }
    ],
    "facts": [
      {
        "text": "Weimar Germany experienced a period of relative stabilization in the mid-1920s before the Depression. Nazi gains also depended on propaganda, political violence, conservative political deals, and choices by institutions and individuals.",
        "sourceIds": [
          "weimar",
          "rise"
        ]
      }
    ],
    "sourceIds": [
      "weimar",
      "rise"
    ],
    "reflection": "Can you accept the part of a movement that benefits you without helping the rest?",
    "decision": {
      "prompt": "Ernst asks Karl to repeat a story he heard at the meeting.",
      "options": [
        {
          "id": "check-story",
          "label": "Ask where it came from before repeating it.",
          "consequence": "Karl begins keeping claims and evidence on separate pages of the ledger.",
          "remember": "verifyNews",
          "value": true
        },
        {
          "id": "let-pass",
          "label": "Let it pass. Avoid an argument with an old comrade.",
          "consequence": "The room treats Karl’s silence as agreement. He has made his own evening easier.",
          "remember": "verifyNews",
          "value": false
        }
      ]
    },
    "debrief": [
      "The next change does not arrive as an inevitable final scene. People make decisions, institutions give way, and chances to resist narrow."
    ],
    "presentation": {
      "setting": "workshop",
      "motif": "Years measured in work orders",
      "kicker": "1924–1932 · Work returns, then recedes",
      "ambience": "workshop"
    }
  },
  {
    "id": "appointment",
    "year": 1933,
    "date": "30 January 1933",
    "act": "between",
    "title": "The appointment",
    "location": "Germany · outside the workshop",
    "kind": "story",
    "summary": "A voice from the radio promises renewal. Ruth arrives carrying her employment papers.",
    "scenes": [
      {
        "speaker": "Fictional radio summary",
        "heading": "A promise through the speaker",
        "text": "The announcer presents the new government as an end to paralysis and a beginning of national renewal. This is an invented summary of the message’s appeal, not an archival broadcast.",
        "stage": "radio",
        "cue": "radio"
      },
      {
        "speaker": "Karl",
        "heading": "What I want to hear",
        "text": "I want the work orders to come back. I want Marta to stop counting coins. For a few minutes, wanting those things feels the same as believing the announcer.",
        "stage": "ledger"
      },
      {
        "speaker": "Ruth Stein",
        "heading": "At the workshop door",
        "text": "My pupils asked whether I would still be their teacher. Children do not invent that question by themselves. Please do not tell me to wait and see.",
        "stage": "window",
        "cue": "door"
      },
      {
        "speaker": "Ruth Stein",
        "heading": "A small request",
        "text": "Will you keep a copy of these papers? Somewhere outside the school. I would rather ask while it is still a small request.",
        "stage": "letter",
        "cue": "paper"
      }
    ],
    "facts": [
      {
        "text": "President Paul von Hindenburg appointed Hitler chancellor on 30 January 1933. Hitler was not directly elected dictator. Nazi leaders used their position, terror, and the dismantling of legal protections to establish dictatorship.",
        "sourceIds": [
          "rise"
        ]
      }
    ],
    "sourceIds": [
      "rise"
    ],
    "reflection": "What is the difference between hoping a government succeeds and trusting what it says?",
    "decision": {
      "prompt": "Ruth asks Karl to keep a copy of her employment papers.",
      "options": [
        {
          "id": "keep-papers",
          "label": "Make a copy and keep it at the workshop.",
          "consequence": "Ruth chooses what to share. Karl agrees to preserve a record outside her workplace.",
          "remember": "helpCoworker",
          "value": true
        },
        {
          "id": "decline-papers",
          "label": "Say that official papers are best left with officials.",
          "consequence": "Ruth takes the papers elsewhere. Karl has declined a small request before it became a large risk.",
          "remember": "helpCoworker",
          "value": false
        }
      ]
    },
    "debrief": [
      "The scene ends without a revelation. Karl already has the information that someone he knows is afraid; deciding it matters is the next step."
    ],
    "presentation": {
      "setting": "radio",
      "motif": "A voice and a knock at the door",
      "kicker": "30 January 1933 · The new chancellor",
      "ambience": "radio"
    }
  },
  {
    "id": "empty-desk",
    "year": 1933,
    "date": "February–April 1933",
    "act": "between",
    "title": "The empty desk",
    "location": "Germany · a school and a newspaper office",
    "kind": "activity",
    "summary": "The newspaper is still printed. The editor’s desk is empty. Ruth’s classroom has a new teacher.",
    "scenes": [
      {
        "speaker": "Narrator",
        "heading": "A cancelled repair",
        "text": "The newspaper office cancels Karl’s call. Through the window, he sees that the editor’s desk has been cleared. Tomorrow’s edition promises a return to normality.",
        "stage": "window",
        "cue": "paper"
      },
      {
        "speaker": "Karl",
        "heading": "Temporary",
        "text": "I tell Marta that the rules are temporary. She asks which rule says that. I look again at the page. The word is mine, not the newspaper’s.",
        "stage": "letter"
      },
      {
        "speaker": "Ruth Stein",
        "heading": "Start with what happened",
        "text": "Another teacher has my classroom. Do not turn me into a rumor to debate. I lost my job. Start there.",
        "stage": "street",
        "cue": "silence"
      },
      {
        "speaker": "Narrator",
        "heading": "A claim beside its evidence",
        "text": "Compare what each statement claims with what the record actually establishes. Ruth’s experience is not a puzzle to disprove. The exercise concerns the explanations used to hide it.",
        "stage": "ledger",
        "cue": "pencil"
      }
    ],
    "facts": [
      {
        "text": "The Reichstag Fire Decree of 28 February 1933 suspended basic protections. The civil-service law of 7 April excluded Jews and political opponents from many public positions. Nazi control of information worked alongside intimidation and violence.",
        "sourceIds": [
          "early-persecution",
          "propaganda"
        ]
      }
    ],
    "sourceIds": [
      "early-persecution",
      "propaganda"
    ],
    "reflection": "Does a claim describe what happened, explain it, or merely tell you how to feel?",
    "activity": {
      "type": "press",
      "title": "Read past the headline",
      "instructions": "Compare each claim with its evidence. “Unsupported” means the material does not establish it. This is source practice, not a test of victims’ experiences.",
      "items": [
        {
          "claim": "The editor left voluntarily.",
          "evidence": "His desk is empty. No resignation, interview, or other account is available.",
          "answer": "unsupported",
          "explanation": "An absence establishes an absence, not the person’s reasons. The claim needs evidence."
        },
        {
          "claim": "The civil-service restrictions were ordinary performance reviews.",
          "evidence": "The law excluded people on political and racial grounds.",
          "answer": "contradicted",
          "explanation": "The stated grounds contradict an explanation based only on performance."
        },
        {
          "claim": "A newspaper’s continued publication proves that its writers are free.",
          "evidence": "The newspaper is printed; previous staff members have been removed and criticism is suppressed.",
          "answer": "contradicted",
          "explanation": "The existence of a publication does not establish freedom to report or criticize."
        }
      ]
    },
    "debrief": [
      "Karl can still choose the comforting interpretation. The evidence does not require him to do so.",
      "The notebook keeps separate spaces for a claim, its source, and what remains unknown."
    ],
    "presentation": {
      "setting": "street",
      "motif": "An absence beneath the headline",
      "kicker": "February–April 1933 · Ordinary notices",
      "ambience": "street"
    }
  },
  {
    "id": "new-uniforms",
    "year": 1935,
    "date": "March–September 1935",
    "act": "between",
    "title": "New uniforms, closed doors",
    "location": "Germany · recruitment office and Jakob’s shop",
    "kind": "story",
    "summary": "A training notice arrives at the workshop. Another notice closes a door to Jakob.",
    "scenes": [
      {
        "speaker": "Karl",
        "heading": "March · Useful again",
        "text": "Orders come in for wire and switches. At reserve training the younger men call me old man. I laugh. I had forgotten how much I liked being needed.",
        "stage": "orders",
        "cue": "paper"
      },
      {
        "speaker": "Narrator",
        "heading": "September · Across the counter",
        "text": "Jakob lays a notice beside the accounts. Outside his shop, people walk past the window without stopping.",
        "stage": "shop"
      },
      {
        "speaker": "Jakob Stein",
        "heading": "The years we served",
        "text": "You remember the trench. So do I. The law does not forget that I served. It decides that serving never mattered.",
        "stage": "letter"
      },
      {
        "speaker": "Karl",
        "heading": "Only paperwork",
        "text": "I nearly say it is only paperwork. Then I see Jakob’s hand on the counter, holding the page still while I find a different answer.",
        "stage": "table",
        "cue": "silence"
      }
    ],
    "facts": [
      {
        "text": "Germany reintroduced conscription on 16 March 1935 in open violation of Versailles.",
        "sourceIds": [
          "expansion"
        ]
      },
      {
        "text": "The Nuremberg Laws announced on 15 September 1935 imposed racial exclusion, removed Jews’ citizenship rights, and prohibited marriages and sexual relationships between Jews and people classified as German or related blood.",
        "sourceIds": [
          "nuremberg-laws"
        ]
      }
    ],
    "sourceIds": [
      "expansion",
      "nuremberg-laws"
    ],
    "reflection": "What does “only paperwork” allow someone to avoid seeing?",
    "decision": {
      "prompt": "A contractor asks Karl to stop sending work to Jakob.",
      "options": [
        {
          "id": "keep-trading",
          "label": "Keep trading with Jakob and say why.",
          "consequence": "Karl makes a visible objection. It protects neither family from the state, but it refuses this particular exclusion.",
          "remember": "rejectExclusion",
          "value": true
        },
        {
          "id": "accept-contract",
          "label": "Accept the condition to keep the contract.",
          "consequence": "Karl keeps the work. Jakob loses an order and learns what Karl is willing to trade for security.",
          "remember": "rejectExclusion",
          "value": false
        }
      ]
    },
    "debrief": [
      "Karl’s benefit and Jakob’s exclusion happen in the same economy, on the same street. They cannot honestly be entered in unrelated ledgers."
    ],
    "presentation": {
      "setting": "bookshop",
      "motif": "Two notices on one street",
      "kicker": "March–September 1935 · Return to uniform",
      "ambience": "bookshop"
    }
  },
  {
    "id": "applause",
    "year": 1936,
    "date": "7 March 1936",
    "act": "between",
    "title": "The applause",
    "location": "Germany · workshop radio",
    "kind": "activity",
    "summary": "Karl fixes a loose connection. The room hears the message clearly and begins to applaud.",
    "scenes": [
      {
        "speaker": "Narrator",
        "heading": "A room around a radio",
        "text": "Customers gather around the set for news from the Rhineland. A loose connection breaks the announcer into fragments. Karl takes the back off the cabinet.",
        "stage": "radio",
        "cue": "radio"
      },
      {
        "speaker": "Karl",
        "heading": "The contact holds",
        "text": "The wire seats properly. The voice becomes clear. Someone begins clapping before the sentence has ended.",
        "stage": "radio",
        "cue": "workshop"
      },
      {
        "speaker": "Ernst",
        "heading": "Nobody stopped it",
        "text": "There. No one stopped it. He knew what he was doing.",
        "stage": "window"
      },
      {
        "speaker": "Marta Adler",
        "heading": "At supper",
        "text": "Getting away with a decision does not tell us whether it was right. What did you mean when you repeated that sentence?",
        "stage": "table",
        "cue": "silence"
      }
    ],
    "facts": [
      {
        "text": "German forces entered the demilitarized Rhineland on 7 March 1936. Britain and France condemned the action but did not intervene militarily. German rearmament had begun covertly before Nazi rule and expanded greatly under it.",
        "sourceIds": [
          "expansion"
        ]
      }
    ],
    "sourceIds": [
      "expansion"
    ],
    "reflection": "Is an action justified by the absence of immediate punishment?",
    "activity": {
      "type": "signal",
      "title": "Restore the relay signal",
      "instructions": "Watch the numbered signal and repeat it using the three relay keys. This is an abstract memory puzzle, not historical radio procedure. Skip whenever you prefer.",
      "pattern": [
        1,
        2,
        3,
        2,
        1
      ]
    },
    "debrief": [
      "The repaired radio says the same thing more clearly. Technical competence has not made its message true.",
      "Karl has become good at fixing the apparatus and reluctant to examine what it carries."
    ],
    "presentation": {
      "setting": "radio",
      "motif": "The apparatus works",
      "kicker": "7 March 1936 · Workshop broadcast",
      "ambience": "radio"
    }
  },
  {
    "id": "street-we-knew",
    "year": 1938,
    "date": "9–10 November 1938",
    "act": "between",
    "title": "The street we knew",
    "location": "Germany · Jakob’s shop",
    "kind": "story",
    "summary": "The bookshop window is gone. Ruth asks for a concrete answer, tonight.",
    "scenes": [
      {
        "speaker": "Narrator",
        "heading": "The morning after",
        "text": "Pages lie wet in the gutter. Jakob has been taken away. Ruth does not know where. The street is familiar enough that Karl knows what is missing from every window.",
        "stage": "shop",
        "cue": "silence"
      },
      {
        "speaker": "Ruth Stein",
        "heading": "Somewhere to go",
        "text": "I have somewhere to stay tonight if I can reach it. My cousin will collect this parcel later. Can I leave it here?",
        "stage": "letter",
        "cue": "paper"
      },
      {
        "speaker": "Karl",
        "heading": "Across the street",
        "text": "A man who watched the damage complains about the glass. I know the excuse forming in his mouth. He did not break the window himself.",
        "stage": "street"
      },
      {
        "speaker": "Ruth Stein",
        "heading": "An answer",
        "text": "Do not promise me everything. Tell me whether you will do this.",
        "stage": "window"
      }
    ],
    "facts": [
      {
        "text": "The November pogrom of 9–10 November 1938, often called Kristallnacht, was state-sponsored anti-Jewish violence. Synagogues, homes, and businesses were attacked; Jews were assaulted, murdered, and sent to concentration camps.",
        "sourceIds": [
          "pogrom"
        ]
      }
    ],
    "sourceIds": [
      "pogrom"
    ],
    "reflection": "What is the difference between not attacking someone and helping them remain safe?",
    "decision": {
      "prompt": "Ruth waits for an answer.",
      "options": [
        {
          "id": "take-parcel",
          "label": "Keep the parcel and help Ruth reach her contact.",
          "consequence": "Ruth makes her own plan; Karl provides one part of it. Her later fate is not guaranteed by this help.",
          "remember": "shelterNeighbour",
          "value": true
        },
        {
          "id": "close-door",
          "label": "Decline. Say the household cannot take the risk.",
          "consequence": "Ruth leaves with the parcel. Karl has seen the violence and chosen the protection of his own door.",
          "remember": "shelterNeighbour",
          "value": false
        }
      ]
    },
    "debrief": [
      "There is no puzzle to solve here and no score for the damage. The chapter records a decision about a person.",
      "Karl will not be able to say, honestly, that the regime’s violence first became visible to him during the war."
    ],
    "presentation": {
      "setting": "bookshop",
      "motif": "The parcel at the door",
      "kicker": "9–10 November 1938 · After the violence",
      "ambience": "quiet"
    }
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
    mission: { id: 'poland-bridge', terrain: 'village', mode: 'advance', seed: 193909, enemyCount: 6, artillery: 0.2, weather: 'clear', title: 'Establish the bridge relay', objective: 'Reach the signal position beyond the village. Watch lanes between buildings and use cover.', weapon: 'kar98k' },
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
    mission: { id: 'france-relay', terrain: 'village', mode: 'advance', seed: 194005, enemyCount: 7, artillery: 0.2, weather: 'clear', title: 'Reconnect the moving column', objective: 'Use the side lanes to reach the communications post. Breaking line of sight gives you room to reposition.', weapon: 'kar98k' },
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
    mission: { id: 'barbarossa-relay', terrain: 'forest', mode: 'advance', seed: 194106, enemyCount: 8, artillery: 0.28, weather: 'clear', title: 'Reach the forward signal post', objective: 'Move through the wooded approaches and reconnect the post. Cover blocks both movement and sight.', weapon: 'mp40' },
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
    mission: { id: 'winter-withdrawal', terrain: 'winter', mode: 'withdraw', seed: 194112, enemyCount: 8, artillery: 0.25, weather: 'snow', title: 'Find the withdrawal route', objective: 'Reach the fallback position through the snow. Keep moving between cover; do not wait to clear the whole map.', weapon: 'kar98k' },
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
    mission: { id: 'rear-road-rescue', terrain: 'ruins', mode: 'rescue', seed: 194210, enemyCount: 8, artillery: 0.28, weather: 'rain', title: 'Recover the isolated team', objective: 'Reach the wounded signals team and bring them to the withdrawal point. Survival is the objective, not a kill count.', weapon: 'mp40' },
    alternateMission: { id: 'deserter-road', terrain: 'forest', mode: 'escape', seed: 194211, enemyCount: 6, artillery: 0, weather: 'rain', title: 'Reach the hidden route', objective: 'Evade the German patrol and reach the contact point. Use trees and broken walls to break sight; fighting is not required.', weapon: 'kar98k' },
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
    mission: { id: 'normandy-withdrawal', terrain: 'bocage', mode: 'withdraw', seed: 194406, enemyCount: 9, artillery: 0.36, weather: 'clear', title: 'Withdraw through the hedgerows', objective: 'Reach the fallback route beyond the hedgerows. Keep the squad moving and avoid exposed lanes.', weapon: 'g43' },
    alternateMission: { id: 'eastern-courier', terrain: 'forest', mode: 'escape', seed: 194407, enemyCount: 7, artillery: 0, weather: 'clear', title: 'Move the packet', objective: 'Avoid German search patrols and carry the packet to the contact point. Breaking sight gives you another route.', weapon: 'kar98k' },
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
    mission: { id: 'continued-retreat', terrain: 'ruins', mode: 'withdraw', seed: 194408, enemyCount: 9, artillery: 0.3, weather: 'rain', title: 'Reach the next position', objective: 'Lead the remaining squad through the ruined approaches. Karl is still serving in this branch.', weapon: 'mp40' },
    alternateMission: { id: 'eastern-surrender', terrain: 'forest', mode: 'escape', seed: 194409, enemyCount: 6, artillery: 0.12, weather: 'clear', title: 'Reach the meeting point', objective: 'Move beyond the German patrol route to the marked contact. Surrender follows in the story after extraction.', weapon: 'kar98k' },
    lateMission: { id: 'western-surrender', terrain: 'bocage', mode: 'escape', seed: 194410, enemyCount: 6, artillery: 0.12, weather: 'rain', title: 'Leave the patrol road', objective: 'Evade German patrols and reach the approach to Allied lines. At extraction Karl puts down his weapon and surrenders.', weapon: 'kar98k' },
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
