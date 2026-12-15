/* Keep the active lesson's range controls within reach while reading its plots. */
(() => {
  'use strict';
  const main = document.querySelector('main');
  const navigation = main?.querySelector('[data-lesson-navigation]');
  if (!navigation) return;

  const dock = document.createElement('section');
  dock.className = 'lesson-slider-dock';
  dock.setAttribute('aria-label', 'Lesson sliders');
  dock.hidden = true;
  dock.innerHTML = [
    '<button type="button" class="ls-toggle" aria-expanded="true" aria-controls="ls-controls">Sliders</button>',
    '<div id="ls-controls">',
    '<select aria-label="Choose a lesson slider"></select>',
    '<input type="range" aria-label="Adjust selected slider">',
    '<output aria-live="off"></output>',
    '</div>'
  ].join('');
  const shortcut = document.createElement('button');
  shortcut.className = 'ls-jump';
  shortcut.type = 'button';
  shortcut.textContent = 'Jump to lesson sliders';
  shortcut.setAttribute('aria-controls', 'ls-controls');
  main.before(shortcut);
  document.body.append(dock);
  document.body.classList.add('has-lesson-sliders');

  const toggle = dock.querySelector('button');
  const controls = dock.querySelector('#ls-controls');
  const menu = dock.querySelector('select');
  const range = dock.querySelector('input');
  const reading = dock.querySelector('output');
  const descriptions = new WeakMap();
  let sources = [];
  let current = null;
  let preferred = null;
  let frame = 0;
  let live = 0;
  let jumpActive = false;

  function labelText(element) {
    if (!element) return '';
    const copy = element.cloneNode(true);
    copy.querySelectorAll('output, [data-value], input, small, button').forEach(node => node.remove());
    for (const math of copy.querySelectorAll('mjx-container')) {
      math.replaceWith(math.querySelector('math')?.textContent || math.querySelector('svg title')?.textContent || '');
    }
    return copy.textContent.replace(/\\[()]/g, '').replace(/\\varrho\b/g, 'ϱ')
      .replace(/\\rho\b/g, 'ρ').replace(/\\theta\b/g, 'θ').replace(/\s+/g, ' ').trim().replace(/\s*[=·]\s*$/, '');
  }

  function describe(input) {
    if (!descriptions.has(input)) {
      const label = input.labels?.[0] || input.closest('label');
      const name = input.getAttribute('aria-label') || labelText(label) || input.name || input.id || 'Value';
      const group = input.closest('fieldset, aside, article, section, .coefficient-lab');
      const heading = group?.querySelector('legend, h2, h3, h4');
      const title = group?.getAttribute('aria-label') || labelText(heading) || 'Lesson controls';
      const output = label?.querySelector('output, [data-value]') ||
        (input.id && main.querySelector('output[for~="' + CSS.escape(input.id) + '"]'));
      descriptions.set(input, {name, title, output});
    }
    return descriptions.get(input);
  }

  // Two Hardy lessons tuck their active diagram settings inside a disclosure on phones.
  // These settings still drive the inline plot when the disclosure is closed.
  function controlAnchor(input) {
    if (input.matches(':disabled') || input.closest('[hidden], [inert], dialog, [role="dialog"]')) return null;
    const closed = input.closest('details:not([open])');
    if (closed && !closed.matches('.boundary-settings')) return null;
    const anchor = closed || input;
    return anchor.getClientRects().length && getComputedStyle(anchor).visibility === 'visible' ? anchor : null;
  }

  function fillMenu(inputs) {
    if (inputs.length === sources.length && inputs.every((input, i) => input === sources[i])) return;
    sources = inputs;
    const groups = new Map();
    sources.forEach((input, i) => {
      const {name, title} = describe(input);
      if (!groups.has(title)) {
        const group = document.createElement('optgroup');
        group.label = title;
        groups.set(title, group);
      }
      groups.get(title).append(new Option(name, String(i)));
    });
    menu.replaceChildren(...groups.values());
  }

  function syncValue() {
    if (!current || dock.hidden || controls.hidden) return;
    for (const attr of ['min', 'max', 'step']) {
      const value = current.getAttribute(attr);
      if (range.getAttribute(attr) !== value) {
        if (value === null) range.removeAttribute(attr);
        else range.setAttribute(attr, value);
      }
    }
    if (range.value !== current.value) range.value = current.value;
    const {name, output} = describe(current);
    const valueText = current.getAttribute('aria-valuetext') || output?.textContent.trim() || current.value;
    if (range.getAttribute('aria-label') !== name) range.setAttribute('aria-label', name);
    if (range.getAttribute('aria-valuetext') !== valueText) range.setAttribute('aria-valuetext', valueText);
    if (reading.textContent !== valueText) reading.textContent = valueText;
  }

  function refresh() {
    frame = 0;
    const inputs = [];
    let nearby = null;
    let nearestTop = -Infinity;
    for (const input of main.querySelectorAll('input[type="range"]')) {
      const anchor = controlAnchor(input);
      if (!anchor) continue;
      inputs.push(input);
      const top = anchor.getBoundingClientRect().top;
      // As a new set of controls passes the reader, offer its first control.
      if (top < innerHeight * 0.35 && top > nearestTop + 4) {
        nearby = input;
        nearestTop = top;
      }
    }
    fillMenu(inputs);
    if (!inputs.includes(preferred)) preferred = null;
    const previous = current;
    current = preferred || nearby || inputs[0] || null;
    if (current) menu.value = String(inputs.indexOf(current));
    const offscreen = navigation.getBoundingClientRect().bottom <= 0 || (nearestTop < 0 && nearby !== null);
    dock.hidden = !current || (!offscreen && !jumpActive) || !!document.querySelector('dialog[open]');
    if (previous !== current && current) range.setAttribute('aria-label', describe(current).name);
    syncValue();
    // Playback and presets can change the original without firing an input event.
    const follow = !document.hidden && !dock.hidden && !controls.hidden;
    if (follow && !live) live = window.setInterval(syncValue, 150);
    if (!follow && live) {
      clearInterval(live);
      live = 0;
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(refresh);
  }

  function expand(open) {
    controls.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.title = open ? 'Collapse sliders' : 'Show sliders';
    schedule();
  }

  shortcut.addEventListener('click', () => {
    jumpActive = true;
    expand(true);
    refresh();
    if (!dock.hidden) menu.focus({preventScroll: true});
  });
  dock.addEventListener('focusout', event => {
    if (jumpActive && !dock.contains(event.relatedTarget)) {
      jumpActive = false;
      schedule();
    }
  });
  toggle.title = 'Collapse sliders';
  toggle.addEventListener('click', () => expand(controls.hidden));
  dock.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !controls.hidden) {
      expand(false);
      toggle.focus({preventScroll: true});
    }
  });
  menu.addEventListener('change', () => {
    current = preferred = sources[Number(menu.value)];
    syncValue();
  });
  for (const type of ['input', 'change']) {
    range.addEventListener(type, () => {
      if (!current || !controlAnchor(current)) return;
      preferred = current;
      current.value = range.value;
      current.dispatchEvent(new Event(type, {bubbles: true}));
      syncValue();
    });
    main.addEventListener(type, event => {
      if (event.target.matches('input[type="range"]')) preferred = event.target;
      if (type === 'input' && preferred === current) syncValue();
      else schedule();
    });
  }
  main.addEventListener('click', schedule, true);
  main.addEventListener('focusin', schedule);
  document.addEventListener('toggle', schedule, true);
  document.addEventListener('close', schedule, true);
  document.addEventListener('visibilitychange', schedule);
  document.addEventListener('DOMContentLoaded', schedule);
  window.addEventListener('scroll', schedule, {passive: true});
  window.addEventListener('resize', schedule);
  window.addEventListener('pageshow', schedule);
  window.addEventListener('hashchange', schedule);
  // New plots, disclosures and typeset formulas can move controls after a click.
  new ResizeObserver(schedule).observe(main);
  schedule();
})();
