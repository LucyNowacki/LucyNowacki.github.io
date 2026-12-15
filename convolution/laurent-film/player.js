(() => {
  const video = document.getElementById('film');
  const cover = document.getElementById('film-cover');
  const toggle = document.getElementById('film-toggle');
  const status = document.getElementById('film-status');
  cover.hidden = false;
  toggle.hidden = false;

  const indexData = document.getElementById('film-index');
  const index = indexData ? JSON.parse(indexData.textContent) : { chapters: [], lines: [] };
  const transcriptBox = document.querySelector('.transcript-search');
  const transcriptLines = [...document.querySelectorAll('.transcript-passage p[data-until]')];
  const exampleLinks = [...document.querySelectorAll('.film-examples a[data-until]')];
  const passageLinks = [...document.querySelectorAll('.film-chapters a.film-time')];
  const times = transcriptLines.map(p => Number(p.querySelector('a').hash.slice(3)));
  function atTime(list, t, timeOf) {
    let lo = 0, hi = list.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (timeOf(list[mid]) <= t + .0005) lo = mid + 1;
      else hi = mid;
    }
    return lo - 1;
  }

  if (transcriptBox) {
    const field = transcriptBox.querySelector('input');
    const found = transcriptBox.querySelector('span');
    const blocks = [...document.querySelectorAll('.transcript-passage')];
    const normalize = value => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const text = transcriptLines.map(p => normalize(p.textContent));
    transcriptBox.hidden = false;
    field.addEventListener('input', () => {
      const term = normalize(field.value);
      let matches = 0;
      transcriptLines.forEach((p,i) => {
        p.hidden = Boolean(term) && !text[i].includes(term);
        if (!p.hidden) matches++;
      });
      for (const block of blocks) block.hidden = !block.querySelector('p:not([hidden])');
      found.textContent = term ? matches + (matches === 1 ? ' match' : ' matches') : '';
    });
  }

  installControls();

  const transcript = document.querySelector('.film-script')?.textContent || '';
  if (/ellipse/i.test(transcript)) {
    const key = document.createElement('details');
    key.className = 'film-ellipse-key';
    const heading = document.createElement('summary');
    heading.textContent = 'How to read the ellipse scale';
    const explanation = document.createElement('p');
    explanation.textContent = 'In the short-interval view the red segment marks [−1, 1]. ' +
      'The drawing compresses the region near that segment, and a radius-one contour traces it from end to end. ' +
      'Geometric measurements use the Euclidean scale indicated in those scenes.';
    key.append(heading, explanation);
    if (/Hardy (?:energy )?hump|hump (?:rises|height)|histogram badge/i.test(transcript)) {
      const energy = document.createElement('p');
      energy.textContent = 'The centre bar of a Hardy hump shows the squared modulus at the probe. ' +
        'Its neighbours taper to mark the angular window. The Hardy integral uses the actual squared modulus around the whole boundary.';
      key.append(energy);
    }
    toggle.closest('.film-tools')?.after(key);
  }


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

    // Reserve a separate strip for English. It uses the same split cues as the
    // native track, including when a file URL prevents loading the VTT sidecar.
    const strip = document.createElement('div');
    strip.className = 'film-caption-strip';
    strip.setAttribute('lang', 'en');
    shell.append(strip);
    const study = document.createElement('div');
    study.className = 'film-study';
    const chapterName = document.createElement('span');
    const previous = button('↶', 'Replay this passage', event => {
      if (event.detail > 0) toggle.focus({preventScroll:true});
      const i = Math.max(0, atTime(index.chapters, video.currentTime, a => a[0]));
      seekTo(index.chapters[i][0], true);
    });
    const next = button('→', 'Next passage', event => {
      if (event.detail > 0) toggle.focus({preventScroll:true});
      const i = atTime(index.chapters, video.currentTime, a => a[0]);
      if (i + 1 < index.chapters.length) seekTo(index.chapters[i + 1][0], true);
    });
    previous.title = 'Replay this passage';
    next.title = 'Next passage';
    study.append(previous, chapterName, next);
    if (index.chapters.length) shell.after(study);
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

    let captionsOn = true;
    let nativeScreen = false;
    let previousLine, previousCaption = -1, previousChapter = -1;
    const cc = button('', 'English captions', () => {
      captionsOn = !captionsOn;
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
      cc.setAttribute('aria-pressed', String(captionsOn));
      captionState.textContent = captionsOn ? 'Captions on' : 'Captions off';
      const custom = index.lines.length && !nativeScreen;
      strip.hidden = !captionsOn || !custom;
      // Use the native track for native fullscreen and picture in picture.
      // In-page the strip is the only text layer, so it cannot hide an axis.
      track.mode = !captionsOn ? 'disabled' : custom ? 'hidden' : 'showing';
      previousCaption = -1;
      updatePassage();
    }
    function updatePassage() {
      const t = video.currentTime;
      const i = atTime(index.lines, t, row => row[0]);
      const key = i >= 0 && t < index.lines[i][1] ? i : -1;
      if (key !== previousCaption || key === -1) {
        const prompt = t === 0 && video.paused ? 'Space to play or pause   ·   ← and → to move five seconds' : '';
        const copy = key < 0 ? prompt : index.lines[key][2];
        if (copy !== strip.textContent) strip.textContent = copy;
        strip.classList.toggle('is-hint', Boolean(prompt));
        previousCaption = key;
      }
      const current = atTime(index.chapters, t, row => row[0]);
      if (current !== previousChapter && current >= 0) {
        chapterName.textContent = index.chapters[current][1];
        next.disabled = current + 1 >= index.chapters.length;
        previousChapter = current;
      }
      for (const link of exampleLinks) {
        const active = t + .0005 >= Number(link.hash.slice(3)) && t < Number(link.dataset.until);
        link.classList.toggle('is-playing', active);
      }
      const line = transcriptLines[atTime(times, t, a => a)];
      if (line !== previousLine) {
        previousLine?.classList.remove('is-spoken');
        line?.classList.add('is-spoken');
        previousLine = line;
      }
      const active = passageLinks.filter(a => Number(a.hash.slice(3)) <= t + .001).pop();
      for (const link of passageLinks) {
        if (active === link) link.setAttribute('aria-current', 'step');
        else link.removeAttribute('aria-current');
      }
    }
    for (const event of ['enterpictureinpicture', 'webkitbeginfullscreen']) {
      video.addEventListener(event, () => { nativeScreen = true; showCaptionState(); });
    }
    for (const event of ['leavepictureinpicture', 'webkitendfullscreen']) {
      video.addEventListener(event, () => { nativeScreen = false; showCaptionState(); });
    }
    // Some browsers additionally expose the English track embedded in the MP4.
    video.textTracks.addEventListener('addtrack', event => {
      if (event.track !== track && ['subtitles', 'captions'].includes(event.track.kind)) {
        event.track.mode = 'disabled';
      }
    });
    track.addEventListener('cuechange', updatePassage);
    for (const event of ['timeupdate','seeking','seeked','play','pause','ended']) {
      video.addEventListener(event, updatePassage);
    }
    showCaptionState();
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

    // Magnification is confined to the picture. The English strip and the
    // transport keep their original size and stay outside the panning surface.
    let magnification = 1, offsetX = 0, offsetY = 0, drag = null, dragged = false;
    const zoom = button('Zoom 2×', 'Zoom the picture to twice its size', () => {
      changeZoom(magnification > 1 ? 1 : 2);
      if (magnification > 1) stage.focus({preventScroll:true});
      framePlayer();
    });
    const pan = document.createElement('div');
    const zoomLevel = slider('Picture magnification', '4', '0.25');
    const zoomValue = document.createElement('output');
    const help = document.createElement('span');
    zoom.className = 'film-zoom';
    zoomLevel.min = '1';
    zoomLevel.value = '1';
    pan.className = 'film-pan';
    pan.hidden = true;
    help.id = 'film-pan-help';
    help.textContent = 'Drag the picture or use Shift + arrows to move.';
    pan.append(zoomValue, zoomLevel, help);
    shell.append(pan);
    bar.append(zoom);
    function position() {
      const w = stage.clientWidth, h = stage.clientHeight;
      const ratio = (video.videoWidth || video.width) / (video.videoHeight || video.height) || 16 / 9;
      const maxX = Math.max(0, (Math.min(w, h * ratio) * magnification - w) / 2);
      const maxY = Math.max(0, (Math.min(h, w / ratio) * magnification - h) / 2);
      offsetX = Math.min(maxX, Math.max(-maxX, offsetX));
      offsetY = Math.min(maxY, Math.max(-maxY, offsetY));
      const view = magnification > 1
        ? 'translate(' + offsetX + 'px,' + offsetY + 'px) scale(' + magnification + ')'
        : 'none';
      stage.style.setProperty('--film-transform', view);
    }
    function changeZoom(value) {
      const on = value > 1;
      if (on) {
        offsetX *= value / magnification;
        offsetY *= value / magnification;
        stage.tabIndex = 0;
        stage.setAttribute('aria-describedby', help.id);
      } else {
        offsetX = offsetY = 0;
        if (stage === document.activeElement || zoomLevel === document.activeElement) zoom.focus({preventScroll:true});
        stage.removeAttribute('tabindex');
        stage.removeAttribute('aria-describedby');
      }
      magnification = value;
      zoomLevel.value = String(value);
      zoomLevel.setAttribute('aria-valuetext', value + ' times');
      zoomValue.textContent = value + '×';
      pan.hidden = !on;
      zoom.textContent = on ? 'Fit picture' : 'Zoom 2×';
      zoom.setAttribute('aria-label', on ? 'Fit the whole picture' : 'Zoom the picture to twice its size');
      zoom.setAttribute('aria-pressed', String(on));
      stage.classList.toggle('is-zoomed', on);
      position();
    }
    zoomLevel.addEventListener('input', () => changeZoom(Number(zoomLevel.value)));
    stage.addEventListener('pointerdown', event => {
      dragged = false;
      if (magnification <= 1 || !event.isPrimary || event.button !== 0) return;
      drag = { id:event.pointerId, x:event.clientX, y:event.clientY, startX:offsetX, startY:offsetY };
      event.target.setPointerCapture(event.pointerId);
    });
    stage.addEventListener('pointermove', event => {
      if (!drag || drag.id !== event.pointerId) return;
      const x = event.clientX - drag.x, y = event.clientY - drag.y;
      if (!dragged && Math.hypot(x,y) < 4) return;
      dragged = true;
      offsetX = drag.startX + x;
      offsetY = drag.startY + y;
      position();
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) {
      stage.addEventListener(event, e => { if (e.pointerId === drag?.id) drag = null; });
    }
    stage.addEventListener('dragstart', event => { if (magnification > 1) event.preventDefault(); });
    stage.addEventListener('click', event => {
      if (dragged && event.detail > 0) {
        event.preventDefault();
        event.stopPropagation();
        dragged = false;
      }
    }, true);
    shell.addEventListener('keydown', event => {
      if (magnification <= 1 || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === '0') { changeZoom(1); event.preventDefault(); return; }
      if (!event.shiftKey || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const dx = stage.clientWidth / 7, dy = stage.clientHeight / 7;
      if (event.key === 'ArrowLeft') offsetX += dx;
      if (event.key === 'ArrowRight') offsetX -= dx;
      if (event.key === 'ArrowUp') offsetY += dy;
      if (event.key === 'ArrowDown') offsetY -= dy;
      position();
    });
    if (typeof ResizeObserver === 'function') new ResizeObserver(position).observe(stage);
    else window.addEventListener('resize', position);
    changeZoom(1);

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
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) {
      video.preload = 'metadata';
      return;
    }
    const source = [...video.querySelectorAll('source')].find(s => video.canPlayType(s.type));
    if (!source) return;
    try {
      const headers = await fetch(source.src, {method: 'HEAD'});
      if (/bytes/i.test(headers.headers.get('Accept-Ranges') || '')) {
        video.preload = 'metadata';
        return;
      }
    } catch { /* Whole-file preview fallback below. */ }
    const restoreControls = video.controls;
    video.controls = false;
    try {
      const response = await fetch(source.src);
      if (response.ok) {
        const local = URL.createObjectURL(await response.blob());
        video.src = local;
        video.preload = 'auto';
        // Reset the resource selection synchronously. Otherwise a fast hash seek
        // can still hit the metadata of the stream which the blob replaces.
        video.load();
        await new Promise(resolve => {
          if (video.readyState >= HTMLMediaElement.HAVE_METADATA || video.error) return resolve();
          function settle() {
            video.removeEventListener('loadedmetadata', settle);
            video.removeEventListener('error', settle);
            resolve();
          }
          video.addEventListener('loadedmetadata', settle);
          video.addEventListener('error', settle);
        });
        window.addEventListener('pagehide', event => {
          if (!event.persisted) URL.revokeObjectURL(local);
        });
      } else {
        video.preload = 'metadata';
      }
    } catch {
      video.preload = 'metadata'; // The source list can still try the alternate format.
    } finally {
      video.controls = restoreControls;
    }
  }
  let preparing = true;
  const ready = preparePreview().finally(() => { preparing = false; });
  let playRequest = 0;
  let startingPlayback = false;

  function framePlayer() {
    const player = video.closest('.film-player') || video;
    if (document.fullscreenElement || player.classList.contains('film-expanded')) return;
    const bounds = player.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > window.innerHeight) player.scrollIntoView({block: 'center'});
  }

  function refresh() {
    toggle.textContent = video.ended ? 'Replay film' : video.paused ? 'Play film' : 'Pause film';
    cover.hidden = !video.paused || video.currentTime > 0;
  }

  async function play() {
    framePlayer();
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
    if (match) {
      seekTo(Number(match[1]), false);
      framePlayer();
    }
  }
  document.addEventListener('click', event => {
    const jump = event.target.closest('a.film-time[href^="#t="]');
    if (!jump || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const time = Number(jump.hash.slice(3));
    if (!Number.isFinite(time)) return;
    event.preventDefault();
    event.stopPropagation();
    if (location.hash !== jump.hash) history.pushState(null, '', jump.hash);
    seekTo(time, true);
    framePlayer();
  }, true);
  video.addEventListener('seeked', refresh);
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
      if (withSound && video.paused) play();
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
