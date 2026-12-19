// External listening only. Players choose where to open each song.
// The Spotify playlist includes a 2022 remaster of Them Bones and one
// additional production track, Paranoia. Catalogs vary by territory.
export const playlist = 'https://open.spotify.com/playlist/4DbqVDr6KXOKtqpCWRtXXj'

function song(artist, title, appleId, spotifyId, extra = {}) {
  return {
    artist, title,
    url: 'https://music.apple.com/us/song/' + appleId,
    spotify: 'https://open.spotify.com/track/' + spotifyId,
    ...extra
  }
}

export const songs = [
  song('Soundgarden', 'Spoonman', 1440811873, '1jMaB19DiVR8OihLSuYFOt'),
  song('Alice In Chains', 'Them Bones', 265063656, '4A065x9kJt955eGVqf813g', {spotifyNote: '2022 remaster'}),
  song('Primus', 'Jerry Was a Race Car Driver', 1440657143, '19C0LKY3DCcQtuviPJNy5d'),
  song('Sevendust', 'Denial', 311283791, '12nGRgtkjrqb3mvsEp4yKj'),
  song('Anthrax', 'Crush', 1466892889, '0efukXINbkeCvGv3OeTTAg'),
  song('Ultraspank', 'Click', 1308717363, '05pEwh1SxKNPNwsKoaomXH'),
  song('Ultraspank', 'Crumble', 1308717359, '0cCJ8pMpr7kh2T3arTS13N'),
  song('Bender', 'Superfly', 311280303, '1puwouzvaJ0QZdDl1xKHd0'),
  song('Bender', 'Isolate', 311280305, '7iTpGVso8hAz7q8fR9tfjG'),
  song('Strung Out', 'Scarecrow', 291810497, '3eaLikgJ3ZvPe5Tuv33BVz'),
  song('Strung Out', 'Mephisto', 291810516, '7vHSDG9L4T4abihS5TFnxz'),
  song('Strawhorse', 'Atlanta', 947591856, '7sajInU3IEio9HEmbTxlSt', {applePreviewOnly: true}),
  song('Strawhorse', 'Fishbowl', 947591884, '2QAAUiXyutKF0oD141J9Cv', {applePreviewOnly: true}),
  song('Apollo 440', 'Yo! Future', 186059733, '1a9UiFq6Pp18vr20jwKZoX'),
  song('Cirrus', 'Stop & Panic', 1657075939, '5uzLg9t2gqH1KFE5CLL0qv'),
  song('Jan Cyrka & Toby Bricheno', 'Paranoia', 1172456617, '2SAElR53bLd6uegdJllm26', {bonus: true})
]
