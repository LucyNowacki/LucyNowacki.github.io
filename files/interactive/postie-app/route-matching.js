/* Live section matching in Frame order. The projected route coordinates are in metres. */
(() => {
  "use strict";

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const maxAccuracy = 30;

  function sectionGeometry(route, index) {
    const segments = [];
    const stop = route.point && {x: route.point[0], y: route.point[1]};
    let start = stop;
    let end = stop;

    for (const path of route.path) {
      let previous;
      for (const [, command, x, y] of path.matchAll(/([ML])\s*(-?[\d.]+)[,\s]+(-?[\d.]+)/g)) {
        const point = {x: Number(x), y: Number(y)};
        start ??= point;
        end = point;
        if (command === "L" && previous) {
          const length = distance(previous, point);
          if (length) segments.push({
            from: previous, length,
            dx: (point.x - previous.x) / length,
            dy: (point.y - previous.y) / length
          });
        }
        previous = point;
      }
    }
    return {id: route.id, index, frame: route.id[0], segments, stop, start, end};
  }

  function segmentDistance(point, segment) {
    const x = point.x - segment.from.x;
    const y = point.y - segment.from.y;
    const along = Math.max(0, Math.min(segment.length, x * segment.dx + y * segment.dy));
    return Math.hypot(x - along * segment.dx, y - along * segment.dy);
  }

  function assess(section, fix, motion) {
    const distances = section.segments.map(s => segmentDistance(fix, s));
    const nearest = Math.min(section.stop ? distance(fix, section.stop) : Infinity, ...distances);
    // Out-and-back paths can have two valid tangents at exactly the same spot.
    let alignment = null;
    if (motion && distances.length) {
      for (let i = 0; i < distances.length; i++) {
        if (distances[i] > nearest + 2.5) continue;
        const segment = section.segments[i];
        const dot = segment.dx * motion.dx + segment.dy * motion.dy;
        alignment = Math.max(alignment ?? -1, dot);
      }
    }
    return {section, distance: nearest, alignment};
  }

  function byDirection(nearby, motion) {
    if (!motion || nearby.some(c => c.alignment === null)) return null;
    const ranked = nearby.slice().sort((a, b) => b.alignment - a.alignment);
    const [best, second] = ranked;
    if (best.alignment < 0.78 || second.alignment > 0.35) return null;

    // Require the earlier end of this measured stride to be on the candidate as well.
    const originDistance = assess(best.section, motion.origin, null).distance;
    return originDistance <= Math.max(8, motion.origin.accuracy + 3) ? best : null;
  }

  window.createSectionMatcher = function createSectionMatcher(route) {
    const sections = route.map(sectionGeometry);
    let frame, lastFix, anchor, motion, active, activeFix, jump, transition, lastResult;

    function reset() {
      frame = "";
      lastFix = anchor = motion = active = activeFix = jump = transition = null;
      lastResult = {status: "off-route", id: null, candidates: []};
    }

    function result(status, candidates = [], match = null) {
      lastResult = {
        status, id: match ? match.section.id : null,
        candidates: candidates.map(c => c.section.id)
      };
      return lastResult;
    }

    function travelIsPlausible(from, to) {
      const seconds = Math.max(0, (to.timestamp - from.timestamp) / 1000);
      return distance(from, to) <= Math.max(45, 3 * seconds + from.accuracy + to.accuracy);
    }

    function measureMotion(fix) {
      const length = anchor ? distance(anchor, fix) : 0;
      // Retain the anchor across short steps until displacement exceeds GPS noise.
      if (!anchor || fix.timestamp - anchor.timestamp > 45000) {
        motion = null;
        anchor = fix;
      } else if (length >= Math.max(8, 1.2 * Math.max(anchor.accuracy, fix.accuracy))) {
        motion = {origin: anchor, dx: (fix.x - anchor.x) / length,
          dy: (fix.y - anchor.y) / length, timestamp: fix.timestamp};
        anchor = fix;
      } else if (motion && fix.timestamp - motion.timestamp > 15000) {
        motion = null;
      }
    }

    function choose(nearby, fix) {
      if (nearby.length === 1) return nearby[0];
      const directed = byDirection(nearby, motion);
      if (directed) return directed;
      if (!active || !activeFix || distance(activeFix, fix) > 45 ||
          fix.timestamp - activeFix.timestamp > 45000) return null;

      const previous = nearby.find(c => c.section === active);
      const bestDistance = Math.min(...nearby.map(c => c.distance));
      if (previous && previous.distance <= bestDistance + 3 &&
          (previous.alignment === null || previous.alignment >= -0.3)) return previous;

      // A known finish followed by the nearby start of the next numbered section
      // can distinguish repeated visits. Section order alone cannot establish a visit.
      if (previous || distance(active.end, activeFix) > 12) return null;
      return nearby.find(c => c.section.frame === active.frame &&
        c.section.index === active.index + 1 && distance(c.section.start, fix) <= 12 &&
        c.distance <= bestDistance + 3 && (c.alignment === null || c.alignment >= 0.5)
      ) ?? null;
    }

    function update(input) {
      const fix = {x: input.x, y: input.y, accuracy: input.accuracy,
        timestamp: Number.isFinite(input.timestamp) ? input.timestamp : Date.now()};
      const selectedFrame = input.frame || "";
      if (selectedFrame !== frame) reset();
      frame = selectedFrame;
      if (!Number.isFinite(fix.x) || !Number.isFinite(fix.y) ||
          !Number.isFinite(fix.accuracy) || fix.accuracy < 0 || fix.accuracy > maxAccuracy) {
        reset();
        return result("low-accuracy");
      }
      if (lastFix && fix.timestamp <= lastFix.timestamp) return lastResult;
      if (lastFix && fix.timestamp - lastFix.timestamp > 60000) reset();
      if (lastFix && !travelIsPlausible(lastFix, fix)) {
        if (!jump || fix.timestamp <= jump.timestamp || !travelIsPlausible(jump, fix)) {
          jump = fix;
          return result("confirming");
        }
        const newAnchor = jump;
        reset();
        anchor = newAnchor;
      }
      frame = selectedFrame;
      jump = null;
      lastFix = fix;
      measureMotion(fix);

      const radius = Math.min(25, Math.max(9, fix.accuracy + 5));
      const assessed = sections.filter(s => !frame || s.frame === frame)
        .map(s => assess(s, fix, motion));
      const nearest = Math.min(...assessed.map(c => c.distance));
      if (nearest > radius) {
        transition = null;
        return result("off-route");
      }
      const tolerance = Math.max(3, fix.accuracy * 0.85);
      const nearby = assessed.filter(c => c.distance <= Math.min(radius, nearest + tolerance));
      const chosen = choose(nearby, fix);
      if (!chosen) {
        transition = null;
        return result("ambiguous", nearby);
      }
      // Require another consistent fix before switching between overlapping sections.
      if (active && chosen.section !== active && nearby.some(c => c.section === active) &&
          transition !== chosen.section) {
        transition = chosen.section;
        return result("confirming", nearby);
      }
      transition = null;
      active = chosen.section;
      activeFix = fix;
      return result("matched", nearby, chosen);
    }

    reset();
    return {update, reset};
  };
})();
