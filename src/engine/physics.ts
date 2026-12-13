import { CHARACTERS, PHYSICS } from '../config';
import {
  GrappleTargetHint,
  PlayerState,
  Rect,
  SolidPlatform,
  TitanPartName,
  TitanState,
  Vec2,
} from '../types';

const GRAPPLE_SNAP_RADIUS = 36;
const GRAPPLE_CONE_COS = Math.cos((28 * Math.PI) / 180);

function isSolidPassThrough(solid: SolidPlatform): boolean {
  return (
    solid.passThrough === true ||
    solid.kind === 'building' ||
    solid.kind === 'tree'
  );
}

const GRAPPLE_PARTS: ReadonlySet<TitanPartName> = new Set([
  'nape',
  'eyes',
  'body',
  'legs',
]);

const WEAKPOINT_PARTS: ReadonlySet<TitanPartName> = new Set([
  'nape',
  'eyes',
  'legs',
]);

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function distPointToRect(point: Vec2, rect: Rect): number {
  const cx = Math.max(rect.x, Math.min(rect.x + rect.w, point.x));
  const cy = Math.max(rect.y, Math.min(rect.y + rect.h, point.y));
  return Math.hypot(point.x - cx, point.y - cy);
}

function closestPointOnRect(point: Vec2, rect: Rect): Vec2 {
  return {
    x: Math.max(rect.x, Math.min(rect.x + rect.w, point.x)),
    y: Math.max(rect.y, Math.min(rect.y + rect.h, point.y)),
  };
}

function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) {
    return { x: a.x, y: a.y };
  }
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq)
  );
  return {
    x: a.x + dx * t,
    y: a.y + dy * t,
  };
}

export function segmentIntersectsRect(
  p1: Vec2,
  p2: Vec2,
  r: Rect
): { hit: boolean; point: Vec2; dist: number } {
  if (r.w <= 0 || r.h <= 0) {
    return { hit: false, point: { x: p2.x, y: p2.y }, dist: Infinity };
  }

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;

  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (p1.x < r.x || p1.x > r.x + r.w) {
      return { hit: false, point: { x: p2.x, y: p2.y }, dist: Infinity };
    }
  } else {
    const invDx = 1 / dx;
    let t1 = (r.x - p1.x) * invDx;
    let t2 = (r.x + r.w - p1.x) * invDx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) {
      return { hit: false, point: { x: p2.x, y: p2.y }, dist: Infinity };
    }
  }

  if (Math.abs(dy) < 1e-8) {
    if (p1.y < r.y || p1.y > r.y + r.h) {
      return { hit: false, point: { x: p2.x, y: p2.y }, dist: Infinity };
    }
  } else {
    const invDy = 1 / dy;
    let t1 = (r.y - p1.y) * invDy;
    let t2 = (r.y + r.h - p1.y) * invDy;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) {
      return { hit: false, point: { x: p2.x, y: p2.y }, dist: Infinity };
    }
  }

  const point = {
    x: p1.x + dx * tMin,
    y: p1.y + dy * tMin,
  };
  const dist = Math.hypot(point.x - p1.x, point.y - p1.y);
  return { hit: true, point, dist };
}

export function resolvePlatformCollisions(
  entity: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    w: number;
    h: number;
    onGround: boolean;
  },
  solids: SolidPlatform[],
  dt: number,
  dropThrough = false
): void {
  if (!Number.isFinite(dt) || dt <= 0) return;

  const prevBottom = entity.y + entity.h;

  // Horizontal pass against full (non-oneWay, non-passThrough) solids.
  entity.x += entity.vx * dt;
  for (const solid of solids) {
    if (isSolidPassThrough(solid)) continue;
    const isOneWay = Boolean(solid.oneWay) && solid.kind !== 'ground';
    if (isOneWay) continue;
    if (!rectsOverlap(entity, solid)) continue;

    if (entity.vx > 0) {
      entity.x = solid.x - entity.w;
      entity.vx = 0;
    } else if (entity.vx < 0) {
      entity.x = solid.x + solid.w;
      entity.vx = 0;
    } else {
      const entityCenterX = entity.x + entity.w / 2;
      const solidCenterX = solid.x + solid.w / 2;
      if (entityCenterX < solidCenterX) {
        entity.x = solid.x - entity.w;
      } else {
        entity.x = solid.x + solid.w;
      }
    }
  }

  // Vertical pass.
  entity.y += entity.vy * dt;
  entity.onGround = false;

  for (const solid of solids) {
    if (isSolidPassThrough(solid)) continue;
    const isOneWay = Boolean(solid.oneWay) && solid.kind !== 'ground';

    if (isOneWay) {
      if (dropThrough || entity.vy < 0) continue;
      if (prevBottom > solid.y + 2.5) continue;

      const horizOverlap =
        entity.x < solid.x + solid.w && entity.x + entity.w > solid.x;
      if (!horizOverlap) continue;

      const bottom = entity.y + entity.h;
      if (bottom >= solid.y - 0.1) {
        entity.y = solid.y - entity.h;
        entity.vy = 0;
        entity.onGround = true;
      }
      continue;
    }

    if (rectsOverlap(entity, solid)) {
      if (entity.vy > 0 || (entity.vy === 0 && prevBottom <= solid.y + 4)) {
        entity.y = solid.y - entity.h;
        entity.vy = 0;
        entity.onGround = true;
      } else if (entity.vy < 0) {
        entity.y = solid.y + solid.h;
        entity.vy = 0;
      }
      continue;
    }

    // Ground contact check when standing still with vy === 0.
    if (entity.vy === 0) {
      const horizOverlap =
        entity.x < solid.x + solid.w && entity.x + entity.w > solid.x;
      const bottom = entity.y + entity.h;
      if (horizOverlap && bottom >= solid.y - 0.1 && bottom <= solid.y + 0.5) {
        entity.y = solid.y - entity.h;
        entity.onGround = true;
      }
    }
  }
}

