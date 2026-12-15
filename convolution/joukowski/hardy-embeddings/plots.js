/* Shared native-SVG scenes for the four Hardy embedding lessons.
 * render(svg, model, {onAngle(degrees), focus: gauge.key, stage: 0|1|2})
 * profile(svg, gauge, {onAngle(degrees), angle: radians, baseAngle: degrees})
 *
 * Model values are authoritative. `whole` is a mean ENERGY for a Hardy
 * hump and a boundary supremum for a lighthouse; the renderer computes no
 * norms. Each gauge uses the fixed measurement scale in HardyMath.meterLength.
 * profile is [{angle: radians, value: number}], in the gauge's actual units.
 * `baseAngle` preserves the shared input-angle offset when dragging a profile.
 * The rims, interval and branch points share a display map. Numerical rulers give physical distances.
 */
(function (global) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const TAU = 2 * Math.PI;
  const math = global.HardyMath || (typeof module === 'object' && require('./math.js'));
  const contexts = new WeakMap();
  let serial = 0;
  const colors = {
    input: 'var(--hardy-input, var(--viz-series-1, var(--pair)))',
    image: 'var(--hardy-image, var(--viz-series-2, var(--gold)))',
    response: 'var(--hardy-response, var(--viz-series-3, var(--degree)))',
    output: 'var(--hardy-output, var(--viz-series-5, var(--pair)))',
    ink: 'var(--ink, var(--foreground))',
    muted: 'var(--muted, var(--muted-foreground))',
    line: 'var(--line, var(--border))',
    background: 'var(--panel, var(--background))',
    interval: 'var(--hardy-interval, var(--red))'
  };
  const aliases = {source: 'input', target: 'image'};
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const wrap = angle => ((angle % TAU) + TAU) % TAU;
  const degrees = angle => wrap(angle) * 180 / Math.PI;
  const color = item => colors[aliases[item.colorKey || item.key] || item.colorKey || item.key] || colors.input;
  const guideName = gauge => gauge.energy ? 'Mean' : /sampled/i.test(gauge.wholeMethod || '') ? 'Sample max' : 'Sup';
  const format = value => {
    if (!Number.isFinite(value)) return '—';
    if (value === 0) return '0';
    if (Math.abs(value) < 0.001 || Math.abs(value) >= 10000) return value.toExponential(2);
    return Number(value.toPrecision(4)).toString();
  };

  function node(parent, tag, attributes = {}, text) {
    const element = parent.ownerDocument.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attributes)) {
      if (value !== undefined && value !== null) element.setAttribute(key, value);
    }
    if (text !== undefined) element.textContent = text;
    parent.appendChild(element);
    return element;
  }
  function path(parent, points, attributes = {}) {
    return node(parent, 'path', {
      d: points.map((point, i) => `${i ? 'L' : 'M'}${point[0]},${point[1]}`).join(' '),
      fill: 'none', ...attributes
    });
  }
  function line(parent, from, to, attributes = {}) {
    return node(parent, 'line', {x1: from[0], y1: from[1], x2: to[0], y2: to[1], ...attributes});
  }
  function circle(parent, at, radius, attributes = {}) {
    return node(parent, 'circle', {cx: at[0], cy: at[1], r: radius, ...attributes});
  }
  function label(parent, x, y, text, attributes = {}) {
    return node(parent, 'text', {
      x, y, fill: colors.ink, 'font-size': 13, 'font-weight': 400,
      'font-family': 'inherit', 'text-anchor': 'start', ...attributes
    }, text);
  }
  function marker(defs, id, fill) {
    const mark = node(defs, 'marker', {
      id, viewBox: '0 0 10 10', refX: 8, refY: 5,
      markerWidth: 6, markerHeight: 6, orient: 'auto', markerUnits: 'userSpaceOnUse'
    });
    node(mark, 'path', {d: 'M0,0 L10,5 L0,10 Z', fill});
    return `url(#${id})`;
  }
  function widthOf(svg) {
    return Math.max(120, finite(svg.getBoundingClientRect().width,
      finite(svg.clientWidth, finite(svg.parentElement?.getBoundingClientRect().width, 736))) || 736);
  }
  function size(svg, width, height) {
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('height', height);
    svg.setAttribute('width', '100%');
    svg.setAttribute('role', 'img');
    svg.style.display = 'block';
    svg.style.maxWidth = '100%';
    svg.style.touchAction = 'pan-y';
    svg.replaceChildren();
  }

  // Keep pointer capture and listeners on the SVG, which survives every redraw.
  function context(svg) {
    let ctx = contexts.get(svg);
    if (ctx) return ctx;
    ctx = {id: `hardy-scene-${++serial}`, svg, width: 0, drag: null};
    contexts.set(svg, ctx);
    const location = event => {
      const transform = svg.getScreenCTM?.();
      if (transform && svg.createSVGPoint) {
        const point = svg.createSVGPoint();
        point.x = event.clientX;
        point.y = event.clientY;
        const local = point.matrixTransform(transform.inverse());
        return [local.x, local.y];
      }
      const box = svg.getBoundingClientRect();
      return [(event.clientX - box.left) * ctx.width / Math.max(1, box.width),
        (event.clientY - box.top) * ctx.height / Math.max(1, box.height)];
    };
    const move = event => {
      if (!ctx.drag || event.pointerId !== ctx.drag.pointerId) return;
      const angle = ctx.drag.angleAt(location(event));
      if (Number.isFinite(angle)) ctx.options.onAngle?.(degrees(angle - ctx.drag.offset));
    };
    svg.addEventListener('pointerdown', event => {
      if ((event.button !== undefined && event.button !== 0) || !ctx.options?.onAngle || !ctx.pick) return;
      const picked = ctx.pick(location(event), event.target);
      if (!picked) return;
      ctx.drag = {...picked, pointerId: event.pointerId};
      if (svg.setPointerCapture) svg.setPointerCapture(event.pointerId);
      move(event);
      event.preventDefault();
    });
    svg.addEventListener('pointermove', move);
    const finish = event => {
      if (!ctx.drag || ctx.drag.pointerId !== event.pointerId) return;
      ctx.drag = null;
      if (svg.hasPointerCapture?.(event.pointerId)) svg.releasePointerCapture(event.pointerId);
    };
    svg.addEventListener('pointerup', finish);
    svg.addEventListener('pointercancel', finish);
    svg.addEventListener('lostpointercapture', () => { ctx.drag = null; });
    if (typeof global.ResizeObserver === 'function') {
      ctx.observer = new global.ResizeObserver(() => {
        if (ctx.redraw && Math.abs(widthOf(svg) - ctx.width) > 0.5) ctx.redraw();
      });
      ctx.observer.observe(svg);
    }
    return ctx;
  }

  function geometry(width, ellipses, gauges, labelsVisible, options) {
    const {scaleRadius, drawingScale} = options;
    const small = width < 520;
    const radii = [...new Set([...ellipses, ...gauges].map(item => Math.max(1, finite(item.radius, 1))))].sort((a, b) => a - b);
    if (!radii.length) radii.push(2);
    const topRows = labelsVisible ? Math.ceil(gauges.length / (small ? 2 : 4)) : 0;
    const top = topRows ? 10 + 23 * topRows : 0;
    const bottom = labelsVisible ? (small ? 46 : 30) : 0;
    const padding = drawingScale !== undefined && small ? 31 : (small ? 49 : 82);
    const rx = Math.min(drawingScale === undefined ? 420 : 360, Math.max(20, (width - 2 * padding) / 2));
    const ry = scaleRadius
      ? rx * (scaleRadius - 1 / scaleRadius) / (scaleRadius + 1 / scaleRadius)
      : Math.min(174, rx * (small ? 0.82 : 0.68));
    const extent = small ? 48 : 78;

    const outerRadius = radii.at(-1);
    const outer = Math.max(scaleRadius || outerRadius, outerRadius);
    const a = (outer + 1 / outer) / 2, b = (outer - 1 / outer) / 2;
    const baseScale = Math.min(rx / a, b > 0 ? ry / b : Infinity);
    const compact = options.compact;
    const view = global.ConfocalView.create({scale: baseScale * (drawingScale ?? 1), compact, mode:options.mode, transitionRadius:radii[1]});
    const axes = view.axes;
    // Keep the full outer rim and room for the outward meter at every zoom.
    const frameRy = Math.max(axes(outerRadius)[1] / (drawingScale || 1), drawingScale === undefined ? ry : 0);
    const height = top + 2*(frameRy+extent) + bottom;
    const cx = width/2, cy = top+frameRy+extent;
    const canvasPoint = ([x,y]) => [cx+x,cy-y];
    const at = (radius, angle) => canvasPoint(view.at(radius, angle));
    const point = ([x, y]) => canvasPoint(view.point(x, y));
    return {width, height, small, top, bottom, cx, cy, focal:view.focal, referenceScale:view.referenceScale, illustrated:view.illustrated, compact:compact ?? global.ConfocalView.compact, axes, at, point, radii};
  }

  function drawGauge(layer, defs, gauge, geo, ctx, focus) {
    const key = String(gauge.key), ink = color(gauge), t = finite(gauge.angle);
    const active = focus === key;
    const ab = geo.axes(gauge.radius), foot = geo.at(gauge.radius, t);
    const tangent = [-ab[0] * Math.sin(t), -ab[1] * Math.cos(t)];
    const collapsed = ab[1] === 0;
    const length = Math.hypot(...tangent), T = length ? tangent.map(v => v / length) : [1,0];
    const normal = [-T[1], T[0]];
    const xy = (u, v) => [foot[0] + T[0] * u + normal[0] * v, foot[1] + T[1] * u + normal[1] * v];
    // Distance to the OTHER intersection along the inward unit normal.
    const chord = collapsed ? 0 : 2 * ((foot[0] - geo.cx) * normal[0] / ab[0] ** 2 + (foot[1] - geo.cy) * normal[1] / ab[1] ** 2)
      / (normal[0] ** 2 / ab[0] ** 2 + normal[1] ** 2 / ab[1] ** 2);
    const innerRadius = geo.radii.filter(radius => radius < gauge.radius).at(-1);
    const innerAxes = innerRadius && geo.axes(innerRadius);
    const room = gauge.energy ? Infinity : global.ConfocalView.coneCapacity(ab,innerAxes);
    const reference = gauge.reference > 0 ? gauge.reference : 1;
    const scale = value => math.meterLength(value/reference,geo.small,room);
    const local = scale(gauge.local), whole = scale(gauge.whole);
    const heightAt = gauge.measureAt && (angle => scale(gauge.measureAt(angle)));
    const group = node(layer, 'g', {
      'data-gauge': key, 'data-active-gauge': active, opacity: focus && !active ? 0.84 : 1,
      'data-local': gauge.local, 'data-whole': gauge.whole, 'data-reference':reference,
      'data-cap-height':whole, ...(!gauge.energy && {'data-cone-capacity':room}),
      'data-angle': t, 'data-radius': gauge.radius, 'data-height': local,
      'data-normal-chord': chord, 'data-energy': Boolean(gauge.energy)
    });
    const measure = gauge.energy ? 'energy' : 'modulus';
    node(group, 'title', {}, `${gauge.label || key}. Local ${measure} ${format(gauge.local)}. Whole-boundary ${guideName(gauge).toLowerCase()} ${format(gauge.whole)}. ${gauge.wholeMethod || ''}. Half-height is ${format(reference)} ${gauge.energy ? 'energy units' : 'modulus units'}.`);
    const guide = (parent, offset) => {
      const half = gauge.energy ? (geo.small ? 13 : 18) : Math.min(geo.small ? 5.5 : 7.5,0.30*Math.abs(offset));
      const from = xy(-half, offset), to = xy(half, offset);
      line(parent, from, to, {stroke: colors.background, 'stroke-width': 5, 'stroke-dasharray': '4 3'});
      line(parent, from, to, {stroke: ink, 'stroke-width': 2.2, 'stroke-dasharray': '4 3', 'data-whole-guide': key, 'data-guide':key, 'data-cap-height':Math.abs(offset)});
    };
    if (collapsed) {
      circle(group, foot, 4, {fill:ink,stroke:colors.background,'stroke-width':1.2,'data-degenerate-tip':key});
    } else if (global.HardyMapArt) {
      global.HardyMapArt.meter({parent:group,defs,prefix:ctx.id+'-probe',key,
        angle:t,pointAt:u=>geo.at(gauge.radius,u),energyAt:gauge.measureAt,heightAt,xy,foot,axes:ab,innerAxes,centre:[geo.cx,geo.cy],
        ink,energy:gauge.energy,local,whole,small:geo.small,intensity:gauge.whole ? clamp(gauge.local/gauge.whole,0,1) : 0});
    } else if (gauge.energy) {
      const hump = node(group, 'g', {'data-glyph':'hardy-hump', 'data-reading':gauge.local, 'data-probe-height':local});
      global.ConfocalView.drawHardyBars(hump, {ink, small:geo.small, angle:t, halfAngle:14*Math.PI/180,
        peak:local, heightAt, pointAt:angle=>geo.at(gauge.radius,angle),
        normalAt:angle=>[Math.cos(angle)/ab[0],-Math.sin(angle)/ab[1]]});
      guide(group, whole);
      if (local >= 9) {
        line(group, foot, xy(0, local), {stroke: ink, 'stroke-width': 1.3, opacity: 0.78});
        circle(group, xy(0, local), active ? 3.5 : 2.6, {fill: ink, stroke: colors.background, 'stroke-width': 1.3});
      }
    } else {
      const clipID = `${ctx.id}-inside-${key.replace(/[^a-z0-9_-]/gi, '-')}`;
      const clip = global.ConfocalView.coneClip(defs,clipID,[geo.cx,geo.cy],ab,innerAxes);
      const inside = node(group,'g',{...clip,'data-meter-interior':key});
      const half = Math.min(geo.small ? 5.5 : 7.5, 0.18*local);
      path(inside,[foot,xy(-half,-local),xy(half,-local),foot],
        {fill:ink,'fill-opacity':0.3,stroke:ink,'stroke-width':local>0?1.8:0,'data-glyph':'lighthouse','data-glyph-style':'cone','data-key':key});
      guide(inside, -whole);
      line(inside, xy(0, -local), foot, {stroke: ink, 'stroke-width': 0.9, opacity:0.7, 'data-stem': key, 'data-local-length': local});
    }
    if (active && !collapsed) {
      circle(group, foot, 9, {fill: 'none', stroke: colors.background, 'stroke-width': 4.8});
      circle(group, foot, 9, {fill: 'none', stroke: 'var(--hardy-probe, #ffcf75)', 'stroke-width': 1.9});
    }
    if (collapsed || !gauge.energy) {
      // In a narrow annulus an opaque probe disc would cover the entire cone.
      // Keep its visible locator outside the rim, leaving the inward depth clear.
      if (!collapsed && !global.HardyMapArt) {
        path(group,[xy(-3,3),foot,xy(3,3)],{fill:'none',stroke:ink,'stroke-width':1.5});
      }
      circle(group,foot,4,{fill:'transparent','data-foot':key});
    } else if (key === 'output') {
      const [x,y] = foot, d = 5.8;
      path(group, [[x,y-d],[x+d,y],[x,y+d],[x-d,y],[x,y-d]],
        {fill: colors.background, stroke: ink, 'stroke-width': 2.4,'data-foot': key});
    } else {
      const filled = active || key === 'input';
      circle(group, foot, active ? 5.3 : 4.5, {fill: filled ? ink : colors.background,
        stroke: filled ? colors.background : ink, 'stroke-width': 2.2, 'data-foot': key});
    }
    return {key, foot, radius: gauge.radius, angle: t, local: gauge.local, whole: gauge.whole, height: local, normalChord: chord};
  }

  function operatorSpecs(model) {
    if (model.kind === 'synthesis') return []; // The two instruments share one boundary point.
    const get = key => (model.gauges || []).find(g => g.key === key);
    if (get('input') && get('image') && get('response') && get('output')) {
      return [
        {key: 'j2', label: 'J₂', from: get('input'), to: get('image'), color: colors.input},
        {key: 'core', label: 'L̃', from: get('image'), to: get('response'), color: colors.response},
        {key: 'jinf', label: 'J∞', from: get('response'), to: get('output'), color: colors.output}
      ];
    }
    if (get('source') && get('target')) {
      const embedding = model.kind === 'jinf' ? 'J∞' : 'J₂';
      const prefix = model.state?.part === 'prefix' ? 'Prefix → ' : model.state?.part === 'tail' ? 'Tail → ' : '';
      return [{key: model.kind === 'jinf' ? 'jinf' : 'j2', label: prefix + embedding,
        from: get('source'), to: get('target'), color: color(get('target'))}];
    }
    return [];
  }

  function render(svg, model, options = {}) {
    if (!svg || !model) return null;
    const ctx = context(svg), gauges = model.gauges || [], ellipses = model.ellipses || [];
    const geo = geometry(widthOf(svg), ellipses, gauges, options.labels !== false, options);
    ctx.options = options; ctx.model = model; ctx.width = geo.width; ctx.height = geo.height;
    ctx.redraw = options.onResize || (() => render(svg, ctx.model, ctx.options));
    size(svg, geo.width, geo.height);
    svg.classList.add('hardy-scene');
    if (model.kind==='transfer' && model.state.rho===1 && model.state.s===1 && model.state.r===1) {
      ctx.pick=null; ctx.drag=null;
      node(svg,'title',{},'The three ellipses at radius one');
      node(svg,'desc',{},'The real input moves along [−1, 1]. Its two branch images move along the left and right halves.');
      const source=model.branches?.[0]?.source[0] ?? Math.cos((model.state.angle+90)*Math.PI/180);
      const branches=global.ConfocalView.drawAffineIntervalLimit(svg,geo,source);
      svg.dataset.branches=JSON.stringify(branches);
      svg.dataset.geometry=JSON.stringify({width:geo.width,height:geo.height,cx:geo.cx,cy:geo.cy,focal:geo.focal,radii:[1]});
      return {width:geo.width,height:geo.height,gauges:[],branches,geometry:geo};
    }
    node(svg, 'title', {}, 'Linked boundary gauges on nested ellipses');
    const motion = model.numerical?.phaseChangesFunction ? 'In this synthesis example the angle also changes the polynomial coefficients, so whole norms may change.' : 'Moving the probe alone leaves whole norms fixed.';
    const branchDescription = model.branches?.length ? 'The two thin closed paths show where the inverse branches send the outer boundary. Both targets stay strictly inside the inner ellipse. ' : '';
    node(svg, 'desc', {}, `The ring marks the selected boundary probe. ${global.HardyMapArt ? 'Equal angular divisions rise perpendicular to the ellipse. Each bar rises with squared modulus at its own angle, with a bell-shaped taper away from the centre. The unweighted centre and the dashed mean tick use the same fixed, compressed value scale. A neon cross marks the sampled point and the inward cone shows its modulus.' : 'Hardy humps show local boundary energy. Inward cones show local modulus. Each local reading and whole-boundary tick uses the same fixed, compressed value scale.'} One numerical unit fills half the available height. The inward scale fits the space inside its rim. Dashed guides mark the whole-boundary reference. Dashed arrows map functions. ${branchDescription}${geo.illustrated ? "Short interval view compresses the drawing near the real interval." : "The foci and boundaries share one Euclidean scale."} ${motion} Use the page angle slider for keyboard control.`);
    const defs = node(svg, 'defs');
    const boundaries = node(svg, 'g', {'data-layer': 'boundaries'});
    const focusedRadius = options.focus && gauges.find(g => g.key === options.focus)?.radius;
    for (const e of ellipses.slice().sort((a, b) => b.radius - a.radius)) {
      const ab = geo.axes(e.radius);
      const active = e.radius === focusedRadius;
      node(boundaries, 'ellipse', {cx: geo.cx, cy: geo.cy, rx: ab[0], ry: ab[1],
        fill: color(e), 'fill-opacity': active ? 0.065 : 0.028,
        stroke: color(e), 'stroke-width': active ? 2.4 : 1.55, 'stroke-opacity': active ? 0.91 : 0.72,
        'data-boundary': e.key, 'data-radius': e.radius, 'data-display-radius': e.radius});
      if (e.radius === 1) {
        line(boundaries, [geo.cx - ab[0], geo.cy], [geo.cx + ab[0], geo.cy],
          {stroke: color(e), 'stroke-width': 5, 'data-limiting-trace': e.key});
      }
    }
    if (model.branches?.length && global.HardyMapArt) {
      global.HardyMapArt.branchGuide(boundaries,geo,model.branches.map(branch=>branch.target));
    }
    const [axisX, axisY] = geo.axes(geo.radii.at(-1));
    const axes = node(svg, 'g', {'aria-hidden': 'true', 'pointer-events': 'none'});
    const axisStyle = {stroke: colors.line, 'stroke-width': 1, 'stroke-dasharray': '2 5', opacity: 0.62};
    line(axes, [geo.cx - axisX, geo.cy], [geo.cx + axisX, geo.cy], axisStyle);
    line(axes, [geo.cx, geo.cy - axisY], [geo.cx, geo.cy + axisY], axisStyle);
    options.drawSpacing?.(svg, geo);
    const operatorLayer = node(svg, 'g', {'data-layer': 'operators'});
    const specs = operatorSpecs(model);
    specs.forEach((op, index) => {
      const start = geo.axes(op.from.radius), end = geo.axes(op.to.radius);
      const a = op.from.angle, delta = Math.atan2(Math.sin(op.to.angle - a), Math.cos(op.to.angle - a));
      const points = Array.from({length: 72}, (_, j) => {
        const u = 0.035 + 0.93 * j / 71;
        const t = a + delta * u + (op.key === 'core' ? 0.16 * Math.sin(Math.PI * u) : 0);
        const ab = start.map((value, k) => value + u * (end[k] - value));
        return [geo.cx + ab[0] * Math.cos(t), geo.cy - ab[1] * Math.sin(t)];
      });
      const focused = !options.focus || [op.from.key, op.to.key].includes(options.focus);
      const staged = !Number.isInteger(options.stage) || specs.length === 1 || options.stage === index;
      path(operatorLayer, points, {stroke: op.color, 'stroke-width': staged ? 1.3 : 1.05,
        opacity: focused && staged ? 0.95 : 0.64, 'stroke-dasharray': '7 5',
        'marker-end': marker(defs, `${ctx.id}-arrow-${op.key}`, op.color), 'data-operator': op.key});
    });
    const interval = node(svg, 'g', {'data-layer': 'interval'});
    global.ConfocalView.drawFocalGuide(interval, geo, colors.interval);
    const branchLayer = node(svg, 'g', {'data-layer': 'branches'}), branchData = [];
    if (model.branches?.length) {
      global.ConfocalView.drawBranchLoci(branchLayer, model.state.rho, geo.point, colors.input, colors.response);
      const source=model.branches[0].source;
      circle(branchLayer,geo.point(source),0,{fill:'none','data-branch-origin':'',
        'data-argument':source.every(v=>v===0)?'0':'omega'});
    }
    for (const branch of model.branches || []) {
      const source = geo.point(branch.source), target = geo.point(branch.target);
      // The endpoints are the exact mapped complex values. The connecting
      // arrow indicates evaluation, not an orbit or a path in the source plane.
      const delta = target.map((v, i) => v - source[i]), length = Math.hypot(...delta);
      const side = branch.sign < 0 ? -1 : 1;
      const normal = length ? [-delta[1] / length, delta[0] / length] : [0, 0];
      const middle = source.map((v, i) => (v + target[i]) / 2 + normal[i] * side * (geo.small ? 7 : 14));
      const key = branch.sign < 0 ? 'minus' : 'plus';
      node(branchLayer, 'path', {d: `M${source[0]},${source[1]} Q${middle[0]},${middle[1]} ${target[0]},${target[1]}`,
        fill: 'none', stroke: colors.ink, 'stroke-width': 1.05,
        'data-branch-arrow': key, 'data-source': JSON.stringify(branch.source), 'data-target': JSON.stringify(branch.target)});
      global.ConfocalView.drawBranchLanding(branchLayer, geo, model.state.s, target, middle,
        branch.sign, branch.target, branch.sign < 0 ? colors.input : colors.response, colors.ink,
        ctx.id + '-landing-' + key);
      node(branchLayer, 'title', {}, `τ${branch.sign < 0 ? '−' : '+'}(ω) = ${format(branch.target[0])} ${branch.target[1] < 0 ? '−' : '+'} ${format(Math.abs(branch.target[1]))}i`);
      branchData.push({...branch, displaySource: source, displayTarget: target});
    }
    const meterLayer = node(svg, 'g', {'data-layer': 'gauges'});
    const focusGauge = gauges.find(g => g.key === options.focus) || gauges[0];
    const drawingOrder = [...gauges.filter(g => g !== focusGauge), ...(focusGauge ? [focusGauge] : [])];
    const meters = new Map(drawingOrder.map(g => [g, drawGauge(meterLayer, defs, g, geo, ctx, options.focus)]));
    const records = gauges.map(g => meters.get(g));
    const hits = node(svg, 'g', {'data-layer': 'hit-targets'});
    if (focusGauge && options.onAngle) {
      const ab = geo.axes(focusGauge.radius);
      node(hits, 'ellipse', {cx: geo.cx, cy: geo.cy, rx: ab[0], ry: ab[1], fill: 'none', stroke: 'transparent',
        'stroke-width': 24, 'pointer-events': 'stroke', 'data-gauge-ring': focusGauge.key, style: 'touch-action:none;cursor:crosshair'});
      for (const gauge of drawingOrder) {
        const record = meters.get(gauge);
        circle(hits, record.foot, 23, {fill: 'transparent', 'data-gauge-hit': record.key,
          'pointer-events': 'all', style: 'touch-action:none;cursor:grab'});
      }
    }
    if (options.labels !== false) {
      const gutter = node(svg, 'g', {'data-layer': 'external-labels', 'pointer-events': 'none'});
      const cols = Math.max(1, Math.min(gauges.length, geo.small ? 2 : 4)), colWidth = geo.width / cols;
      gauges.forEach((g, i) => {
        const x = (i % cols) * colWidth + 10, y = 24 + Math.floor(i / cols) * 23;
        const active = g.key === options.focus;
        line(gutter, [x, y - 4], [x + 13, y - 4], {stroke: color(g), 'stroke-width': active ? 3 : 2, 'stroke-linecap': 'round'});
        const name = model.kind === 'synthesis' ? (g.energy ? 'Hardy' : 'Modulus') : {source: 'Outer', target: 'Inner', input: 'f', image: 'g', response: 'h', output: 'h'}[g.key] || g.key;
        const radius = model.kind === 'synthesis' ? 'r' : {source: 'R', target: 'r', input: 'r', image: 'rτ(ρ)', response: 'ρ', output: 'r'}[g.key];
        const reading = radius ? `${radius} = ${format(g.radius)}` : format(g.radius);
        const regionLabel = model.kind === 'j2' || model.kind === 'synthesis';
        const legend = label(gutter, x + 18, y, regionLabel ? name + ' ∂E' : `${name} · ${reading}`, {
          'data-gauge-label': g.key, style: `fill:${regionLabel || active ? color(g) : colors.ink};font-size:${geo.small ? 12 : 13}px`,
          'font-weight': active ? 650 : 500
        });
        if (regionLabel) {
          node(legend, 'tspan', {'baseline-shift': 'sub', 'font-size': '78%'}, radius);
          node(legend, 'tspan', {}, ' · ' + reading);
        }
      });
      const y = geo.height - (geo.small ? 28 : 10);
      const operators = specs.map(s => s.label).join(' · ');
      if (model.kind === 'j2') {
        const part = model.state?.part || 'full';
        const mapping = label(gutter, 10, y, '⋯ ', {'data-operator-label': 'true'});
        if (part !== 'prefix') {
          node(mapping, 'tspan', {}, '𝒥');
          node(mapping, 'tspan', {'baseline-shift': 'sub', 'font-size': '78%'}, '2');
          node(mapping, 'tspan', {'baseline-shift': 'super', 'font-size': '78%'}, 'R→r');
        }
        if (part !== 'full') {
          node(mapping, 'tspan', {}, part === 'tail' ? ' − 𝒫' : '𝒫');
          node(mapping, 'tspan', {'baseline-shift': 'sub', 'font-size': '78%'}, 'N');
        }
        node(mapping, 'tspan', {}, ' · ' + {full:'Restriction', prefix:'Finite projection', tail:'Omitted tail'}[part]);
      } else if (model.kind === 'synthesis') {
        const outer = label(gutter, 10, y, 'Outer E', {fill:colors.response, 'data-synthesis-rim':'R'});
        node(outer, 'tspan', {'baseline-shift':'sub', 'font-size':'78%'}, 'R');
        node(outer, 'tspan', {}, ' · coefficient decay · R = ' + format(model.radii.R));
      } else if (operators) {
        label(gutter, 10, y, `⋯ ${operators}`, {'data-operator-label': 'true'});
      }
      const right = model.branches?.length ? '● τ−   ◆ τ+   [−1, 1]' : '[−1, 1]';
      label(gutter, geo.width - 10, geo.small && model.branches?.length ? y + 20 : y, right,
        {'text-anchor': 'end', 'data-branch-label': 'true', style: model.branches?.length ? '' : `fill:${colors.interval}`});
    }
    ctx.pick = (point, target) => {
      const key = target?.getAttribute?.('data-gauge-hit') || target?.getAttribute?.('data-gauge-ring');
      let gauge = gauges.find(g => g.key === key);
      if (!gauge) {
        const nearest = records.map(record => ({record, d: Math.hypot(point[0] - record.foot[0], point[1] - record.foot[1])})).sort((a, b) => a.d - b.d)[0];
        if (nearest?.d <= 25) gauge = gauges.find(g => g.key === nearest.record.key);
        else if (focusGauge) {
          const ab = geo.axes(focusGauge.radius);
          const radial = ab[1] ? Math.hypot((point[0] - geo.cx) / ab[0], (geo.cy - point[1]) / ab[1]) : Infinity;
          if (Math.abs(radial - 1) * Math.min(...ab) < 16) gauge = focusGauge;
        }
      }
      if (!gauge) return null;
      const ab = geo.axes(gauge.radius);
      return {offset: finite(gauge.angle) - finite(model.state?.angle, degrees(gauges[0]?.angle || 0)) * Math.PI / 180,
        angleAt: p => ab[1] ? Math.atan2((geo.cy - p[1]) / ab[1], (p[0] - geo.cx) / ab[0]) :
          (Math.sin(gauge.angle) < 0 ? -1 : 1) * Math.acos(clamp((p[0] - geo.cx) / ab[0], -1, 1))};
    };
    svg.dataset.gauges = JSON.stringify(records);
    svg.dataset.branches = JSON.stringify(branchData);
    svg.dataset.geometry = JSON.stringify({width: geo.width, height: geo.height, cx: geo.cx, cy: geo.cy, focal: geo.focal, radii: geo.radii, compact: geo.compact, referenceScale: geo.referenceScale, trueScale: !geo.illustrated});
    svg.dataset.ready = 'true';
    return {width: geo.width, height: geo.height, gauges: records, branches: branchData, geometry: geo};
  }

  function profile(svg, gauge, options = {}) {
    if (!svg || !gauge) return null;
    const ctx = context(svg), width = widthOf(svg), small = width < 520;
    const height = small ? 280 : 310;
    ctx.options = options; ctx.gauge = gauge; ctx.width = width; ctx.height = height;
    ctx.redraw = () => profile(svg, ctx.gauge, ctx.options);
    size(svg, width, height);
    svg.classList.add('hardy-profile');
    const ink = color(gauge), left = 68, right = Math.max(left + 30, width - 18), top = 65, bottom = height - 52;
    const source = typeof gauge.profile === 'function' ? Array.from({length: 257}, (_, i) => ({angle: TAU * i / 256, value: gauge.profile(TAU * i / 256)})) : gauge.profile || [];
    const data = source.map((p, i) => ({angle: finite(p.angle, i * TAU / Math.max(1, source.length)), value: finite(p.value, NaN)}))
      .filter(p => Number.isFinite(p.value) && p.angle >= 0 && p.angle <= TAU).sort((a, b) => a.angle - b.angle);
    if (data.length && data[0].angle === 0 && data[data.length - 1].angle < TAU - 1e-10) data.push({angle: TAU, value: data[0].value});
    const whole = Math.max(0, finite(gauge.whole));
    const ceiling = Number.isFinite(options.ceiling) ? options.ceiling : null;
    const maximum = Math.max(0, whole, ceiling || 0, ...data.map(p => p.value));
    const ymax = maximum > 0 ? maximum * 1.16 : 1;
    const x = angle => left + angle / TAU * (right - left);
    const y = value => bottom - value / ymax * (bottom - top);
    node(svg, 'title', {}, `${gauge.label || gauge.key}: ${gauge.energy ? 'boundary energy' : 'boundary modulus'} profile`);
    node(svg, 'desc', {}, `Actual values against boundary angle in degrees. The dashed guide is ${guideName(gauge)} ${format(whole)}, using ${gauge.wholeMethod || 'the supplied mathematical model'}. The cursor follows the linked probe. The vertical axis gives the boundary readings on a linear scale. Use the page angle slider for keyboard control.`);
    label(svg, 8, 18, gauge.energy ? 'Boundary energy' : 'Boundary modulus', {'data-axis': 'y', class: 'axis-title'});
    label(svg, 8, 42, `${guideName(gauge)}: ${format(whole)}`, {'data-profile-guide-label': 'true'});
    label(svg, width - 8, 42, `Local: ${format(gauge.local)}`, {'text-anchor': 'end', 'data-profile-local-label': 'true'});
    const defs = node(svg, 'defs'), clipID = `${ctx.id}-profile-clip`;
    const clip = node(defs, 'clipPath', {id: clipID});
    node(clip, 'rect', {x: left, y: top, width: right - left, height: bottom - top});
    const plot = node(svg, 'g', {'clip-path': `url(#${clipID})`});
    for (let i = 0; i < 4; i++) {
      const value = (maximum || 1) * i / 3;
      const yy = y(value);
      line(plot, [left, yy], [right, yy], {stroke: colors.line, 'stroke-width': 1, opacity: 0.55});
      label(svg, left - 9, yy + 4, format(value), {'text-anchor': 'end', 'data-y-tick': value, 'font-size': 12});
    }
    node(svg, 'rect', {x: left, y: top, width: right - left, height: bottom - top, fill: 'none', stroke: colors.line, 'stroke-width': 1, 'data-chart-frame': 'true'});
    if (gauge.energy && gauge.windowWidth) {
      for (const [start, end] of math.angularIntervals(gauge.angle, gauge.windowWidth)) {
        const edge = t => [x(t), y(gauge.measureAt(t))];
        const points = [[x(start), bottom], edge(start),
          ...data.filter(p => p.angle > start && p.angle < end).map(p => [x(p.angle), y(p.value)]),
          edge(end), [x(end), bottom]];
        path(plot, points, {fill:ink, 'fill-opacity':.30, 'data-synthesis-window':gauge.windowEnergy});
      }
    }
    if (ceiling !== null) line(plot, [left, y(ceiling)], [right, y(ceiling)], {stroke: colors.muted, 'stroke-width': 1.4, 'stroke-dasharray': '2 4', 'data-profile-ceiling': ceiling});
    line(plot, [left, y(whole)], [right, y(whole)], {stroke: ink, 'stroke-width': 1.8, 'stroke-dasharray': '6 4', 'data-profile-guide': whole});
    path(plot, data.map(p => [x(p.angle), y(p.value)]), {stroke: ink, 'stroke-width': 2.4, 'data-profile-curve': gauge.key});
    const angle = wrap(finite(options.angle, gauge.angle));
    line(plot, [x(angle), top], [x(angle), bottom], {stroke: colors.ink, 'stroke-width': 1.2, opacity: 0.7, 'data-profile-cursor': angle});
    circle(plot, [x(angle), y(Math.max(0, finite(gauge.local)))], 4.5, {fill: ink, stroke: colors.background, 'stroke-width': 1.5, 'data-profile-point': gauge.key});
    const ticks = small ? [0, 180, 360] : [0, 90, 180, 270, 360];
    for (const tick of ticks) label(svg, x(tick * Math.PI / 180), bottom + 22, `${tick}°`, {'text-anchor': tick === 0 ? 'start' : tick === 360 ? 'end' : 'middle', 'data-x-tick': tick, 'font-size': 12});
    label(svg, (left + right) / 2, height - 8, 'Boundary angle '+(options.angleSymbol || 'θ')+' (degrees)', {'text-anchor': 'middle', class: 'axis-title', 'data-axis': 'x'});
    if (options.onAngle) node(svg, 'rect', {x: left, y: top, width: right - left, height: bottom - top, fill: 'transparent',
      'data-profile-hit': 'true', style: 'touch-action:none;cursor:crosshair'});
    ctx.pick = point => {
      if (point[0] < left || point[0] > right || point[1] < top || point[1] > bottom) return null;
      const offset = Number.isFinite(options.angleOffset) ? options.angleOffset
        : finite(gauge.angle) - finite(options.baseAngle, degrees(gauge.angle)) * Math.PI / 180;
      return {offset, angleAt: p => clamp((p[0] - left) / (right - left), 0, 1) * TAU};
    };
    svg.dataset.profile = JSON.stringify({key: gauge.key, whole, local: gauge.local, angle, energy: Boolean(gauge.energy), samples: data.length, ceiling, ymax});
    svg.dataset.ready = 'true';
    return {width, height, whole, angle, ymax, sampleCount: data.length};
  }

  global.HardyScenes = Object.freeze({render, profile});
})(typeof window === 'undefined' ? globalThis : window);
