# Side A catalog notes

Catalog researched and checked on December 9, 2026.

## Scope

`public/catalog.json` contains 47 songs and 47 original multiple-choice questions, centered on the artists supplied for this gift. It is a starter selection from those artists, not a claim that every track has been individually confirmed as a personal favorite.

| Artist | Songs |
| --- | ---: |
| Bread | 5 |
| Aerosmith | 5 |
| Three Dog Night | 4 |
| James Brown | 5 |
| James Taylor | 4 |
| Eagles | 5 |
| Elton John | 5 |
| Billy Joel | 4 |
| Rod Stewart | 4 |
| Thin Lizzy | 1 |
| The Rolling Stones | 5 |
| **Total** | **47** |

The selected recordings span 1964–1984. Familiar songs by the requested artists take priority over filling every calendar year. Thin Lizzy’s “The Boys Are Back in Town” is included as the requested song.

## Data contract

Each record supplies `id`, `title`, `artist`, `year`, `era`, `genre`, `question`, four `options`, zero-based `answerIndex`, `explanation`, `memoryPrompt`, `sources`, `youtubeId`, and `listenUrl`. Records with a useful release distinction also supply `yearNote`.

Every `youtubeId` is an observed, verified public video ID. Every `listenUrl` is the corresponding YouTube watch URL, allowing a direct listening alternative if an embedded player has trouble. Source links belong to the answer explanation, and are separate from playback links.

Questions cover writers, collaborators, recording places, instruments, chart milestones, albums, and a release year. They do not ask for the title or performer that a visible official player already displays. Memory prompts are invitations; they do not assert that a particular event happened in the listener’s life.

## Years and versions

The year normally identifies the original release of the selected artist’s recording, including an album release that preceded a single. The upload date, compilation release date, and remaster date are not substituted for the original year.

The material distinctions are recorded in `yearNote`:

- Bread’s “Baby I’m-a Want You”: 1971 single, followed by the 1972 album.
- Aerosmith’s “Walk This Way”: original 1975 recording; the question mentions the later 1986 Run-DMC collaboration. “Back in the Saddle” uses the 1976 album year, before its 1977 single.
- Three Dog Night’s “One”: explicitly uses the 1969 hit-single year. The official band’s album page and the selected Universal recording metadata both use 1969; the note acknowledges the earlier debut album. “Joy to the World” uses the November 1970 album appearance, before the 1971 hit single.
- James Brown’s “I Got You”: the familiar 1965 hit recording, distinguished from an earlier version. “Papa’s Got a Brand New Bag” plays Part 1.
- James Taylor’s “Carolina in My Mind”: the original Apple recording from 1968, provided in a later remaster. This is not the different 1976 Greatest Hits recording. “How Sweet It Is” uses Taylor’s 1975 recording, with the earlier Marvin Gaye hit explained.
- Eagles’ “Best of My Love”: 1974 release, 1975 US No. 1. “Hotel California”: 1976 album, 1977 single.
- Elton John’s “Your Song”: original 1970 studio recording. The initial 1971 television-performance candidate was replaced. “Tiny Dancer”: 1971 album, 1972 US single. “Crocodile Rock”: 1972 single, before the 1973 album and No. 1 run. The official videos for “Tiny Dancer” and “Rocket Man” were created in 2017 around the original recordings; the notes distinguish the films from the music. “Goodbye Yellow Brick Road” plays a remaster of the 1973 recording.
- Rod Stewart’s “Some Guys Have All the Luck”: Stewart’s 1984 recording of a song that predates it.

## Source choices

Track-level sources are attached to each record. The principal sources are artist discographies and interviews, label histories and credits (Rhino, ABKCO, Legacy, Universal), the Songwriters Hall of Fame, Official Charts, and Billboard’s contemporary chart retrospective. Apple Music’s published album metadata and editorial background support a few remaining album facts. No fan-site transcription remains in the final catalog.

Useful examples for editorial review:

- [Rhino: Take It Easy](https://www.rhino.com/article/single-stories-eagles-take-it-easy) — Jackson Browne and Glenn Frey’s writing credit and the original Eagles release.
- [Rhino: Everything I Own](https://www.rhino.com/article/happy-anniversary-bread-everything-i-own) — David Gates’s tribute to his father.
- [James Taylor: his life in 15 songs](https://www.jamestaylor.com/about/news/rollingstone-com-james-taylor-my-life-in-15-songs) — Taylor’s own account of the London setting for “Carolina in My Mind” and Carole King’s authorship of “You’ve Got a Friend.”
- [Elton John: Rocket Man’s history](https://www.eltonjohn.com/stories/rocket-man-the-lifetime-of-a-song) — the French recording location and 1972 context.
- [Three Dog Night: Naturally](https://www.threedognight.com/items-1/naturally) — November 1970 album and Hoyt Axton credit.
- [ABKCO: Satisfaction at 50](https://www.abkco.com/news-feed/satisfaction-turns-50-12-vinyl-single-coming-july-10/) — Keith Richards’s riff and the 1965 release.

All quiz questions, explanations, and prompts are original prose. The catalog does not transcribe song lyrics. The app stores references to official playback sources, not audio files.

## Playback verification

`PLAYBACK_VERIFICATION.json` records each selected video’s public title, uploader, and YouTube watch-page playability flags. Official artist channels, label channels, VEVO channels, and label-supplied Topic recordings were used. OEmbed identity checks alone were not treated as a playback guarantee: one Elton John candidate returned OEmbed metadata but was marked unplayable on its watch page, and was replaced.

These checks establish the observed public identity and player metadata at review time. They do not guarantee playback in every country, account, browser, or later date. The direct watch links remain available for the listener, and the application should show a clear fallback when a provider refuses an embed.
