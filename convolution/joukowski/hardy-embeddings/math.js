/* Hardy embeddings: finite polynomial illustrations of
 * convergence_legendre_EDMD_dist.tex, legEDMD:sec-two-embeddings-rows-dist.
 * Hardy means use angular measure dtheta/(2*pi), not arclength. P_N keeps
 * Legendre degrees n<N; it is not the Hardy-orthogonal projector P_N^X.
 * Parseval and positive-vertex maxima are exact identities evaluated in
 * binary64. Synthesis maxima and ellipse perimeters are numerical samples.
 * None of these floating-point calculations is a certified enclosure.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HardyMath = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TAU = 2 * Math.PI;
  const PROFILE_SAMPLES = 256;
  const SUP_SAMPLES = 4096;
  const MAX_DEGREE = 47;
  const KINDS = ['synthesis', 'j2', 'jinf', 'transfer'];
  const PARTS = ['full', 'prefix', 'tail'];
  const DEFAULTS = Object.freeze({
    synthesis: Object.freeze({ R: 2, r: 1.5, N: 8, angle: 40, phase: 0, amplitude: 1, family: 'packet', part: 'tail' }),
    j2: Object.freeze({ R: 2.2, r: 1.4, N: 4, angle: 135, amplitude: 1, family: 'packet', part: 'tail' }),
    jinf: Object.freeze({ R: 2.2, r: 1.4, N: 4, angle: 135, amplitude: 1, family: 'packet', part: 'full' }),
    transfer: Object.freeze({ rho: 2, image: 0.22, hardy: 0.465, N: 8, angle: 315, amplitude: 1, family: 'packet', part: 'full' })
  });
  const LIMITS = Object.freeze({
    R: [1.35, 3], r: [1.05, 2.92], radiusGap: 0.08,
    amplitude: [0, 2], angle: [0, 360], rho: [1.6, 3],
    image: [0.06, 0.7], hardy: [0.1, 0.9],
    synthesisN: [0, 48], embeddingN: [0, 9], transferN: [0, 48]
  });
  const alpha = [1];
  for (let j = 1; j <= MAX_DEGREE; j++) alpha.push(alpha[j - 1] * (2 * j - 1) / (2 * j));
  const finite = (value, fallback) => typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const magnitude = z => Math.hypot(z[0], z[1]);
  const multiply = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const scaleCoefficients = (c, scale) => c.map(z => [z[0] * scale, z[1] * scale]);

  // For z=(w+1)/2, |z-1|+|z+1| = (|w-1|+|w+3|)/2 <= a(rho)+1.
  // Equality holds at the right real vertex. Reflection gives the other branch.
  const affineRadiusMargin = .001;
  function affineImageThreshold(rho) {
    // Near the focal segment a_rho - 1 is quadratic in rho - 1.
    if (rho < 1.1) {
      const h = (rho - 1) / (2 * Math.sqrt(2 * rho));
      return 1 + 2 * h * (h + Math.hypot(1, h));
    }
    const a = (axes(rho)[0] + 1) / 2;
    return a + Math.sqrt((a - 1) * (a + 1));
  }
  function affineBranchesInside(s, rho) {
    return Number.isFinite(s) && Number.isFinite(rho) && rho >= 1 && s > affineImageThreshold(rho);
  }
  function affineExampleRadii() {
    const r = 1.85, rho = 2, threshold = affineImageThreshold(rho);
    return {s: threshold + .3 * (r - threshold), r, rho};
  }
  function affineRadiusRanges(raw) {
    // Keep open mathematical endpoints reachable as *strictly interior* slider settings.
    const {s, r, rho} = repairAffineRadii(raw);
    if (rho === 1) return {s:[1,1], r:[1,1], rho:[1,1]};
    const margin = radiusGapAt(rho);
    const inner = s - margin;
    const a = inner + 1 / inner - 1;
    const outerLimit = a + Math.sqrt((a - 1) * (a + 1));
    return {
      s: [Math.min(s, affineImageThreshold(rho) + margin), Math.max(s, r - margin)],
      r: [Math.min(r, s + margin), Math.max(r, rho - margin)],
      rho: [Math.min(rho, Math.max(LIMITS.rho[0], r + margin)), Math.max(rho, Math.min(LIMITS.rho[1], outerLimit))]
    };
  }
  // For the geometry lab the inner boundary may reach the focal segment.
  // The strict theorem still uses admissibleExampleRadii and the branch threshold.
  function explorationRadiusRanges({s, r, rho}) {
    const gap = .001;
    return {s: [1, r - gap], r: [s + gap, rho - gap],
      rho: [Math.max(LIMITS.rho[0], r + gap), LIMITS.rho[1]]};
  }
  function explorableExampleRadii(raw) {
    if (!raw || ![raw.s, raw.r, raw.rho].every(Number.isFinite)) return false;
    const ranges = explorationRadiusRanges(raw);
    return Object.entries(ranges).every(([key,[lo,hi]]) =>
      raw[key] >= lo - 1e-12 && raw[key] <= hi + 1e-12) && raw.s >= 1;
  }
  function admissibleExampleRadii(raw) {
    if (!raw || ![raw.s, raw.r, raw.rho].every(Number.isFinite) ||
        raw.rho <= 1 || raw.rho > LIMITS.rho[1] || !affineBranchesInside(raw.s, raw.rho)) return false;
    // Allow arithmetic roundoff at a slider endpoint while keeping the display
    // margin between each pair of neighbouring radii, including exact contact.
    if (!(raw.s < raw.r && raw.r < raw.rho)) return false;
    const requiredGap = radiusGapAt(raw.rho) - 1e-12;
    return raw.s - affineImageThreshold(raw.rho) >= requiredGap &&
      raw.r - raw.s >= requiredGap && raw.rho - raw.r >= requiredGap;
  }
  function radiusGapAt(rho) {
    return Math.min(affineRadiusMargin, (rho - affineImageThreshold(rho)) / 4);
  }
  const segmentRadii = () => ({s:1, r:1, rho:1});
  function mappedSliderRanges() {
    const max = LIMITS.rho[1];
    return {s:[1, max - 2 * affineRadiusMargin], r:[1, max - affineRadiusMargin], rho:[1, max]};
  }
  // Display precision near 1 must still resolve a positive semimajor-axis gap.
  // A 10^-6 radius increment leaves that gap above double-precision roundoff.
  const firstOpenRadius = 1.000001;
  function limitsAt(rho) {
    const gap = radiusGapAt(rho), threshold = affineImageThreshold(rho);
    return {s:[threshold + gap, rho - 2 * gap], r:[threshold + 2 * gap, rho - gap]};
  }
  function repairAffineRadii(raw) {
    if (!raw || ![raw.s, raw.r, raw.rho].every(Number.isFinite)) return affineExampleRadii();
    if (raw.s === 1 && raw.r === 1 && raw.rho === 1) return segmentRadii();
    if (admissibleExampleRadii(raw)) return {s:raw.s, r:raw.r, rho:raw.rho};
    const rho = clamp(raw.rho <= 1 ? LIMITS.rho[0] : raw.rho, firstOpenRadius, LIMITS.rho[1]);
    const bounds = limitsAt(rho);
    const s = clamp(raw.s, ...bounds.s);
    const r = clamp(raw.r, s + radiusGapAt(rho), bounds.r[1]);
    return {s, r, rho};
  }
  function coupledAffineRadii(current, key, requested) {
    const previous = repairAffineRadii(current), ranges = mappedSliderRanges();
    if (!Object.hasOwn(ranges,key) || !Number.isFinite(requested)) return previous;
    if (requested <= 1) return segmentRadii();
    const value = clamp(requested, firstOpenRadius, ranges[key][1]);
    if (key === 'rho') {
      const seed = previous.rho === 1 ? affineExampleRadii() : previous;
      const scale = previous.rho === 1 ? (value - 1) / (seed.rho - 1) : 1;
      return repairAffineRadii({s:1 + (seed.s-1)*scale, r:1 + (seed.r-1)*scale, rho:value});
    }
    const seed = previous.rho === 1 ? affineExampleRadii() : previous;
    const scale = previous.rho === 1 ? (value - 1) / (seed[key] - 1) : 1;
    let rho = clamp(1 + (seed.rho - 1) * scale, firstOpenRadius, ranges.rho[1]);
    const [lower,upper] = limitsAt(rho)[key];
    if (value < lower || value > upper) {
      // Both feasible endpoints increase with rho. Retain the outer radius
      // whenever possible; otherwise move it to the nearest feasible value.
      const lowering = value < lower;
      let lo = lowering ? 1 : rho, hi = lowering ? rho : ranges.rho[1];
      for (let k=0; k<54; k++) {
        const mid = (lo + hi) / 2;
        if (limitsAt(mid)[key][lowering ? 0 : 1] < value) lo = mid;
        else hi = mid;
      }
      rho = lowering ? lo : hi;
    }
    const gap = radiusGapAt(rho), bounds = limitsAt(rho);
    const s = key === 's' ? value : clamp(1 + (seed.s-1)*scale, bounds.s[0], value - gap);
    const r = key === 'r' ? value : clamp(1 + (seed.r-1)*scale, value + gap, bounds.r[1]);
    return {s, r, rho};
  }

  function sanitize(kind, input) {
    if (!KINDS.includes(kind)) throw new RangeError('Unknown Hardy lesson: ' + kind);
    const raw = input && typeof input === 'object' ? input : {};
    const defaults = DEFAULTS[kind];
    const state = Object.assign({}, defaults);
    state.amplitude = clamp(finite(raw.amplitude, defaults.amplitude), 0, 2);
    state.angle = clamp(finite(raw.angle, defaults.angle), 0, 360);
    if (kind === 'synthesis') state.phase = clamp(finite(raw.phase, defaults.phase), 0, 360);
    state.family = raw.family === 'constant' ? 'constant' : 'packet';
    state.part = PARTS.includes(raw.part) ? raw.part : defaults.part;
    state.N = Math.round(clamp(finite(raw.N, defaults.N), 0, kind === 'j2' || kind === 'jinf' ? 9 : 48));
    if (kind === 'transfer') {
      state.rho = clamp(finite(raw.rho, defaults.rho), 1.6, 3);
      state.image = clamp(finite(raw.image, defaults.image), 0.06, 0.7);
      state.hardy = clamp(finite(raw.hardy, defaults.hardy), 0.1, 0.9);
      // This lesson is explicitly the affine P_2 example, independently of
      // packet/constant and truncation selectors used by the other lessons.
      state.family = 'packet';
      state.part = 'full';
      state.geometryOnly = raw.geometryOnly === true && explorableExampleRadii(raw.boundaryRadii);
      if (raw.boundaryRadii) {
        const {s, r, rho} = state.geometryOnly ? raw.boundaryRadii : repairAffineRadii(raw.boundaryRadii);
        Object.assign(state, {s, r, rho});
        state.boundaryRadii = {s, r, rho};
        if (rho === 1) state.geometryOnly = true;
        state.s0 = affineImageThreshold(rho);
        state.image = rho === 1 ? 0 : (s - state.s0) / (rho - state.s0);
        state.hardy = rho === 1 ? 0 : (r - s) / (rho - s);
      } else {
        state.s0 = affineImageThreshold(state.rho);
        state.s = state.s0 + state.image * (state.rho - state.s0);
        state.r = state.s + state.hardy * (state.rho - state.s);
      }
      state.R = state.rho;
    } else {
      state.R = clamp(finite(raw.R, defaults.R), 1.35, 3);
      state.r = clamp(finite(raw.r, defaults.r), 1.05, state.R - 0.08);
    }
    return state;
  }

  function axes(radius) {
    if (!Number.isFinite(radius) || radius < 1) throw new RangeError('Ellipse radius must be finite and at least one.');
    return [(radius + 1 / radius) / 2, (radius - 1 / radius) / 2];
  }
  function gamma(radius, angle) {
    const a = axes(radius);
    return [a[0] * Math.cos(angle), a[1] * Math.sin(angle)];
  }
  function complexCoefficients(coefficients) {
    if (!Array.isArray(coefficients) || coefficients.length > MAX_DEGREE + 1) throw new RangeError('Expected at most 48 Legendre coefficients.');
    return coefficients.map(z => {
      const pair = typeof z === 'number' ? [z, 0] : Array.isArray(z) ? [z[0], z[1]] : [z && z.re, z && z.im];
      if (!pair.every(Number.isFinite)) throw new TypeError('Coefficients must be finite real numbers or complex pairs.');
      return pair;
    });
  }

  // Combine coincident Laurent frequencies before taking squared moduli.
  function packet(coefficients, radius) {
    axes(radius);
    const c = complexCoefficients(coefficients);
    const degree = Math.max(0, c.length - 1);
    const b = Array.from({ length: 2 * degree + 1 }, () => [0, 0]);
    c.forEach((z, n) => {
      for (let j = 0; j <= n; j++) {
        const k = n - 2 * j;
        const factor = alpha[j] * alpha[n - j] * radius ** k;
        b[k + degree][0] += z[0] * factor;
        b[k + degree][1] += z[1] * factor;
      }
    });
    return { radius, degree, offset: degree, coefficients: b, positive: c.every(z => z[0] >= 0 && z[1] === 0) };
  }
  function packetValue(p, angle) {
    const cosine = Math.cos(angle), sine = Math.sin(angle);
    let x = Math.cos(-p.degree * angle), y = Math.sin(-p.degree * angle);
    let re = 0, im = 0;
    for (const z of p.coefficients) {
      re += z[0] * x - z[1] * y;
      im += z[0] * y + z[1] * x;
      const nextX = x * cosine - y * sine;
      y = x * sine + y * cosine;
      x = nextX;
    }
    return [re, im];
  }
  const energy = p => p.coefficients.reduce((total, z) => total + z[0] * z[0] + z[1] * z[1], 0);
  function supremum(p, samples) {
    if (p.positive) return p.coefficients.reduce((total, z) => total + z[0], 0);
    let maximum = 0;
    const count = samples || SUP_SAMPLES;
    for (let j = 0; j < count; j++) maximum = Math.max(maximum, magnitude(packetValue(p, TAU * j / count)));
    return maximum;
  }
  function evaluate(coefficients, z) {
    if (!Array.isArray(z) || !z.every(Number.isFinite) || z.length !== 2) throw new TypeError('Expected a finite complex point [re, im].');
    const c = complexCoefficients(coefficients);
    let previous = [1, 0], current = z.slice(), result = [0, 0];
    c.forEach((coefficient, n) => {
      const term = multiply(coefficient, n === 0 ? previous : current);
      result[0] += term[0]; result[1] += term[1];
      if (n >= 1) {
        const product = multiply(z, current);
        const next = [((2 * n + 1) * product[0] - n * previous[0]) / (n + 1), ((2 * n + 1) * product[1] - n * previous[1]) / (n + 1)];
        previous = current; current = next;
      }
    });
    return result;
  }
  function sums(q, N) {
    if (!Number.isFinite(q) || q < 0 || q >= 1 || !Number.isInteger(N) || N < 0) throw new RangeError('Scalar sums require 0<=q<1 and an integer N>=0.');
    let S = 0, power = 1;
    for (let n = 0; n < N; n++) { S += (2 * n + 1) * power; power *= q; }
    const gap = 1 - q;
    return { S, T: q ** N * ((2 * N + 1) / gap + 2 * q / gap ** 2), total: (1 + q) / gap ** 2 };
  }
  const perimeterCache = new Map();
  function perimeter(radius) {
    if (perimeterCache.has(radius)) return perimeterCache.get(radius);
    const [a, b] = axes(radius);
    let result = 0;
    for (let j = 0; j < 2048; j++) {
      const t = TAU * (j + 0.5) / 2048;
      result += Math.hypot(a * Math.sin(t), b * Math.cos(t));
    }
    result *= TAU / 2048;
    if (perimeterCache.size > 64) perimeterCache.clear();
    perimeterCache.set(radius, result);
    return result;
  }
  function constants(radius) {
    if (!Number.isFinite(radius) || radius <= 1) throw new RangeError('Hardy constants require radius >1.');
    const length = perimeter(radius);
    const Cinf = length / (Math.PI * (radius - 1 / radius));
    return {
      C2: Math.sqrt((radius ** 2 + radius ** -2) / (radius ** 2 - radius ** -2)),
      Cinf, CinfApprox: Cinf, CinfSafe: (radius + 1 / radius) / (radius - 1 / radius),
      perimeter: length, perimeterApprox: length, perimeterSamples: 2048, Jinf: 1
    };
  }
  function split(coefficients, N) {
    return {
      full: coefficients.map(z => z.slice()),
      prefix: coefficients.map((z, n) => n < N ? z.slice() : [0, 0]),
      tail: coefficients.map((z, n) => n >= N ? z.slice() : [0, 0])
    };
  }
  // The d-th coefficient of |F|² is the autocorrelation at frequency difference d.
  function energyHarmonics(packet) {
    const coefficients = packet.coefficients;
    return coefficients.map((_, difference) => {
      let real = 0, imaginary = 0;
      for (let k = difference; k < coefficients.length; k++) {
        const [a, b] = coefficients[k];
        const [c, d] = coefficients[k - difference];
        real += a * c + b * d;
        imaginary += b * c - a * d;
      }
      return [real, imaginary];
    });
  }

  function arcEnergy(harmonics, center, width) {
    const whole = harmonics[0][0];
    if (!width) return 0;
    if (width >= TAU) return whole;
    let result = whole * width / TAU;
    for (let d = 1; d < harmonics.length; d++) {
      const [real, imaginary] = harmonics[d];
      const valueAtCenter = real * Math.cos(d * center) - imaginary * Math.sin(d * center);
      result += 2 * Math.sin(d * width / 2) / (Math.PI * d) * valueAtCenter;
    }
    // At a zero, evaluation of the finite trigonometric sum can cancel to roundoff.
    return Math.max(0, Math.min(whole, result));
  }

  function angularIntervals(center, width) {
    if (width >= TAU) return [[0, TAU]];
    const start = ((center-width/2)%TAU + TAU)%TAU;
    const end = start + width;
    return end <= TAU ? [[start, end]] : [[start, TAU], [0, end - TAU]];
  }

  // One numerical unit always occupies half the available scale. The
  // logarithmic argument keeps small tails and large energies distinguishable.
  function meterLength(value, small, room = Infinity) {
    if (!(value > 0) || !Number.isFinite(value) || !(room > 0)) return 0;
    const extent = Math.min(small ? 44 : 72, room);
    return extent * (0.5 + Math.atan(Math.log(value) / 2) / Math.PI);
  }
  function gauge(key, label, radius, angle, isEnergy, coefficients, colorKey, knownSupremum, boundaryPacket) {
    const p = boundaryPacket || packet(coefficients, radius);
    const norm = knownSupremum === undefined ? (!isEnergy ? supremum(p) : 0) : knownSupremum;
    const measure = t => { const v = magnitude(packetValue(p, t)); return isEnergy ? v * v : v; };
    return {
      key, label, radius, angle, energy: isEnergy, colorKey,
      measureAt: measure,
      local: measure(angle), whole: isEnergy ? energy(p) : norm,
      reference: 1,
      profile: Array.from({ length: PROFILE_SAMPLES }, (_, j) => ({ angle: TAU * j / PROFILE_SAMPLES, value: measure(TAU * j / PROFILE_SAMPLES) })),
      wholeMethod: isEnergy ? 'Laurent Parseval mean' : p.positive ? 'exact positive-vertex maximum' : '4096-angle sampled maximum',
      units: isEnergy ? 'squared modulus' : 'modulus'
    };
  }
  function coefficientInfo(c, state, majorants) {
    return {
      coefficients: c.map(z => z.slice()), complexCoefficients: c.map(z => z.slice()),
      terms: c.map((z, n) => ({ n, re: z[0], im: z[1], magnitude: magnitude(z), retained: n < state.N, majorant: majorants[n], targetMajorant: majorants[n] * state.r ** n })),
      retained: { count: Math.min(state.N, c.length), available: c.length, maxDegree: c.length - 1, indices: c.map((_, n) => n).filter(n => n < state.N) }
    };
  }
  function computeEmbedding(kind, state) {
    const angle = state.angle * Math.PI / 180;
    const raw = Array.from({ length: 9 }, (_, n) => [state.family === 'constant' ? (n === 0 ? 1 : 0) : 0.45 ** n, 0]);
    const rawSource = packet(raw, state.R);
    const normalizer = kind === 'j2' ? Math.sqrt(energy(rawSource)) : supremum(rawSource);
    const unit = scaleCoefficients(raw, 1 / normalizer);
    const c = scaleCoefficients(unit, state.amplitude);
    const selected = split(c, state.N);
    const parts = {};
    for (const part of PARTS) {
      const p = packet(selected[part], state.r);
      parts[part] = kind === 'j2' ? supremum(p) : Math.sqrt(energy(p));
    }
    const q = state.r / state.R, scalar = sums(q, state.N), C = constants(state.R);
    const normBounds = multiplier => ({
      full: kind === 'jinf' ? state.amplitude : state.amplitude * multiplier * scalar.total,
      prefix: state.amplitude * multiplier * scalar.S,
      tail: state.amplitude * multiplier * scalar.T
    });
    const multiplier = kind === 'j2' ? C.C2 : C.Cinf;
    const outer = packet(c, state.R);
    const sourceNorm = kind === 'j2' ? Math.sqrt(energy(outer)) : supremum(outer);
    return Object.assign({
      kind, state, radii: { R: state.R, r: state.r }, sourceNorm, normalizer,
      ellipses: [{ key: 'source', radius: state.R, colorKey: 'source' }, { key: 'target', radius: state.r, colorKey: 'target' }],
      gauges: [
        gauge('source', 'Full input f', state.R, angle, kind === 'j2', c, 'source'),
        gauge('target', state.part === 'full' ? 'Restricted f' : state.part === 'prefix' ? 'Retained P_N f' : (kind === 'j2' ? 'Hardy-to-uniform restriction minus the real-line projection' : 'Uniform-to-Hardy restriction minus the real-line projection'), state.r, angle - Math.PI / 2, kind === 'jinf', selected[state.part], 'target', kind === 'j2' ? parts[state.part] : undefined)
      ],
      parts, bounds: normBounds(multiplier), safeBounds: normBounds(kind === 'j2' ? C.C2 : C.CinfSafe),
      ratios: { q }, scalar, constants: C, branches: [],
      targetNorm: kind === 'j2' ? 'H-infinity' : 'H2',
      numerical: { certified: false, normMethod: 'Laurent Parseval / positive-vertex identities', perimeterApproximate: true, boundConstantApproximate: kind === 'jinf' }
    }, coefficientInfo(c, state, c.map(z => magnitude(z))));
  }
  let synthesisCache;
  function synthesisData(state) {
    // Moving the probe reuses the finite Laurent packets and whole-rim readings.
    const key = [state.R, state.r, state.N, state.phase, state.family, state.amplitude].join('/');
    if (synthesisCache?.key === key) return synthesisCache;
    const phase = (state.phase % 360) * Math.PI / 180;
    const c = Array.from({length: 48}, (_, n) => {
      const size = state.amplitude * (state.family === 'constant' ? (n === 0 ? 1 : 0) : (2*n+1) * state.R ** -n);
      return [size * Math.cos(n*phase), -size * Math.sin(n*phase)];
    });
    const selected = split(c, state.N);
    const packets = {}, parts = {}, finiteMajorants = {};
    const majorants = c.map((_, n) => state.amplitude * (2*n+1) * state.R ** -n);
    for (const part of PARTS) {
      packets[part] = packet(selected[part], state.r);
      parts[part] = supremum(packets[part]);
      finiteMajorants[part] = majorants.reduce((total, v, n) => total +
        ((part === 'full' || (part === 'prefix' ? n < state.N : n >= state.N)) ? v * state.r ** n : 0), 0);
    }
    const sourceNorm = Math.sqrt(energy(packet(c, state.R)));
    synthesisCache = {key, c, selected, packets, parts, majorants, finiteMajorants, sourceNorm, instruments: {}};
    return synthesisCache;
  }
  function computeSynthesis(state) {
    const data = synthesisData(state);
    const part = state.part, angle = state.angle * Math.PI / 180;
    if (!data.instruments[part]) {
      const p = data.packets[part], c = data.selected[part];
      const label = {full:'Full example polynomial', prefix:'Retained Legendre polynomial', tail:'Omitted Legendre polynomial'}[part];
      const hardy = gauge('source', label, state.r, 0, true, c, 'source', undefined, p);
      const sup = gauge('target', label, state.r, 0, false, c, 'target', data.parts[part], p);
      // Every angle lies within pi / SUP_SAMPLES of a grid point. The finite
      // Laurent sum gives |F'| <= sum |k b_k|. With nonnegative coefficients
      // all arrows align at t=0 and the maximum is attained there.
      const derivativeBound = p.coefficients.reduce((sum, z, index) => sum + Math.abs(index-p.offset)*magnitude(z), 0);
      sup.supUpper = p.positive ? sup.whole : sup.whole + Math.PI/SUP_SAMPLES * derivativeBound;
      hardy.windowWidth = 28 * Math.PI / 180;
      data.instruments[part] = {hardy, sup, harmonics: energyHarmonics(p)};
    }
    const {hardy, sup, harmonics} = data.instruments[part];
    const q = state.r / state.R, scalar = sums(q, state.N);
    return Object.assign({
      kind: 'synthesis', state, radii: {R: state.R, r: state.r}, sourceNorm: data.sourceNorm, normalizer: 1,
      ellipses: [{key:'source', radius:state.R, colorKey:'response'}, {key:'target', radius:state.r, colorKey:'source'}],
      gauges: [
        {...hardy, angle, local: hardy.measureAt(angle), windowEnergy: arcEnergy(harmonics, angle, hardy.windowWidth)},
        {...sup, angle, local: sup.measureAt(angle)}
      ],
      parts: data.parts, bounds: {full: state.amplitude*scalar.total, prefix: state.amplitude*scalar.S, tail: state.amplitude*scalar.T},
      finiteMajorants: data.finiteMajorants, ratios: {q}, scalar, constants: {coefficientMajorant:state.amplitude},
      branches: [], targetNorm: 'H-infinity',
      numerical: {certified:false, normMethod:sup.wholeMethod, supremumSamples:SUP_SAMPLES, phaseChangesFunction:false}
    }, coefficientInfo(data.c, state, data.majorants));
  }
  function computeTransfer(state) {
    const angle = state.angle * Math.PI / 180;
    const unitF = [[0, 0], [0, 0], [1, 0]], unitH = scaleCoefficients(unitF, 0.25);
    const f = scaleCoefficients(unitF, state.amplitude), h = scaleCoefficients(unitH, state.amplitude);
    const outerAngle = angle + Math.PI / 2;
    const omega = gamma(state.rho, outerAngle);
    const qgap = state.s / state.r, qout = state.r / state.rho, qstar = Math.max(qgap, qout);
    const powers = { gap: qgap ** state.N, out: qout ** state.N, star: qstar ** state.N };
    const collapsed = state.rho === 1;
    const C = collapsed ? {} : constants(state.r);
    const qSums = collapsed ? null : sums(qgap, state.N);
    const branchContainment = affineBranchesInside(state.s, state.rho);
    return Object.assign({
      kind: 'transfer', state, branchContainment,
      radii: { R: state.rho, r: state.r, s: state.s, rho: state.rho, s0: state.s0 },
      sourceNorm: Math.sqrt(energy(packet(f, state.r))), normalizer: 1,
      ellipses: [{ key: 'image', radius: state.s, colorKey: 'image' }, { key: 'hardy', radius: state.r, colorKey: 'input' }, { key: 'response', radius: state.rho, colorKey: 'response' }],
      gauges: [
        gauge('input', 'f in X', state.r, angle, true, f, 'input'),
        gauge('image', 'g = J2 f', state.s, angle - 100 * Math.PI / 180, false, f, 'image'),
        gauge('response', 'h = L-tilde g', state.rho, outerAngle, false, h, 'response'),
        gauge('output', 'J-infinity h in X', state.r, angle + Math.PI, true, h, 'output')
      ],
      branches: state.geometryOnly ? [] : [-1, 1].map(sign => ({ source: omega.slice(), target: [(omega[0] + sign) / 2, omega[1] / 2], sign })),
      parts: { full: Math.sqrt(energy(packet(h, state.r))), prefix: null, tail: null },
      bounds: { full: null, prefix: null, tail: null },
      ratios: { q: qgap, qgap, qout, qstar, qgapPower: powers.gap, qoutPower: powers.out, qstarPower: powers.star, inputFactor: powers.gap, outputFactor: powers.out, balancedRadius: Math.sqrt(state.s * state.rho), powers },
      powers, scalar: qSums, constants: Object.assign(C, { J2Bound: collapsed ? null : C.C2 * qSums.total, coreBound: state.geometryOnly ? null : 1 }),
      targetNorm: 'H2', numerical: { certified: false, normMethod: 'Laurent Parseval / positive-vertex identities', geometricPowersOnly: true }
    }, coefficientInfo(f, state, f.map(z => magnitude(z))));
  }
  function compute(kind, input) {
    const state = sanitize(kind, input);
    if (kind === 'synthesis') return computeSynthesis(state);
    if (kind === 'transfer') return computeTransfer(state);
    return computeEmbedding(kind, state);
  }
  function defaults(kind) {
    if (!KINDS.includes(kind)) throw new RangeError('Unknown Hardy lesson: ' + kind);
    return Object.assign({}, DEFAULTS[kind]);
  }

  return Object.freeze({ compute, meterLength, sanitize, defaults, defaultStates: DEFAULTS, limits: LIMITS, mappedSliderRanges, coupledAffineRadii, affineRadiusMargin, affineImageThreshold, affineBranchesInside, affineExampleRadii, affineRadiusRanges, admissibleExampleRadii, repairAffineRadii, explorationRadiusRanges, explorableExampleRadii, axes, gamma, evaluate, packet, boundaryPacket: packet, packetValue, energy, energyHarmonics, arcEnergy, angularIntervals, supremum, sums, constants, perimeter, split, PROFILE_SAMPLES, SUP_SAMPLES });
});
