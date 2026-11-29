(() => {
  const video = document.getElementById('film');
  const cover = document.getElementById('film-cover');
  const toggle = document.getElementById('film-toggle');
  const status = document.getElementById('film-status');
  cover.hidden = false;
  toggle.hidden = false;

  installControls();

  function installControls() {
    const trackElement = video.querySelector('track[kind="captions"][srclang="en"]');
    if (!trackElement?.track) return;
    const track = trackElement.track;
    const stage = video.closest('.film-stage');
    const duration = toggle.parentElement.querySelector('.film-duration');
    const shell = document.createElement('div');
    shell.className = 'film-player';
    stage.before(shell);
    shell.append(stage);

    // Keep the native text track, including its timing and caption styling.
    // The transport and the film share a fullscreen element so CC stays within reach.
    const bar = document.createElement('div');
    bar.className = 'film-transport';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Film controls');
    shell.append(bar);
    function button(text, label, click) {
      const control = document.createElement('button');
      control.type = 'button';
      control.textContent = text;
      control.setAttribute('aria-controls', video.id);
      control.setAttribute('aria-label', label);
      control.addEventListener('click', click);
      return control;
    }
    function slider(label, max, step) {
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '0';
      input.max = max;
      input.step = step;
      input.setAttribute('aria-label', label);
      input.setAttribute('aria-controls', video.id);
      return input;
    }

    const timeline = document.createElement('div');
    timeline.className = 'film-timeline';
    const seek = slider('Seek in film', '0', '0.1');
    seek.disabled = true;
    const clock = document.createElement('span');
    const initialDuration = duration?.textContent.trim() || '0:00';
    duration?.remove();
    timeline.append(seek, clock);
    bar.append(timeline, toggle);

    const cc = button('', 'English captions', () => {
      track.mode = track.mode === 'showing' ? 'disabled' : 'showing';
      showCaptionState();
    });
    cc.className = 'film-cc';
    const badge = document.createElement('span');
    badge.className = 'film-cc-badge';
    badge.textContent = 'CC';
    badge.setAttribute('aria-hidden', 'true');
    const captionState = document.createElement('span');
    cc.append(badge, captionState);
    function showCaptionState() {
      const on = track.mode === 'showing';
      cc.setAttribute('aria-pressed', String(on));
      captionState.textContent = on ? 'Captions on' : 'Captions off';
    }
    track.mode = 'showing';
    showCaptionState();
    video.textTracks.addEventListener('change', showCaptionState);
    bar.append(cc);

    function stamp(seconds) {
      const whole = Math.max(0, Math.floor(seconds));
      return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
    }
    function showTime() {
      const known = Number.isFinite(video.duration) && video.duration > 0;
      const end = known ? stamp(Math.round(video.duration)) : initialDuration;
      if (known) seek.max = String(video.duration);
      seek.disabled = !known;
      seek.value = String(video.currentTime);
      clock.textContent = stamp(video.currentTime) + ' / ' + end;
      seek.setAttribute('aria-valuetext', stamp(video.currentTime) + ' of ' + end);
    }
    seek.addEventListener('input', () => { video.currentTime = Number(seek.value); });
    for (const event of ['loadedmetadata', 'durationchange', 'timeupdate', 'seeked']) {
      video.addEventListener(event, showTime);
    }
    showTime();

    const mute = button('Mute', 'Mute audio', () => {
      if (video.volume === 0) {
        video.volume = 1;
        video.muted = false;
      } else {
        video.muted = !video.muted;
      }
    });
    const volume = slider('Volume', '1', '0.05');
    volume.className = 'film-volume';
    volume.addEventListener('input', () => {
      video.volume = Number(volume.value);
      video.muted = false;
    });
    function showVolume() {
      const silent = video.muted || video.volume === 0;
      mute.textContent = silent ? 'Unmute' : 'Mute';
      mute.setAttribute('aria-label', silent ? 'Unmute audio' : 'Mute audio');
      volume.value = String(video.muted ? 0 : video.volume);
    }
    video.addEventListener('volumechange', showVolume);
    showVolume();
    const speed = document.createElement('select');
    speed.setAttribute('aria-label', 'Playback speed');
    speed.setAttribute('aria-controls', video.id);
    for (const value of [.25, .5, .75, 1, 1.25, 1.5, 1.75, 2]) {
      speed.add(new Option(value + '×', String(value)));
    }
    speed.value = String(video.playbackRate);
    speed.addEventListener('change', () => { video.playbackRate = Number(speed.value); });
    video.addEventListener('ratechange', () => { speed.value = String(video.playbackRate); });
    bar.append(mute, volume, speed);

    if (document.pictureInPictureEnabled && video.requestPictureInPicture && !video.disablePictureInPicture) {
      const pip = button('Pop out', 'Picture in picture', async () => {
        try {
          if (document.pictureInPictureElement === video) await document.exitPictureInPicture();
          else await video.requestPictureInPicture();
        } catch { status.textContent = 'Picture in picture is unavailable for this film right now.'; }
      });
      pip.disabled = video.readyState < HTMLMediaElement.HAVE_METADATA;
      video.addEventListener('loadedmetadata', () => { pip.disabled = false; });
      bar.append(pip);
    }

    const nativeFullscreen = document.fullscreenEnabled && shell.requestFullscreen;
    const full = button('Full screen', 'Enter full screen', async () => {
      if (nativeFullscreen) {
        try {
          if (document.fullscreenElement === shell) await document.exitFullscreen();
          else await shell.requestFullscreen();
        } catch { status.textContent = 'Full screen is unavailable in this window.'; }
      } else {
        shell.classList.toggle('film-expanded');
        showFullscreen();
      }
    });
    function showFullscreen() {
      const expanded = document.fullscreenElement === shell || shell.classList.contains('film-expanded');
      full.textContent = expanded ? 'Exit full screen' : 'Full screen';
      full.setAttribute('aria-label', expanded ? 'Exit full screen' : 'Enter full screen');
    }
    document.addEventListener('fullscreenchange', showFullscreen);
    shell.addEventListener('keydown', event => {
      if (event.key === 'Escape' && shell.classList.contains('film-expanded')) {
        shell.classList.remove('film-expanded');
        showFullscreen();
        full.focus();
      }
    });
    bar.append(full);
    toggle.setAttribute('aria-keyshortcuts', 'Space');
    toggle.title = 'Play or pause (Space)';
    seek.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight');
    seek.title = 'Back 5 seconds (←) or forward 5 seconds (→)';

    document.addEventListener('keydown', event => {
      const key = event.key;
      if (key !== ' ' && key !== 'ArrowLeft' && key !== 'ArrowRight') return;
      if (event.defaultPrevented || event.isComposing || event.altKey ||
          event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (!(target instanceof Element) || target.isContentEditable) return;
      // Leave the lesson's interactive diagrams, form fields and buttons keyboard-accessible.
      const control = target.closest('input, select, textarea, button, a[href], summary, [role="slider"], [role="button"]');
      if (control && control !== seek && control !== cover && control !== toggle &&
          !control.matches('a[href^="#t="]')) {
        if (!shell.contains(control) || control.matches('input, select, textarea, [role="slider"]') || key === ' ') return;
      }
      event.preventDefault();
      if (key === ' ') {
        if (!event.repeat) togglePlayback();
      } else {
        seekTo(key === 'ArrowLeft' ? -5 : 5, false, true);
      }
    });
    video.controls = false;
    video.addEventListener('click', togglePlayback);
    video.addEventListener('dblclick', () => full.click());
  }

  // The loopback preview serves whole files without Range support. Load just
  // one rendition before playback so seeking works there. Hosted and file
  // pages use the standard source list and native streaming.
  async function preparePreview() {
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) return;
    const source = [...video.querySelectorAll('source')].find(s => video.canPlayType(s.type));
    if (!source) return;
    const restoreControls = video.controls;
    video.controls = false;
    try {
      const response = await fetch(source.src);
      if (response.ok) video.src = URL.createObjectURL(await response.blob());
    } catch {
      // The native source list can still try the alternate format.
    } finally {
      video.controls = restoreControls;
    }
  }
  let preparing = true;
  const ready = preparePreview().finally(() => { preparing = false; });
  let playRequest = 0;
  let startingPlayback = false;

  function refresh() {
    toggle.textContent = video.ended ? 'Replay film' : video.paused ? 'Play film' : 'Pause film';
    cover.hidden = !video.paused || video.currentTime > 0;
  }

  async function play() {
    const request = ++playRequest;
    startingPlayback = true;
    status.textContent = '';
    try {
      if (preparing) await ready;
      if (request !== playRequest) return;
      if (video.ended) video.currentTime = 0;
      await video.play();
    } catch (error) {
      if (request === playRequest && error.name !== 'AbortError') {
        status.textContent = 'Playback could not start. Try Play film again or download the MP4.';
      }
    } finally {
      if (request === playRequest) {
        startingPlayback = false;
        refresh();
      }
    }
  }
  function togglePlayback() {
    if (video.paused && !startingPlayback) {
      play();
    } else {
      ++playRequest;
      startingPlayback = false;
      video.pause();
      refresh();
    }
  }
  cover.addEventListener('click', play);
  toggle.addEventListener('click', togglePlayback);
  video.addEventListener('playing', () => { status.textContent = ''; refresh(); });
  video.addEventListener('pause', refresh);
  video.addEventListener('ended', refresh);
  video.addEventListener('error', () => {
    status.textContent = 'This browser could not play the film. Download the MP4 to watch it.';
  });

  const explorer = document.getElementById('entry-to-arrow');
  let metadataReady, seekTicket = 0, pendingSkip = 0;
  function followTimestamp() {
    const match = /^#t=([0-9]+(?:[.][0-9]+)?)$/.exec(location.hash);
    if (match) seekTo(Number(match[1]), false);
  }
  document.querySelector('.film-script')?.addEventListener('click', event => {
    const jump = event.target.closest('a.film-time');
    if (!jump || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (location.hash === jump.hash) followTimestamp();
    video.scrollIntoView({ block: 'center' });
  });
  window.addEventListener('hashchange', followTimestamp);
  followTimestamp();
  if (!explorer) return;
  const passage = document.getElementById('watch-correspondence');
  const start = Number(explorer.dataset.start), end = Number(explorer.dataset.end);
  const cues = JSON.parse(explorer.dataset.cues);
  const example = { n: 3, r: 1.5, t: .36 };
  let typesetting = Promise.resolve();
  const map = window.createLaurentCorrespondence(explorer, {
    M: window.JoukowskiMath,
    typeset(nodes) {
      typesetting = typesetting.then(async () => {
        if (!window.MathJax?.startup?.promise) return;
        await MathJax.startup.promise;
        await MathJax.typesetPromise(nodes);
      }).catch(() => {});
    },
    onSelect(j) {
      map.render({ ...example, j });
      // When paused, show the completed highlight. During playback start
      // at the spoken coordinates so the viewer hears the whole sentence.
      seekTo(video.paused ? cues[j + 2] - .44 : cues[j + 1] + .01, false);
    },
  });
  explorer.querySelector('.lc-tip-view').id = 'infinite-arrows';
  explorer.hidden = false;
  passage.hidden = false;
  const zoomLink = document.createElement('a');
  zoomLink.href = '#infinite-arrows';
  zoomLink.textContent = 'Explore the 40-arrow zoom';
  passage.after(zoomLink);
  zoomLink.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    video.pause();
    if (location.hash !== zoomLink.hash) history.pushState(null, '', zoomLink.hash);
    map.showInfinite();
  });
  const guidance = document.createElement('p');
  guidance.className = 'lc-note lc-film-guidance';
  guidance.textContent = 'The film uses ρ = 1.5 and θ = 0.36 radians. Select an entry during playback to hear its sentence, or pause to inspect its completed arrow.';
  explorer.querySelector('.lc-intro').after(guidance);
  map.render({ ...example, j: null });

  function syncSelection() {
    const t = video.currentTime;
    if (t < start || t >= end) return;
    const i = cues.filter(cue => cue <= t).length - 1;
    map.render({ ...example, j: i >= 1 && i <= 4 ? i - 1 : null, total: i === 5 });
  }
  async function seekTo(time, withSound, relative = false) {
    const ticket = ++seekTicket;
    pendingSkip = relative ? pendingSkip + time : 0;
    if (withSound) play();
    try {
      await ready;
      if (video.readyState < HTMLMediaElement.HAVE_METADATA) {
        if (!metadataReady) {
          metadataReady = new Promise((resolve, reject) => {
            video.addEventListener('loadedmetadata', resolve, { once: true });
            video.addEventListener('error', reject, { once: true });
            video.preload = 'auto';
            if (video.networkState === HTMLMediaElement.NETWORK_EMPTY) video.load();
          });
        }
        await metadataReady;
      }
      if (ticket !== seekTicket) return;
      const target = relative ? video.currentTime + pendingSkip : time;
      pendingSkip = 0;
      video.currentTime = Math.max(0, Math.min(target, video.duration));
      refresh();
      if (explorer) syncSelection();
    } catch {
      if (ticket !== seekTicket) return;
      pendingSkip = 0;
      status.textContent = 'This passage could not load. Open the downloaded MP4 to watch it.';
    }
  }
  video.addEventListener('timeupdate', syncSelection);
  video.addEventListener('seeked', () => { syncSelection(); refresh(); });
  passage.addEventListener('click', () => seekTo(start + .04, true));
  function followLink() {
    if (location.hash === '#forty-arrow-film' && explorer.dataset.infiniteStart !== undefined) seekTo(Number(explorer.dataset.infiniteStart) + .04, false);
    if (location.hash === '#four-arrows') seekTo(start + .45, false);
    if (location.hash === '#infinite-arrows') { video.pause(); map.showInfinite(); }
    if (location.hash === '#entry-to-arrow') explorer.scrollIntoView();
  }
  const cutaway = explorer.dataset.infiniteStart;
  if (cutaway !== undefined) {
    const watchZoom = document.createElement('button');
    watchZoom.type = 'button';
    watchZoom.textContent = 'Watch the 40-arrow animation';
    watchZoom.addEventListener('click', () => {
      video.scrollIntoView({block: 'center'});
      seekTo(Number(cutaway) + .02, true);
    });
    explorer.querySelector('.lc-view-tabs').after(watchZoom);
    watchZoom.className = 'lc-film-zoom';
  }
  window.addEventListener('hashchange', followLink);
  followLink();
})();
