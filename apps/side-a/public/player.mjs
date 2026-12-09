let apiPromise;

function youtubeAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const existing = window.onYouTubeIframeAPIReady;
    const timeout = setTimeout(() => reject(new Error('The music player is taking too long to load.')), 14000);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout);
      if (typeof existing === 'function') existing();
      resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => { clearTimeout(timeout); reject(new Error('The music player could not connect.')); };
    document.head.append(script);
  }).catch(error => { apiPromise = null; throw error; });
  return apiPromise;
}

export function safeLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch { return null; }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** One visible, user-started player at a time. Calling destroy also cancels a pending load. */
export function mountPlayer(container, track) {
  container.replaceChildren();
  const videoId = typeof track.youtubeId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(track.youtubeId) ? track.youtubeId : null;
  const listenUrl = videoId ? `https://www.youtube.com/watch?v=${videoId}` : safeLink(track.listenUrl);
  const stage = el('div', 'player-stage');
  const placeholder = el('div', 'player-placeholder');
  const disc = el('div', 'little-record');
  disc.setAttribute('aria-hidden', 'true');
  disc.append(el('span', 'little-label', 'A'));
  placeholder.append(disc);
  placeholder.append(el('span', 'player-caption', 'A good place to begin.'));
  const button = el('button', 'button player-play', videoId ? '▶  Listen to the song' : '↗  Open the song');
  button.type = 'button';
  placeholder.append(button);
  const detail = el('p', 'player-notice', videoId ? 'Press play when you’re ready.' : 'This recording opens on the artist’s listening page.');
  placeholder.append(detail);
  stage.append(placeholder);
  container.append(stage);
  const bottom = el('div', 'player-bottom');
  bottom.append(el('span', 'player-provider', videoId ? 'YouTube player' : 'Artist listening page'));
  if (listenUrl) {
    const link = el('a', 'player-external', videoId ? 'Open on YouTube ↗' : 'Open listening page ↗');
    link.href = listenUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    bottom.append(link);
  }
  container.append(bottom);
  const note = el('p', 'player-disclosure', 'Music loads only when you press play. YouTube may show ads or ask you to sign in.');
  if (!videoId) note.textContent = 'The listening link opens in a new tab. Your place here stays saved.';
  container.append(note);
  const errorBox = el('div', 'player-error');
  errorBox.hidden = true;
  errorBox.setAttribute('role', 'status');
  container.append(errorBox);

  let player = null;
  let disposed = false;

  function showError(message) {
    if (disposed) return;
    errorBox.textContent = `${message} You can use the listening link above and keep playing the questions here.`;
    errorBox.hidden = false;
  }

  button.addEventListener('click', async () => {
    if (!videoId) {
      if (listenUrl) window.open(listenUrl, '_blank', 'noopener,noreferrer');
      else showError('There is no listening link for this record yet.');
      return;
    }
    button.disabled = true;
    button.textContent = 'Getting the record ready…';
    try {
      const YT = await youtubeAPI();
      if (disposed) return;
      const mount = el('div', 'youtube-mount');
      stage.replaceChildren(mount);
      player = new YT.Player(mount, {
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        videoId,
        playerVars: {autoplay: 1, controls: 1, playsinline: 1, rel: 0, origin: window.location.origin},
        events: {
          onReady(event) {
            if (disposed) { event.target.destroy(); return; }
            const frame = event.target.getIframe();
            frame.title = `${track.title} — ${track.artist}, YouTube player`;
            frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
          },
          onError() { showError('This video is not available in the embedded player.'); },
          onAutoplayBlocked() { showError('Tap the play button inside the video to start the music.'); },
        },
      });
    } catch (error) {
      if (disposed) return;
      button.disabled = false;
      button.textContent = 'Try the player again';
      showError(error.message || 'The music player could not connect.');
    }
  });

  return {
    destroy() {
      disposed = true;
      try { player?.destroy(); } catch {}
      container.replaceChildren();
    },
  };
}
