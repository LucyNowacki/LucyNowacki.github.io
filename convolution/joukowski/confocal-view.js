/* Draw the Joukowski plane in the selected schematic or Euclidean view. */
(function (root, make) {
  const view = make();
  if (typeof module === 'object' && module.exports) module.exports = view;
  else root.ConfocalView = view;
})(globalThis, function () {
  'use strict';
  const selector = 'select[data-confocal-size]';
  const allowedModes = ['illustration', '1', '2', '3'];
  let drawingMode = typeof document !== 'undefined' &&
    document.documentElement.hasAttribute('data-ellipse-illustration') ? 'illustration' : '1';

  // A comparison has either two or three nested rims. Distribute the extra
  // space by the log gaps. At contact the extra space vanishes continuously.
  // Once a gap is open its own allowance stays fixed, so moving a different
  // slider cannot rescale a stationary cone on the opposite rim.
  function gapProfile(radii) {
    if (!radii || radii.length < 2) return null;
    const levels = [...new Set(radii)].sort((a, b) => a - b);
    if (levels.length < 2) return null;
    const ease = x => 1 - (1 - Math.min(1, x)) ** 3;
    // In a three-rim diagram either legal gap can be as small as 0.001
    // in the radius parameter. Give it room even beside a very wide gap.
    // Both parts of the easing vanish at contact and level off smoothly.
    const opening = levels.length > 2
      ? width => .68 * ease(width / .001) + .32 * ease(width / .025)
      : width => ease(width / .025);
    const spans = levels.slice(1).map((outer, i) => {
      const inner = levels[i], width = Math.log(outer / inner);
      return {inner, outer, width, share: opening(width)};
    });
    const total = spans.reduce((sum, gap) => sum + gap.share, 0);
    const extent = Math.log(levels.at(-1) / levels[0]);
    const depth = (spans.length > 1 ? .74 : .54) * opening(extent);
    return radius => {
      let offset = 0;
      for (const {inner, outer, width, share} of spans) {
        if (radius >= outer) continue;
        if (radius <= inner) offset += share;
        else {
          // As in the films, interpolate on the log-radius scale with a
          // strictly increasing odd cubic through both ends and the midpoint.
          const d = 2 * Math.log(radius / inner) / width - 1;
          offset += share * (.5 - .19*d - .31*d*d*d);
        }
      }
      return 1 - depth * offset / total;
    };
  }

  function create({scale, compact, mode = drawingMode, transitionRadius = 1.5, radii}) {
    const selected = compact === undefined ? String(mode) : (compact ? '3' : '1');
    const illustrated = selected === 'illustration';
    const referenceScale = scale / (illustrated ? 1 : Number(selected));
    const gaps = illustrated && gapProfile(radii);
    // A positive transition width keeps the schematic focal segment continuous at radius one.
    const cutoff = Math.max(1.15, Math.min(1.5, transitionRadius));

    function scaleOnRim(radius) {
      if (!illustrated) return referenceScale;
      const exterior = Math.max(radius, 1 / radius);
      const t = Math.min(1, (exterior - 1) / (cutoff - 1));
      const smooth = t * t * (3 - 2 * t);
      // The same multiplier acts on both axes, the tangent, the probes
      // and all interior images. Radius one always gives the same segment.
      return referenceScale * (0.5 + 0.5 * smooth * (gaps ? gaps(exterior) : 1));
    }

    function axes(radius) {
      const unit = scaleOnRim(radius);
      return [unit * (radius + 1 / radius) / 2,
        unit * (radius - 1) * (1 + 1 / radius) / 2];
    }
    function at(radius, t) {
      const [a, b] = axes(radius);
      return [a * Math.cos(t), b * Math.sin(t)];
    }
    function tangent(radius, t) {
      const [a, b] = axes(radius);
      return [-a * Math.sin(t), b * Math.cos(t)];
    }
    function point(x, y) {
      if (!illustrated) return [referenceScale * x, referenceScale * y];
      if (y === 0 && Math.abs(x) <= 1) return [referenceScale * x / 2, 0];
      const a = Math.max(1, (Math.hypot(x - 1, y) + Math.hypot(x + 1, y)) / 2);
      const radius = a + Math.sqrt((a - 1) * (a + 1));
      const unit = scaleOnRim(radius);
      return [unit * x, unit * y];
    }
    return {focal: scaleOnRim(1), referenceScale, illustrated, axes, at, tangent, point};
  }

  // Connect the two displayed probes themselves, even as a turn crosses
  // zero or the active radius changes. The bend belongs only to the path.
  function operatorPath(geo, from, to, bend = 0) {
    const start = geo.axes(from.radius), end = geo.axes(to.radius);
    const delta = to.angle - from.angle;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    return Array.from({length: 89}, (_, i) => {
      if (i === 0) return geo.at(from.radius, from.angle);
      if (i === 88) return geo.at(to.radius, to.angle);
      const u = i / 88;
      const t = from.angle + u * turn + bend * Math.sin(Math.PI * u);
      const a = start[0] + u * (end[0] - start[0]);
      const b = start[1] + u * (end[1] - start[1]);
      return [geo.cx + a * Math.cos(t), geo.cy - b * Math.sin(t)];
    });
  }

  // A schematic meter. Its central bar is the measured value at the probe.
  // Each side follows the normal at its own bin boundary in the screen plane.
  function hardyBars({angle, halfAngle, peak, heightAt, pointAt, normalAt, count = 13}) {
    const base = [], normal = [];
    for (let i = 0; i <= 2 * count; i++) {
      const t = angle + halfAngle * (i / count - 1);
      base.push(pointAt(t));
      const [nx, ny] = normalAt(t);
      const length = Math.hypot(nx, ny) || 1;
      normal.push([nx / length, ny / length]);
    }
    return Array.from({length: count}, (_, i) => {
      const u = (2 * i + 1 - count) / count;
      const readingHeight = heightAt ? heightAt(angle + halfAngle*u) : peak;
      const height = readingHeight * Math.exp(-0.5 * (u / 0.38) ** 2);
      const indices = [2 * i, 2 * i + 1, 2 * i + 2];
      const top = indices.map(j => [base[j][0] + height * normal[j][0],
        base[j][1] + height * normal[j][1]]);
      return {height, points: [...indices.map(j => base[j]), ...top.reverse()]};
    });
  }

  function drawHardyBars(parent, {ink, small = false, ...geometry}) {
    const ns = 'http://www.w3.org/2000/svg';
    const bars = hardyBars(geometry);
    for (const [i, bar] of bars.entries()) {
      const face = parent.ownerDocument.createElementNS(ns, 'path');
      const d = bar.points.map(([x, y], j) => (j ? 'L' : 'M') + x + ' ' + y).join(' ') + ' Z';
      const centre = i === (bars.length - 1) / 2;
      for (const [name, value] of Object.entries({d, fill: ink, stroke: ink,
        'fill-opacity': centre ? 0.48 : 0.28, 'stroke-width': bar.height === 0 ? 0 : small ? 0.65 : 0.95,
        'stroke-linejoin': 'round', 'data-hardy-bin': i, 'data-bin-height': bar.height})) {
        face.setAttribute(name, value);
      }
      parent.appendChild(face);
    }
  }

  // A single depth that fits the cone at every angle on this displayed rim.
  // The two nested support functions differ by (h_o²-h_i²)/(h_o+h_i).
  // Bounding numerator below and denominator above gives the clearance.
  function coneCapacity([a,b], innerAxes) {
    if (!(a > 0 && b > 0)) return 0;
    const [ai,bi] = innerAxes || [0,0];
    const clearance = innerAxes
      ? Math.min((a-ai)*(a+ai),(b-bi)*(b+bi)) / (a+ai)
      : b;
    // The inward normal plus a tangential slope up to 0.30 intersects
    // this ellipse again after at least the following normal depth.
    const chord = 2*b*b / (a*(1+0.30**2));
    return 0.82*Math.max(0,Math.min(clearance,chord));
  }
  function coneClip(defs, id, [cx,cy], [rx,ry], innerAxes) {
    const add=(parent,tag,attrs)=>{
      const n=defs.ownerDocument.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [key,value] of Object.entries(attrs)) n.setAttribute(key,value);
      parent.appendChild(n);
      return n;
    };
    add(add(defs,'clipPath',{id}),'ellipse',{cx,cy,rx,ry});
    const attrs={'clip-path':'url(#'+id+')'};
    if(innerAxes && innerAxes[1]>0){
      const box={x:cx-rx,y:cy-ry,width:2*rx,height:2*ry};
      const mask=add(defs,'mask',{id:id+'-gap',maskUnits:'userSpaceOnUse',...box});
      add(mask,'rect',{...box,fill:'white'});
      add(mask,'ellipse',{cx,cy,rx:innerAxes[0],ry:innerAxes[1],fill:'black'});
      attrs.mask='url(#'+id+'-gap)';
    }
    return attrs;
  }

  // Project each branch image of the outer boundary with the same map as its moving point.
  function drawBranchLoci(parent, rho, project, minusInk, plusInk) {
    const a=(rho+1/rho)/2, b=(rho-1/rho)/2;
    for (const sign of [-1,1]) {
      const vertices=[];
      for (let i=0; i<240; i++) {
        const t = 2*Math.PI*i/240;
        vertices.push(project([(a*Math.cos(t)+sign)/2, b*Math.sin(t)/2]));
      }
      const trace=parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg','path');
      const attrs={d:'M'+vertices.join(' L')+' Z',fill:'none',stroke:sign<0?minusInk:plusInk,
        'stroke-width':0.9,'stroke-opacity':0.55,'pointer-events':'none','data-branch-locus':sign<0?'minus':'plus'};
      for (const [key,value] of Object.entries(attrs)) trace.setAttribute(key,value);
      parent.appendChild(trace);
    }
  }

  // At radius one the three Joukowski traces and both affine images are real.
  function drawAffineIntervalLimit(svg, geo, sourceX) {
    const ns = 'http://www.w3.org/2000/svg';
    const group = svg.ownerDocument.createElementNS(ns, 'g');
    group.setAttribute('data-interval-limit', '');
    svg.appendChild(group);
    function mark(tag, attributes, text) {
      const node = svg.ownerDocument.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
      if (text !== undefined) node.textContent = text;
      group.appendChild(node);
      return node;
    }
    const y=geo.cy, project=x=>geo.cx+geo.focal*x;
    const left=project(-1), right=project(1);
    for (const key of ['s','r','rho']) {
      mark('line', {x1:left,x2:right,y1:y,y2:y,'data-boundary':key,'data-radius':1});
    }
    drawFocalGuide(group, geo, '#fb7892');
    const common = {'font-size':12,'text-anchor':'middle'};
    const value=x=>Number(x.toFixed(3)).toString().replace('-', '−');
    const minus=(sourceX-1)/2, plus=(sourceX+1)/2;
    const images=[{name:'minus', sign:'−', x:minus, end:-1, ink:'#60e0f3'},
                  {name:'plus', sign:'+', x:plus, end:1, ink:'#ff82cc'}];
    for (const image of images) {
      const x=project(image.x);
      mark('line',{x1:geo.cx,x2:project(image.end),y1:y,y2:y,stroke:image.ink,
        'stroke-width':2,'data-branch-locus':image.name});
      const attrs={fill:image.ink,stroke:'#181224','stroke-width':1,'data-real':image.x,
        'data-imag':0,'data-branch-point':image.name};
      if (image.name==='minus') mark('circle',{...attrs,cx:x,cy:y,r:4.5});
      else mark('polygon',{...attrs,points:[[x,y-5],[x+5,y],[x,y+5],[x-5,y]].join(' ')});
      const halfCentre=geo.cx+image.end*Math.max(45,geo.focal/2);
      mark('text',{...common,x:halfCentre,y:y+34,fill:image.ink},'τ'+image.sign+' = '+value(image.x));
    }
    const x=project(sourceX);
    mark('circle',{cx:x,cy:y,r:7,fill:'none',stroke:'#ffd079','stroke-width':1.5,
      'data-branch-origin':'','data-argument':'omega','data-real':sourceX,'data-imag':0});
    mark('text',{...common,x,y:y-14,fill:'#ffd079'},'ω = '+value(sourceX));
    return images.map((im,i)=>({sign:i===0?-1:1,source:[sourceX,0],target:[im.x,0],
      displaySource:[x,y],displayTarget:[project(im.x),y]}));
  }

  // Keep the finite size of the symbol and arrowhead inside the receiving rim.
  // The leader and the centre of the symbol end at the exact projected branch image.
  function drawBranchLanding(parent, geo, radius, target, control, sign, point, ink, headInk, id) {
    const ns = 'http://www.w3.org/2000/svg';
    function add(to, tag, attrs) {
      const node = parent.ownerDocument.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      to.appendChild(node);
      return node;
    }
    const [rx, ry] = geo.axes(radius);
    const clip = add(add(parent, 'defs', {}), 'clipPath', {id, clipPathUnits:'userSpaceOnUse'});
    add(clip, 'ellipse', {cx:geo.cx, cy:geo.cy, rx, ry});
    const group = add(parent, 'g', {'clip-path':'url(#'+id+')'});
    const [x,y] = target;
    const dx=x-control[0], dy=y-control[1], length=Math.hypot(dx,dy);
    if (length > 0) {
      const u=dx/length, v=dy/length, backX=x-8*u, backY=y-8*v;
      add(group,'polygon',{points:[[x,y],[backX-2.7*v,backY+2.7*u],[backX+2.7*v,backY-2.7*u]].join(' '), fill:headInk});
    }
    const attrs={fill:ink,'data-branch-point':sign<0?'minus':'plus','data-real':point[0],'data-imag':point[1]};
    if (sign<0) add(group,'circle',{cx:x,cy:y,r:4.5,...attrs});
    else add(group,'polygon',{points:[[x,y-5.5],[x+5.5,y],[x,y+5.5],[x-5.5,y]].join(' '),...attrs});
  }

  // The boundary at circle radius one is the segment between the displayed endpoints.
  function drawFocalGuide(parent, {cx, cy, focal}, color) {
    const ns = 'http://www.w3.org/2000/svg';
    const group = parent.ownerDocument.createElementNS(ns, 'g');
    group.setAttribute('data-focal-segment', '');
    group.setAttribute('pointer-events', 'none');
    parent.appendChild(group);

    function mark(tag, attributes, text) {
      const element = parent.ownerDocument.createElementNS(ns, tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
      if (text !== undefined) element.textContent = text;
      group.appendChild(element);
    }
    const left = cx - focal;
    const right = cx + focal;
    mark('title', {}, 'The marked points are −1 and 1. At circle radius 1 the ellipse traces this whole interval.');
    mark('line', {x1: left, x2: right, y1: cy, y2: cy, stroke: color,
      'stroke-width': 2.5, 'stroke-linecap': 'butt', 'data-interval-guide': ''});
    for (const [x, endpoint] of [[left, -1], [right, 1]]) {
      mark('circle', {cx: x, cy, r: 2.3, fill: color, 'data-interval-end': endpoint});
      mark('text', {x, y: cy + 13, fill: color, 'text-anchor': 'middle',
        'font-size': 10, 'paint-order': 'stroke', 'stroke-width': 3, 'stroke-linejoin': 'round',
        stroke: 'var(--panel, #21152e)', 'data-interval-label': endpoint}, endpoint < 0 ? '−1' : '1');
    }
  }

  if (typeof document !== 'undefined') {
    function syncControls(container) {
      if (container.matches?.(selector)) container.value = drawingMode;
      for (const select of container.querySelectorAll(selector)) select.value = drawingMode;
      for (const checkbox of container.querySelectorAll('input[data-confocal-compact]')) {
        checkbox.checked = drawingMode === '3';
      }
    }
    document.addEventListener('change', event => {
      const field = event.target;
      if (field.matches(selector)) {
        if (!allowedModes.includes(field.value)) return;
        drawingMode = field.value;
      } else if (field.matches('input[data-confocal-compact]')) {
        drawingMode = field.checked ? '3' : '1';
      } else return;
      syncControls(document);
      window.dispatchEvent(new Event('confocal-view-change'));
    });
    syncControls(document);
    // Several proof steps mount their HTML controls after the first paint.
    new MutationObserver(records => {
      for (const record of records) for (const added of record.addedNodes) {
        if (added.nodeType === 1 && added.namespaceURI === 'http://www.w3.org/1999/xhtml') {
          if (added.tagName === 'OPTION' && added.parentElement?.matches(selector)) {
            added.parentElement.value = drawingMode;
          } else if (added.tagName === 'SELECT' || added.childElementCount) syncControls(added);
        }
      }
    }).observe(document.documentElement, {childList: true, subtree: true});
  }
  return {create, operatorPath, coneCapacity, coneClip, drawFocalGuide, drawAffineIntervalLimit, drawBranchLoci, drawBranchLanding, hardyBars, drawHardyBars,
    get mode() { return drawingMode; },
    get divisor() { return drawingMode === 'illustration' ? 1 : Number(drawingMode); },
    get compact() { return drawingMode === '3'; }};
});
