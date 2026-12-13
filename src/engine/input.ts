import {
  CameraState,
  InputSnapshot,
  NATIVE_HEIGHT,
  NATIVE_WIDTH,
  Vec2,
} from '../types';

export type TouchButtonId =
  | 'odm'
  | 'slash'
  | 'boost'
  | 'focus'
  | 'special'
  | 'reload'
  | 'pause';

export interface TouchCircleZone {
  id: TouchButtonId;
  cx: number;
  cy: number;
  r: number;
}

export interface TouchHudState {
  active: boolean;
  joyActive: boolean;
  joyBase: Vec2;
  joyKnob: Vec2;
  joyVec: Vec2;
  odmDragActive: boolean;
  odmKnob: Vec2;
  pressedButtons: ReadonlySet<TouchButtonId>;
  focusToggled: boolean;
}

export interface TouchPointerInput {
  id: number;
  x: number;
  y: number;
}

export const JOYSTICK_HOME: Vec2 = { x: 96, y: 362 };
export const JOYSTICK_RADIUS = 46;

export const TOUCH_CIRCLES: Record<TouchButtonId, TouchCircleZone> = {
  odm: { id: 'odm', cx: 636, cy: 368, r: 38 },
  slash: { id: 'slash', cx: 734, cy: 364, r: 42 },
  boost: { id: 'boost', cx: 696, cy: 278, r: 30 },
  focus: { id: 'focus', cx: 604, cy: 292, r: 25 },
  special: { id: 'special', cx: 758, cy: 276, r: 26 },
  reload: { id: 'reload', cx: 556, cy: 386, r: 22 },
  pause: { id: 'pause', cx: 768, cy: 78, r: 17 },
};

const TOUCH_CIRCLE_ORDER: readonly TouchButtonId[] = [
  'odm',
  'slash',
  'boost',
  'focus',
  'special',
  'reload',
  'pause',
];

const TOUCH_CIRCLE_HIT_PAD = 6;
const JOY_SPLIT_X = 340;
const JOY_MIN_Y = 72;
const JOY_BASE_MIN_X = 62;
const JOY_BASE_MAX_X = 220;
const JOY_BASE_MIN_Y = 280;
const JOY_BASE_MAX_Y = 392;
const JOY_DEADZONE_X = 0.22;
const JOY_UP_THRESHOLD = -0.35;
const JOY_DOWN_THRESHOLD = 0.58;
const JOY_DROP_THRESHOLD = 0.78;

const ODM_DRAG_THRESHOLD = 10;
const ODM_SMART_AIM_DIST = 260;
const ODM_DRAG_AIM_DIST = 300;
const SMART_AIM_RAD = (38 * Math.PI) / 180;

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function projectAimWithinBounds(
  anchor: Vec2,
  ux: number,
  uy: number,
  dist: number
): Vec2 {
  const ax = clamp(anchor.x, 0, NATIVE_WIDTH);
  const ay = clamp(anchor.y, 0, NATIVE_HEIGHT);
  let tMax = dist;
  if (ux > 1e-6) {
    tMax = Math.min(tMax, (NATIVE_WIDTH - ax) / ux);
  } else if (ux < -1e-6) {
    tMax = Math.min(tMax, (0 - ax) / ux);
  }
  if (uy > 1e-6) {
    tMax = Math.min(tMax, (NATIVE_HEIGHT - ay) / uy);
  } else if (uy < -1e-6) {
    tMax = Math.min(tMax, (0 - ay) / uy);
  }
  if (tMax < 2) {
    // Keep non-zero aim ray if anchor sits flush against a screen edge.
    return {
      x: ax + ux * dist,
      y: ay + uy * dist,
    };
  }
  return {
    x: clamp(ax + ux * tMax, 0, NATIVE_WIDTH),
    y: clamp(ay + uy * tMax, 0, NATIVE_HEIGHT),
  };
}

/**
 * Returns the circular touch button containing the native 800x450 point (within r + 6), or null.
 */