interface GrappleCandidate {
  anchor: Vec2;
  distFromOrigin: number;
  snapDist: number;
  isTitan: boolean;
  isWeakpoint: boolean;
  isSolid: boolean;
  solidKind?: SolidPlatform['kind'];
}

function findMagneticSnapPoint(
  origin: Vec2,
  rayEnd: Vec2,
  clampedAim: Vec2,
  dir: Vec2,
  maxRange: number,
  rect: Rect
): { anchor: Vec2; snapDist: number; distFromOrigin: number } | null {
  if (rect.w <= 0 || rect.h <= 0) return null;

  let bestAnchor: Vec2 | null = null;
  let bestSnapDist = GRAPPLE_SNAP_RADIUS + 0.001;

  // 1. Check distance from clamped cursor aim point to the rect.
  const onRectFromAim = closestPointOnRect(clampedAim, rect);
  const aimSnapDist = Math.hypot(
    onRectFromAim.x - clampedAim.x,
    onRectFromAim.y - clampedAim.y
  );
  if (aimSnapDist < bestSnapDist) {
    const distFromOrigin = Math.hypot(
      onRectFromAim.x - origin.x,
      onRectFromAim.y - origin.y
    );
    const dot =
      (onRectFromAim.x - origin.x) * dir.x +
      (onRectFromAim.y - origin.y) * dir.y;
    if (distFromOrigin <= maxRange && distFromOrigin >= 2 && dot > 0) {
      bestSnapDist = aimSnapDist;
      bestAnchor = onRectFromAim;
    }
  }

  // 2. Check distance from the 4 corners of the rect to the aim ray segment.
  const corners: Vec2[] = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.w, y: rect.y },
    { x: rect.x, y: rect.y + rect.h },
    { x: rect.x + rect.w, y: rect.y + rect.h },
  ];

  for (const corner of corners) {
    const proj = closestPointOnSegment(corner, origin, rayEnd);
    const snapDist = Math.hypot(corner.x - proj.x, corner.y - proj.y);
    if (snapDist < bestSnapDist) {
      const distFromOrigin = Math.hypot(
        corner.x - origin.x,
        corner.y - origin.y
      );
      const dot =
        (corner.x - origin.x) * dir.x + (corner.y - origin.y) * dir.y;
      if (distFromOrigin <= maxRange && distFromOrigin >= 2 && dot > 0) {
        bestSnapDist = snapDist;
        bestAnchor = corner;
      }
    }
  }

  if (!bestAnchor) return null;
  return {
    anchor: bestAnchor,
    snapDist: bestSnapDist,
    distFromOrigin: Math.hypot(
      bestAnchor.x - origin.x,
      bestAnchor.y - origin.y
    ),
  };
}

