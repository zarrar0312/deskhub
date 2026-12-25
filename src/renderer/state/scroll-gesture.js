// Long-press, wheel, and middle-button scrolling for Desk Hub's split rows (FB-15, E-13, E-23).
// When horizontal stage callback onStepStage(deltaStage) is supplied:
// - Right/left long press (>= 400ms): moves 1 stage at threshold, repeats 1 stage every 700ms until release.
// - Middle mouse drag sideways (>= 48px): moves 1 stage per gesture.
// - Shift+Wheel / horizontal touchpad swipe: accumulates delta, moves 1 stage, locks until 250ms settle.
// - Vertical splits keep smooth vertical drag-to-scroll unchanged (KS-G09).

export function attachScrollGestures(element, options = {}) {
  if (!element) return () => {};
  const { isVertical = false, reduceMotion = false, onStepStage = null, onScrollEndSnap = null } = options;

  let pressTimer = null;
  let repeatTimer = null;
  let settleTimer = null;
  let active = false;
  let suppressedContextMenu = false;
  let middleStartY = 0;
  let middleStartX = 0;
  let middleMovedStage = false;
  let wheelAccum = 0;
  let wheelLocked = false;
  let scrollSnapTimer = null;

  const stopPressAndMiddle = () => {
    clearTimeout(pressTimer);
    pressTimer = null;
    clearInterval(repeatTimer);
    repeatTimer = null;
    active = false;
    middleStartY = 0;
    middleStartX = 0;
    middleMovedStage = false;
  };

  const stopAll = () => {
    stopPressAndMiddle();
    clearTimeout(settleTimer);
    settleTimer = null;
    clearTimeout(scrollSnapTimer);
    scrollSnapTimer = null;
    wheelAccum = 0;
    wheelLocked = false;
  };

  const stepVerticalRaf = (dy) => {
    if (!active) return;
    element.scrollBy(0, dy);
    repeatTimer = requestAnimationFrame(() => stepVerticalRaf(dy));
  };

  const onMouseDown = (event) => {
    if (event.target.closest('button, input, select, [role="menuitem"], .split-resizer')) return;
    stopPressAndMiddle();

    if (event.button === 1) {
      event.preventDefault();
      active = true;
      middleStartX = event.clientX;
      middleStartY = event.clientY;
      middleMovedStage = false;
      return;
    }

    if (!isVertical && (event.button === 0 || event.button === 2) && onStepStage) {
      const stageDelta = event.button === 2 ? 1 : -1;
      pressTimer = setTimeout(() => {
        active = true;
        if (event.button === 2) suppressedContextMenu = true;
        onStepStage(stageDelta);
        repeatTimer = setInterval(() => {
          if (active) onStepStage(stageDelta);
        }, 700);
      }, 400);
    }
  };

  const onMouseMove = (event) => {
    if (!active) return;
    if (middleStartX === 0 && middleStartY === 0) return;

    if (!isVertical && onStepStage) {
      if (!middleMovedStage) {
        const dx = event.clientX - middleStartX;
        if (Math.abs(dx) >= 48) {
          middleMovedStage = true;
          onStepStage(dx > 0 ? 1 : -1);
        }
      }
      return;
    }

    if (isVertical && middleStartY !== 0) {
      const dy = (event.clientY - middleStartY) * 0.25;
      if (Math.abs(dy) > 1) element.scrollBy(0, dy);
    }
  };

  let wheelAccumTimer = null;

  const snapVerticalToIndex = (targetIdx) => {
    const h = element.clientHeight || 1;
    const maxIdx = Math.max(0, Math.round(element.scrollHeight / h) - 1);
    const clamped = Math.max(0, Math.min(maxIdx, targetIdx));
    const top = clamped * h;
    if (typeof element.scrollTo === 'function') {
      element.scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' });
    } else {
      element.scrollTop = top;
    }
  };

  const onWheel = (event) => {
    if (isVertical) {
      const dy = event.deltaY;
      if (Math.abs(dy) < 0.5) return;
      event.preventDefault();
      if (wheelLocked) return;

      wheelAccum += dy;
      clearTimeout(wheelAccumTimer);
      wheelAccumTimer = setTimeout(() => { wheelAccum = 0; }, 120);

      if (Math.abs(wheelAccum) >= 40) {
        const dir = wheelAccum > 0 ? 1 : -1;
        wheelAccum = 0;
        clearTimeout(wheelAccumTimer);
        wheelLocked = true;
        const h = element.clientHeight || 1;
        const curIdx = Math.round(element.scrollTop / h);
        snapVerticalToIndex(curIdx + dir);
        clearTimeout(settleTimer);
        settleTimer = setTimeout(() => {
          wheelLocked = false;
        }, 320);
      }
      return;
    }

    if (!onStepStage) return;
    const rawDelta = Math.abs(event.deltaX) >= Math.abs(event.deltaY)
      ? event.deltaX
      : (event.shiftKey ? event.deltaY : 0);
    if (rawDelta === 0) return;

    event.preventDefault();
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      wheelLocked = false;
      wheelAccum = 0;
    }, 250);

    if (wheelLocked) return;
    wheelAccum += rawDelta;
    if (Math.abs(wheelAccum) >= 40) {
      const step = wheelAccum > 0 ? 1 : -1;
      wheelAccum = 0;
      wheelLocked = true;
      onStepStage(step);
    }
  };

  const onMouseUp = () => {
    const wasMiddleOrScrollbar = !isVertical && onScrollEndSnap;
    stopPressAndMiddle();
    if (wasMiddleOrScrollbar) onScrollEndSnap();
  };

  const onScroll = () => {
    clearTimeout(scrollSnapTimer);
    if (isVertical) {
      scrollSnapTimer = setTimeout(() => {
        const h = element.clientHeight || 1;
        const nearest = Math.round(element.scrollTop / h);
        if (Math.abs(element.scrollTop - nearest * h) > 2) {
          snapVerticalToIndex(nearest);
        }
        onScrollEndSnap?.();
      }, 160);
      return;
    }
    if (!onScrollEndSnap) return;
    scrollSnapTimer = setTimeout(() => {
      onScrollEndSnap();
    }, 160);
  };

  const onContextMenu = (event) => {
    if (suppressedContextMenu) {
      suppressedContextMenu = false;
      event.preventDefault();
    }
  };

  element.addEventListener('mousedown', onMouseDown);
  element.addEventListener('wheel', onWheel, { passive: false });
  element.addEventListener('scroll', onScroll, { passive: true });
  element.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);

  return () => {
    stopAll();
    element.removeEventListener('mousedown', onMouseDown);
    element.removeEventListener('wheel', onWheel);
    element.removeEventListener('scroll', onScroll);
    element.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
  };
}