export function findTouchCircle(x: number, y: number): TouchButtonId | null {
  let bestId: TouchButtonId | null = null;
  let bestEdgeDist = Infinity;

  for (const id of TOUCH_CIRCLE_ORDER) {
    const c = TOUCH_CIRCLES[id];
    const dist = Math.hypot(x - c.cx, y - c.cy);
    if (dist <= c.r + TOUCH_CIRCLE_HIT_PAD) {
      const edgeDist = dist - c.r;
      if (edgeDist < bestEdgeDist) {
        bestEdgeDist = edgeDist;
        bestId = id;
      }
    }
  }
  return bestId;
}

interface ActiveTouchPointer {
  id: number;
  x: number;
  y: number;
  startedInGameplay: boolean;
  role: 'menu' | 'joystick' | 'odm' | 'button' | 'grapple' | 'ignore';
  button: TouchButtonId | null;
}

const PREVENT_DEFAULT_CODES = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/**
 * Handles physical keyboard input (AZERTY ZQSD + QWERTY WASD + Arrows),
 * scaled mouse pointer coordinates, and Pro Two-Thumb Twin-Stick + Radial Circular touch controls.
 */
export class InputManager {
  private readonly canvas?: HTMLCanvasElement;
  private readonly hasWindow: boolean;

  private readonly keysDown = new Set<string>();
  private readonly keysPressed = new Set<string>();
  private readonly mouseButtonsDown = new Set<number>();
  private readonly mouseButtonsPressed = new Set<number>();

  private isTouchMode = false;
  private gameplayTouchMode = false;
  private readonly activeTouchPointers = new Map<number, ActiveTouchPointer>();
  private touchButtonsDown = new Set<TouchButtonId>();
  private readonly touchButtonsPressed = new Set<TouchButtonId>();
  private touchGrapplePressed = false;
  private touchGrappleHeld = false;

  private joyActive = false;
  private joyBase: Vec2 = { x: JOYSTICK_HOME.x, y: JOYSTICK_HOME.y };
  private joyKnob: Vec2 = { x: JOYSTICK_HOME.x, y: JOYSTICK_HOME.y };
  private joyVec: Vec2 = { x: 0, y: 0 };
  private prevJoyDropZone = false;
  private touchJoyDropPressed = false;

  private odmDragActive = false;
  private odmKnob: Vec2 = { x: TOUCH_CIRCLES.odm.cx, y: TOUCH_CIRCLES.odm.cy };
  private touchFocusToggled = false;

  private playerScreenAnchor: Vec2 = {
    x: NATIVE_WIDTH / 2,
    y: NATIVE_HEIGHT / 2,
  };
  private playerFacing: 1 | -1 = 1;

  private mouseScreen: Vec2 = {
    x: NATIVE_WIDTH / 2,
    y: NATIVE_HEIGHT / 2,
  };
  private mouseMoved = false;
  private leftClickScreen: Vec2 | null = null;

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (!code) return;

    if (PREVENT_DEFAULT_CODES.has(code) && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }

    if (!this.keysDown.has(code)) {
      this.keysPressed.add(code);
    }
    this.keysDown.add(code);
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    if (!e.code) return;
    this.keysDown.delete(e.code);
  };

  private readonly handleBlur = (): void => {
    this.keysDown.clear();
    this.keysPressed.clear();
    this.mouseButtonsDown.clear();
    this.mouseButtonsPressed.clear();
    this.activeTouchPointers.clear();
    this.resetTouchGameplayState();
    this.mouseMoved = false;
    this.leftClickScreen = null;
  };

  private readonly handleMouseMove = (e: MouseEvent): void => {
    this.updatePointerFromEvent(e);
    this.mouseMoved = true;
  };

  private readonly handleMouseDown = (e: MouseEvent): void => {
    this.updatePointerFromEvent(e);
    if (!this.mouseButtonsDown.has(e.button)) {
      this.mouseButtonsPressed.add(e.button);
    }
    this.mouseButtonsDown.add(e.button);

    if (e.button === 0) {
      this.leftClickScreen = {
        x: this.mouseScreen.x,
        y: this.mouseScreen.y,
      };
    }
  };

  private readonly handleMouseUp = (e: MouseEvent): void => {
    if (e.target === this.canvas) {
      this.updatePointerFromEvent(e);
    }
    this.mouseButtonsDown.delete(e.button);
  };

  private readonly handleContextMenu = (e: MouseEvent): void => {
    if (typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
  };

  private readonly handleTouchEvent = (e: TouchEvent): void => {
    if (typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    this.isTouchMode = true;

    const pointers: TouchPointerInput[] = [];
    const touches = e.touches;
    if (touches) {
      for (let i = 0; i < touches.length; i++) {
        const touch = touches[i];
        if (!touch) continue;
        const mapped = this.clientToNative(touch.clientX, touch.clientY);
        if (mapped) {
          pointers.push({
            id: typeof touch.identifier === 'number' ? touch.identifier : i,
            x: mapped.x,
            y: mapped.y,
          });
        }
      }
    }
    this.syncTouchPointers(pointers);
  };

  constructor(canvas?: HTMLCanvasElement) {
    this.canvas = canvas;
    this.hasWindow =
      typeof window !== 'undefined' &&
      typeof window.addEventListener === 'function';

    if (this.hasWindow) {
      window.addEventListener('keydown', this.handleKeyDown);
      window.addEventListener('keyup', this.handleKeyUp);
      window.addEventListener('blur', this.handleBlur);
      window.addEventListener('mouseup', this.handleMouseUp);
    }

    if (this.canvas && typeof this.canvas.addEventListener === 'function') {
      this.canvas.addEventListener('mousemove', this.handleMouseMove);
      this.canvas.addEventListener('mousedown', this.handleMouseDown);
      this.canvas.addEventListener('mouseup', this.handleMouseUp);
      this.canvas.addEventListener('contextmenu', this.handleContextMenu);
      this.canvas.addEventListener('touchstart', this.handleTouchEvent, {
        passive: false,
      });
      this.canvas.addEventListener('touchmove', this.handleTouchEvent, {
        passive: false,
      });
      this.canvas.addEventListener('touchend', this.handleTouchEvent, {
        passive: false,
      });
      this.canvas.addEventListener('touchcancel', this.handleTouchEvent, {
        passive: false,
      });
    }
  }

  private resetTouchGameplayState(): void {
    this.touchButtonsDown.clear();
    this.touchButtonsPressed.clear();
    this.touchGrapplePressed = false;
    this.touchGrappleHeld = false;
    this.joyActive = false;
    this.joyBase = { x: JOYSTICK_HOME.x, y: JOYSTICK_HOME.y };
    this.joyKnob = { x: JOYSTICK_HOME.x, y: JOYSTICK_HOME.y };
    this.joyVec = { x: 0, y: 0 };
    this.prevJoyDropZone = false;
    this.touchJoyDropPressed = false;
    this.odmDragActive = false;
    this.odmKnob = { x: TOUCH_CIRCLES.odm.cx, y: TOUCH_CIRCLES.odm.cy };
    this.touchFocusToggled = false;
  }

  /**
   * Returns true once any touch interaction has occurred.
   */
  public isTouchActive(): boolean {
    return this.isTouchMode;
  }

  /**
   * Switches touch routing between UI/menu tapping (false) and Twin-Stick HUD+ODM gameplay (true).
   */
  public setGameplayTouchMode(active: boolean): void {
    if (this.gameplayTouchMode === active) return;
    this.gameplayTouchMode = active;

    if (!active) {
      this.resetTouchGameplayState();
      for (const ptr of this.activeTouchPointers.values()) {
        ptr.startedInGameplay = false;
        ptr.role = 'menu';
        ptr.button = null;
      }
    }
  }

  /**
   * Updates the soldier's screen-space anchor and facing for Twin-Stick ODM aiming.
   */
  public setPlayerScreenAnchor(pos: Vec2, facing: 1 | -1): void {
    if (Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
      this.playerScreenAnchor = { x: pos.x, y: pos.y };
    }
    this.playerFacing = facing === -1 ? -1 : 1;

    if (this.gameplayTouchMode) {
      const odmPtr = this.findActivePointerByRole('odm');
      if (odmPtr) {
        this.updateOdmAimFromPointer(odmPtr);
      }
    }
  }

  /**
   * Clears the mobile Focus toggle (e.g., when Focus energy drops to <= 4).
   */
  public clearTouchFocusToggle(): void {
    this.touchFocusToggled = false;
  }

  /**
   * Returns current touch HUD state for rendering the floating joystick & circular controls.
   */
  public getTouchHudState(): TouchHudState {
    return {
      active: this.isTouchMode && this.gameplayTouchMode,
      joyActive: this.joyActive,
      joyBase: { x: this.joyBase.x, y: this.joyBase.y },
      joyKnob: { x: this.joyKnob.x, y: this.joyKnob.y },
      joyVec: { x: this.joyVec.x, y: this.joyVec.y },
      odmDragActive: this.odmDragActive,
      odmKnob: { x: this.odmKnob.x, y: this.odmKnob.y },
      pressedButtons: new Set(this.touchButtonsDown),
      focusToggled: this.touchFocusToggled,
    };
  }

  /**
   * Applies native 800x450 touch pointer positions directly for automated tests.
   */
  public applyTouchPointersForTest(
    pointers: readonly TouchPointerInput[]
  ): void {
    this.isTouchMode = true;
    const sanitized: TouchPointerInput[] = [];
    for (const p of pointers) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      sanitized.push({
        id: p.id,
        x: Math.max(0, Math.min(NATIVE_WIDTH, p.x)),
        y: Math.max(0, Math.min(NATIVE_HEIGHT, p.y)),
      });
    }
    this.syncTouchPointers(sanitized);
  }

  private findActivePointerByRole(
    role: ActiveTouchPointer['role']
  ): ActiveTouchPointer | null {
    for (const ptr of this.activeTouchPointers.values()) {
      if (ptr.startedInGameplay && ptr.role === role) {
        return ptr;
      }
    }
    return null;
  }

  private updateOdmAimFromPointer(ptr: ActiveTouchPointer): void {
    const odm = TOUCH_CIRCLES.odm;
    const dx = ptr.x - odm.cx;
    const dy = ptr.y - odm.cy;
    const dist = Math.hypot(dx, dy);

    if (dist >= ODM_DRAG_THRESHOLD) {
      this.odmDragActive = true;
      const ux = dx / dist;
      const uy = dy / dist;
      const knobDist = Math.min(dist, odm.r);
      this.odmKnob = {
        x: odm.cx + ux * knobDist,
        y: odm.cy + uy * knobDist,
      };
      this.mouseScreen = projectAimWithinBounds(
        this.playerScreenAnchor,
        ux,
        uy,
        ODM_DRAG_AIM_DIST
      );
    } else {
      this.odmDragActive = false;
      this.odmKnob = { x: odm.cx, y: odm.cy };
      const dirX: 1 | -1 =
        this.joyActive && Math.abs(this.joyVec.x) > JOY_DEADZONE_X
          ? this.joyVec.x > 0
            ? 1
            : -1
          : this.playerFacing;
      const ux = dirX * Math.cos(SMART_AIM_RAD);
      const uy = -Math.sin(SMART_AIM_RAD);
      this.mouseScreen = projectAimWithinBounds(
        this.playerScreenAnchor,
        ux,
        uy,
        ODM_SMART_AIM_DIST
      );
    }
    this.mouseMoved = true;
  }

  private clientToNative(clientX: number, clientY: number): Vec2 | null {
    if (
      !this.canvas ||
      typeof this.canvas.getBoundingClientRect !== 'function' ||
      !Number.isFinite(clientX) ||
      !Number.isFinite(clientY)
    ) {
      return null;
    }

    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }

    let contentLeft = rect.left;
    let contentTop = rect.top;
    let contentWidth = rect.width;
    let contentHeight = rect.height;

    if (
      typeof window !== 'undefined' &&
      typeof window.getComputedStyle === 'function'
    ) {
      try {
        const style = window.getComputedStyle(this.canvas);
        if (style && style.objectFit === 'contain') {
          const nativeAspect = NATIVE_WIDTH / NATIVE_HEIGHT;
          const rectAspect = rect.width / rect.height;
          if (rectAspect > nativeAspect + 0.001) {
            contentWidth = rect.height * nativeAspect;
            contentLeft = rect.left + (rect.width - contentWidth) / 2;
          } else if (rectAspect < nativeAspect - 0.001) {
            contentHeight = rect.width / nativeAspect;
            contentTop = rect.top + (rect.height - contentHeight) / 2;
          }
        }
      } catch {
        // Ignore getComputedStyle errors on mock canvas objects in tests.
      }
    }

    const rawX = ((clientX - contentLeft) / contentWidth) * NATIVE_WIDTH;
    const rawY = ((clientY - contentTop) / contentHeight) * NATIVE_HEIGHT;

    return {
      x: Math.max(0, Math.min(NATIVE_WIDTH, rawX)),
      y: Math.max(0, Math.min(NATIVE_HEIGHT, rawY)),
    };
  }

  private updatePointerFromEvent(e: MouseEvent): void {
    const mapped = this.clientToNative(e.clientX, e.clientY);
    if (mapped) {
      this.mouseScreen = mapped;
    }
  }

  private syncTouchPointers(pointers: readonly TouchPointerInput[]): void {
    const incomingIds = new Set<number>();
    for (const p of pointers) {
      incomingIds.add(p.id);
    }

    for (const existingId of this.activeTouchPointers.keys()) {
      if (!incomingIds.has(existingId)) {
        this.activeTouchPointers.delete(existingId);
      }
    }

    for (const p of pointers) {
      const existing = this.activeTouchPointers.get(p.id);
      if (!existing) {
        if (!this.gameplayTouchMode) {
          this.activeTouchPointers.set(p.id, {
            id: p.id,
            x: p.x,
            y: p.y,
            startedInGameplay: false,
            role: 'menu',
            button: null,
          });
          this.mouseScreen = { x: p.x, y: p.y };
          this.mouseMoved = true;
          this.leftClickScreen = { x: p.x, y: p.y };
        } else {
          const circleId = findTouchCircle(p.x, p.y);
          if (circleId === 'odm') {
            this.activeTouchPointers.set(p.id, {
              id: p.id,
              x: p.x,
              y: p.y,
              startedInGameplay: true,
              role: 'odm',
              button: 'odm',
            });
            this.touchGrapplePressed = true;
          } else if (circleId !== null) {
            this.activeTouchPointers.set(p.id, {
              id: p.id,
              x: p.x,
              y: p.y,
              startedInGameplay: true,
              role: 'button',
              button: circleId,
            });
          } else if (
            p.x < JOY_SPLIT_X &&
            p.y >= JOY_MIN_Y &&
            !this.findActivePointerByRole('joystick')
          ) {
            this.activeTouchPointers.set(p.id, {
              id: p.id,
              x: p.x,
              y: p.y,
              startedInGameplay: true,
              role: 'joystick',
              button: null,
            });
            this.joyActive = true;
            this.joyBase = {
              x: clamp(p.x, JOY_BASE_MIN_X, JOY_BASE_MAX_X),
              y: clamp(p.y, JOY_BASE_MIN_Y, JOY_BASE_MAX_Y),
            };
          } else if (p.x >= JOY_SPLIT_X) {
            this.activeTouchPointers.set(p.id, {
              id: p.id,
              x: p.x,
              y: p.y,
              startedInGameplay: true,
              role: 'grapple',
              button: null,
            });
            this.mouseScreen = { x: p.x, y: p.y };
            this.mouseMoved = true;
            this.touchGrapplePressed = true;
          } else {
            this.activeTouchPointers.set(p.id, {
              id: p.id,
              x: p.x,
              y: p.y,
              startedInGameplay: true,
              role: 'ignore',
              button: null,
            });
          }
        }
      } else {
        existing.x = p.x;
        existing.y = p.y;
        if (!existing.startedInGameplay) {
          if (!this.gameplayTouchMode) {
            this.mouseScreen = { x: p.x, y: p.y };
            this.mouseMoved = true;
          }
        } else if (this.gameplayTouchMode && existing.role === 'grapple') {
          this.mouseScreen = { x: p.x, y: p.y };
          this.mouseMoved = true;
        }
      }
    }

    const nextButtonsDown = new Set<TouchButtonId>();
    let anyGrappleHeld = false;

    if (this.gameplayTouchMode) {
      const joyPtr = this.findActivePointerByRole('joystick');
      if (joyPtr) {
        this.joyActive = true;
        const dx = joyPtr.x - this.joyBase.x;
        const dy = joyPtr.y - this.joyBase.y;
        const dist = Math.hypot(dx, dy);
        if (dist > JOYSTICK_RADIUS) {
          const s = JOYSTICK_RADIUS / dist;
          this.joyKnob = {
            x: this.joyBase.x + dx * s,
            y: this.joyBase.y + dy * s,
          };
          this.joyVec = {
            x: dx / dist,
            y: dy / dist,
          };
        } else {
          this.joyKnob = { x: joyPtr.x, y: joyPtr.y };
          this.joyVec = {
            x: clamp(dx / JOYSTICK_RADIUS, -1, 1),
            y: clamp(dy / JOYSTICK_RADIUS, -1, 1),
          };
        }

        const inDropZone = this.joyVec.y > JOY_DROP_THRESHOLD;
        if (inDropZone && !this.prevJoyDropZone) {
          this.touchJoyDropPressed = true;
        }
        this.prevJoyDropZone = inDropZone;
      } else {
        this.joyActive = false;
        this.joyBase = { x: JOYSTICK_HOME.x, y: JOYSTICK_HOME.y };
        this.joyKnob = { x: JOYSTICK_HOME.x, y: JOYSTICK_HOME.y };
        this.joyVec = { x: 0, y: 0 };
        this.prevJoyDropZone = false;
      }

      const odmPtr = this.findActivePointerByRole('odm');
      if (odmPtr) {
        nextButtonsDown.add('odm');
        anyGrappleHeld = true;
        this.updateOdmAimFromPointer(odmPtr);
      } else {
        this.odmDragActive = false;
        this.odmKnob = { x: TOUCH_CIRCLES.odm.cx, y: TOUCH_CIRCLES.odm.cy };
      }

      for (const ptr of this.activeTouchPointers.values()) {
        if (!ptr.startedInGameplay) continue;
        if (ptr.role === 'button' && ptr.button !== null) {
          nextButtonsDown.add(ptr.button);
        } else if (ptr.role === 'grapple') {
          anyGrappleHeld = true;
        }
      }
    }

    for (const btn of nextButtonsDown) {
      if (!this.touchButtonsDown.has(btn)) {
        this.touchButtonsPressed.add(btn);
        if (btn === 'focus') {
          this.touchFocusToggled = !this.touchFocusToggled;
        }
      }
    }
    this.touchButtonsDown = nextButtonsDown;
    this.touchGrappleHeld = anyGrappleHeld;
  }

  private isAnyDown(codes: readonly string[]): boolean {
    for (const code of codes) {
      if (this.keysDown.has(code)) return true;
    }
    return false;
  }

  private isAnyPressed(codes: readonly string[]): boolean {
    for (const code of codes) {
      if (this.keysPressed.has(code)) return true;
    }
    return false;
  }

  public getSnapshot(camera: CameraState): InputSnapshot {
    const mouseScreen = {
      x: this.mouseScreen.x,
      y: this.mouseScreen.y,
    };
    const zoom =
      Number.isFinite(camera.zoom) && camera.zoom > 0 ? camera.zoom : 1;
    const camX = Number.isFinite(camera.x) ? camera.x : 0;
    const camY = Number.isFinite(camera.y) ? camera.y : 0;

    const boostPressed = this.touchButtonsPressed.has('boost');
    const boostHeld = this.touchButtonsDown.has('boost') || boostPressed;

    return {
      left:
        this.isAnyDown(['KeyA', 'ArrowLeft']) ||
        (this.joyActive && this.joyVec.x < -JOY_DEADZONE_X),
      right:
        this.isAnyDown(['KeyD', 'ArrowRight']) ||
        (this.joyActive && this.joyVec.x > JOY_DEADZONE_X),
      up:
        this.isAnyDown(['KeyW', 'ArrowUp']) ||
        (this.joyActive && this.joyVec.y < JOY_UP_THRESHOLD),
      down:
        this.isAnyDown(['KeyS', 'ArrowDown']) ||
        (this.joyActive && this.joyVec.y > JOY_DOWN_THRESHOLD) ||
        this.touchJoyDropPressed,
      jumpPressed:
        this.keysPressed.has('Space') ||
        boostPressed ||
        this.touchJoyDropPressed,
      jumpHeld: this.keysDown.has('Space') || boostHeld,
      grapplePressed:
        this.mouseButtonsPressed.has(0) || this.touchGrapplePressed,
      grappleHeld: this.mouseButtonsDown.has(0) || this.touchGrappleHeld,
      slashPressed:
        this.mouseButtonsPressed.has(2) ||
        this.keysPressed.has('KeyE') ||
        this.touchButtonsPressed.has('slash'),
      reloadPressed:
        this.keysPressed.has('KeyR') ||
        this.touchButtonsPressed.has('reload'),
      focusHeld:
        this.isAnyDown(['ShiftLeft', 'ShiftRight']) || this.touchFocusToggled,
      specialPressed:
        this.keysPressed.has('KeyF') ||
        this.touchButtonsPressed.has('special'),
      pausePressed:
        this.isAnyPressed(['Escape', 'KeyP']) ||
        this.touchButtonsPressed.has('pause'),
      confirmPressed: this.isAnyPressed(['Enter', 'Space']),
      mouseScreen,
      mouseWorld: {
        x: camX + mouseScreen.x / zoom,
        y: camY + mouseScreen.y / zoom,
      },
      mouseMoved: this.mouseMoved,
      leftClickScreen: this.leftClickScreen
        ? { x: this.leftClickScreen.x, y: this.leftClickScreen.y }
        : null,
    };
  }

  public endFrame(): void {
    this.keysPressed.clear();
    this.mouseButtonsPressed.clear();
    this.touchButtonsPressed.clear();
    this.touchGrapplePressed = false;
    this.touchJoyDropPressed = false;
    this.mouseMoved = false;
    this.leftClickScreen = null;
  }

  public destroy(): void {
    if (this.hasWindow) {
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('blur', this.handleBlur);
      window.removeEventListener('mouseup', this.handleMouseUp);
    }

    if (this.canvas && typeof this.canvas.removeEventListener === 'function') {
      this.canvas.removeEventListener('mousemove', this.handleMouseMove);
      this.canvas.removeEventListener('mousedown', this.handleMouseDown);
      this.canvas.removeEventListener('mouseup', this.handleMouseUp);
      this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
      this.canvas.removeEventListener('touchstart', this.handleTouchEvent);
      this.canvas.removeEventListener('touchmove', this.handleTouchEvent);
      this.canvas.removeEventListener('touchend', this.handleTouchEvent);
      this.canvas.removeEventListener('touchcancel', this.handleTouchEvent);
    }

    this.handleBlur();
  }
}