export function findGrappleAnchor(
  origin: Vec2,
  aimWorld: Vec2,
  maxRange: number,
  solids: SolidPlatform[],
  titans: TitanState[]
): GrappleTargetHint {
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) {
    return {
      valid: false,
      anchor: { x: 0, y: 0 },
      isTitan: false,
      isWeakpoint: false,
    };
  }
  if (!Number.isFinite(maxRange) || maxRange <= 0) {
    return {
      valid: false,
      anchor: { x: origin.x, y: origin.y },
      isTitan: false,
      isWeakpoint: false,
    };
  }

  const aimIsFinite = Number.isFinite(aimWorld.x) && Number.isFinite(aimWorld.y);
  let dx = aimIsFinite ? aimWorld.x - origin.x : 1;
  let dy = aimIsFinite ? aimWorld.y - origin.y : -0.5;
  const rawAimDist = Math.hypot(dx, dy);
  let aimDist = rawAimDist;

  if (!Number.isFinite(aimDist) || aimDist < 1e-4) {
    dx = 1;
    dy = -0.5;
    aimDist = Math.hypot(dx, dy);
  }

  const dir: Vec2 = { x: dx / aimDist, y: dy / aimDist };
  const rayEnd: Vec2 = {
    x: origin.x + dir.x * maxRange,
    y: origin.y + dir.y * maxRange,
  };
  const clampedAim: Vec2 =
    aimIsFinite && Number.isFinite(rawAimDist) && rawAimDist <= maxRange
      ? { x: aimWorld.x, y: aimWorld.y }
      : rayEnd;

  const candidates: GrappleCandidate[] = [];
  let minDirectSolidDist = Infinity;

  // Check anchorable solids.
  for (const solid of solids) {
    if (!solid.anchorable || solid.w <= 0 || solid.h <= 0) continue;
    const isOneWay = Boolean(solid.oneWay) && solid.kind !== 'ground';
    const passThrough = isSolidPassThrough(solid);
    const blocksLos = !isOneWay && !passThrough;

    const hit = segmentIntersectsRect(origin, rayEnd, solid);
    if (hit.hit) {
      if (!((isOneWay || passThrough) && hit.dist < 8)) {
        if (blocksLos && hit.dist < minDirectSolidDist) {
          minDirectSolidDist = hit.dist;
        }
        candidates.push({
          anchor: hit.point,
          distFromOrigin: hit.dist,
          snapDist: 0,
          isTitan: false,
          isWeakpoint: false,
          isSolid: true,
          solidKind: solid.kind,
        });
      }
    } else {
      const snapped = findMagneticSnapPoint(
        origin,
        rayEnd,
        clampedAim,
        dir,
        maxRange,
        solid
      );
      if (snapped && !((isOneWay || passThrough) && snapped.distFromOrigin < 8)) {
        candidates.push({
          anchor: snapped.anchor,
          distFromOrigin: snapped.distFromOrigin,
          snapDist: snapped.snapDist,
          isTitan: false,
          isWeakpoint: false,
          isSolid: true,
          solidKind: solid.kind,
        });
      }
    }
  }

  // Check living Titan hitboxes.
  for (const titan of titans) {
    if (titan.aiState === 'dying' || titan.aiState === 'dead') continue;

    for (const hb of titan.hitboxes) {
      if (
        !hb.active ||
        !GRAPPLE_PARTS.has(hb.part) ||
        hb.rect.w <= 0 ||
        hb.rect.h <= 0
      ) {
        continue;
      }
      const isWeakpoint = WEAKPOINT_PARTS.has(hb.part);

      const hit = segmentIntersectsRect(origin, rayEnd, hb.rect);
      if (hit.hit) {
        candidates.push({
          anchor: hit.point,
          distFromOrigin: hit.dist,
          snapDist: 0,
          isTitan: true,
          isWeakpoint,
          isSolid: false,
        });
      } else {
        const snapped = findMagneticSnapPoint(
          origin,
          rayEnd,
          clampedAim,
          dir,
          maxRange,
          hb.rect
        );
        if (snapped) {
          candidates.push({
            anchor: snapped.anchor,
            distFromOrigin: snapped.distFromOrigin,
            snapDist: snapped.snapDist,
            isTitan: true,
            isWeakpoint,
            isSolid: false,
          });
        }
      }
    }
  }

  // Filter out targets behind a closer direct solid obstruction.
  const reachable = candidates.filter(
    (c) => c.distFromOrigin <= minDirectSolidDist + 6
  );

  if (reachable.length > 0) {
    const scoreCandidate = (c: GrappleCandidate): number => {
      const isElevatedPerch = c.solidKind === 'roof' || c.solidKind === 'branch';
      if (c.snapDist === 0) {
        if (c.isTitan && c.isWeakpoint) return -40;
        if (c.isTitan) return -14;
        if (isElevatedPerch) return -3;
        return 0;
      }
      if (c.isTitan && c.isWeakpoint) return -32 + c.snapDist;
      if (c.isTitan) return c.snapDist;
      if (isElevatedPerch) return 8 + c.snapDist;
      return 12 + c.snapDist;
    };

    reachable.sort((a, b) => {
      const scoreDiff = scoreCandidate(a) - scoreCandidate(b);
      if (Math.abs(scoreDiff) > 0.5) return scoreDiff;
      if (Math.abs(a.snapDist - b.snapDist) > 0.5) {
        return a.snapDist - b.snapDist;
      }
      return a.distFromOrigin - b.distFromOrigin;
    });

    const best = reachable[0];
    return {
      valid: true,
      anchor: best.anchor,
      isTitan: best.isTitan,
      isWeakpoint: best.isWeakpoint,
    };
  }

  // Smart fallback cone (±28° around cursor aim ray up to maxRange).
  const coneCandidates: Array<{
    anchor: Vec2;
    score: number;
    isTitan: boolean;
    isWeakpoint: boolean;
  }> = [];

  const evaluateConePoint = (
    pt: Vec2,
    isTitan: boolean,
    isWeakpoint: boolean,
    isNape: boolean,
    solidKind?: SolidPlatform['kind']
  ): void => {
    const vx = pt.x - origin.x;
    const vy = pt.y - origin.y;
    const dist = Math.hypot(vx, vy);
    if (!Number.isFinite(dist) || dist < 10 || dist > maxRange) return;
    if (dist > minDirectSolidDist + 6) return;

    const cos = (vx * dir.x + vy * dir.y) / dist;
    if (cos < GRAPPLE_CONE_COS) return;

    let score = cos * 100;
    if (isTitan) {
      score += isNape ? 42 : isWeakpoint ? 34 : 22;
      if (pt.y < origin.y) {
        score += Math.min(8, (origin.y - pt.y) * 0.08);
      }
    } else {
      if (pt.y < origin.y - 8) {
        score += Math.min(26, (origin.y - pt.y) * 0.14);
      }
      if (solidKind === 'roof' || solidKind === 'branch') {
        score += 18;
      } else if (solidKind === 'tree') {
        score += 13;
      } else if (solidKind === 'wall') {
        score += 10;
      } else if (solidKind === 'building') {
        score += 7;
      }
    }
    score -= Math.abs(dist - maxRange * 0.45) * 0.025;

    coneCandidates.push({
      anchor: pt,
      score,
      isTitan,
      isWeakpoint,
    });
  };

  const midRayPoint: Vec2 = {
    x: origin.x + dir.x * maxRange * 0.55,
    y: origin.y + dir.y * maxRange * 0.55,
  };

  for (const solid of solids) {
    if (!solid.anchorable || solid.w <= 0 || solid.h <= 0) continue;
    const samplePoints: Vec2[] = [
      { x: solid.x, y: solid.y },
      { x: solid.x + solid.w * 0.5, y: solid.y },
      { x: solid.x + solid.w, y: solid.y },
      closestPointOnRect(clampedAim, solid),
      closestPointOnRect(midRayPoint, solid),
    ];
    if (solid.h > 48) {
      samplePoints.push(
        { x: solid.x, y: solid.y + solid.h * 0.25 },
        { x: solid.x + solid.w * 0.5, y: solid.y + solid.h * 0.2 },
        { x: solid.x + solid.w, y: solid.y + solid.h * 0.25 }
      );
    }
    for (const pt of samplePoints) {
      evaluateConePoint(pt, false, false, false, solid.kind);
    }
  }

  for (const titan of titans) {
    if (titan.aiState === 'dying' || titan.aiState === 'dead') continue;
    for (const hb of titan.hitboxes) {
      if (
        !hb.active ||
        !GRAPPLE_PARTS.has(hb.part) ||
        hb.rect.w <= 0 ||
        hb.rect.h <= 0
      ) {
        continue;
      }
      const isWeakpoint = WEAKPOINT_PARTS.has(hb.part);
      const isNape = hb.part === 'nape';
      const samplePoints: Vec2[] = [
        {
          x: hb.rect.x + hb.rect.w * 0.5,
          y: hb.rect.y + hb.rect.h * 0.5,
        },
        {
          x: hb.rect.x + hb.rect.w * 0.5,
          y: hb.rect.y + Math.min(4, hb.rect.h * 0.2),
        },
        closestPointOnRect(clampedAim, hb.rect),
      ];
      for (const pt of samplePoints) {
        evaluateConePoint(pt, true, isWeakpoint, isNape);
      }
    }
  }

  if (coneCandidates.length > 0) {
    coneCandidates.sort((a, b) => b.score - a.score);
    const best = coneCandidates[0];
    return {
      valid: true,
      anchor: best.anchor,
      isTitan: best.isTitan,
      isWeakpoint: best.isWeakpoint,
    };
  }

  return {
    valid: false,
    anchor: rayEnd,
    isTitan: false,
    isWeakpoint: false,
  };
}

/**
 * Resolves the Titan ID and hitbox part closest to a grapple anchor point.
 */
export function findTitanPartAtPoint(
  point: Vec2,
  titans: TitanState[]
): { titanId: number; part: TitanPartName } | null {
  const priority: TitanPartName[] = ['nape', 'eyes', 'legs', 'body'];
  let bestMatch: {
    titanId: number;
    part: TitanPartName;
    dist: number;
    prio: number;
  } | null = null;

  for (const titan of titans) {
    if (titan.aiState === 'dying' || titan.aiState === 'dead') continue;
    for (const hb of titan.hitboxes) {
      if (!hb.active || !GRAPPLE_PARTS.has(hb.part)) continue;
      const d = distPointToRect(point, hb.rect);
      if (d > 8) continue;
      const prio = priority.indexOf(hb.part);
      if (
        !bestMatch ||
        d < bestMatch.dist - 1 ||
        (Math.abs(d - bestMatch.dist) <= 1 && prio < bestMatch.prio)
      ) {
        bestMatch = {
          titanId: titan.id,
          part: hb.part,
          dist: d,
          prio,
        };
      }
    }
  }

  return bestMatch
    ? { titanId: bestMatch.titanId, part: bestMatch.part }
    : null;
}

export function stepOdmRope(
  player: PlayerState,
  dt: number,
  reeling: boolean
): void {
  if (!player.grapple.active || !Number.isFinite(dt) || dt <= 0) return;
  if (
    !Number.isFinite(player.grapple.anchor.x) ||
    !Number.isFinite(player.grapple.anchor.y)
  ) {
    return;
  }
  if (!Number.isFinite(player.vx)) player.vx = 0;
  if (!Number.isFinite(player.vy)) player.vy = 0;

  // Light gravity assist while swinging on ODM cables.
  player.vy += PHYSICS.gravity * 0.42 * dt;

  const cx = player.x + player.w / 2;
  const cy = player.y + player.h / 2;
  const dx = cx - player.grapple.anchor.x;
  const dy = cy - player.grapple.anchor.y;
  const dist = Math.hypot(dx, dy);

  if (!Number.isFinite(dist) || dist < 1e-4) return;

  if (!Number.isFinite(player.grapple.ropeLength)) {
    player.grapple.ropeLength = Math.max(PHYSICS.minRopeLength, dist);
  }

  const nx = dx / dist;
  const ny = dy / dist;

  if (reeling) {
    const cfg = CHARACTERS[player.id];
    const reelAccel = cfg ? cfg.reelAccel : PHYSICS.reelAccel;

    // Pull player velocity generously toward anchor.
    player.vx += -nx * reelAccel * dt;
    player.vy += -ny * reelAccel * dt;

    // Subtle upward lift assistance so swinging arcs smoothly over houses and Titans.
    if (cy > player.grapple.anchor.y - 36) {
      player.vy -= Math.min(200, reelAccel * 0.16) * dt;
    }
    // Emergency catch damping when grappling upward from a steep downward fall.
    if (ny > 0.15 && player.vy > 140) {
      player.vy -= Math.min(player.vy - 80, 420 * dt);
    }

    // Shorten winch rope down to minimum length.
    player.grapple.ropeLength = Math.max(
      PHYSICS.minRopeLength,
      Math.min(
        player.grapple.ropeLength - PHYSICS.ropePullSpeed * dt,
        Math.max(PHYSICS.minRopeLength, dist + 2)
      )
    );
  }

  // Radial pendulum constraint preserving tangential momentum.
  if (dist >= player.grapple.ropeLength) {
    const radialVel = player.vx * nx + player.vy * ny;
    if (radialVel > 0) {
      player.vx -= radialVel * nx;
      player.vy -= radialVel * ny;
    }

    const excess = dist - player.grapple.ropeLength;
    if (excess > 0) {
      const correction = excess * PHYSICS.swingTension;
      player.x -= nx * correction;
      player.y -= ny * correction;
    }
  }

  // Clamp top flight speed so ODM momentum stays controllable.
  const speed = Math.hypot(player.vx, player.vy);
  if (Number.isFinite(speed) && speed > PHYSICS.maxSpeed) {
    const scale = PHYSICS.maxSpeed / speed;
    player.vx *= scale;
    player.vy *= scale;
  }
}
