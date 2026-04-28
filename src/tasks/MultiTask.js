import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const TASK_DURATION_SECONDS = 30;
const CIRCLE_MIN_DIAMETER_PX = 42;
const CIRCLE_MAX_DIAMETER_PX = 65;
const CIRCLE_WIDTH_VW = 5.2;

function getCircleDiameterPx() {
  if (typeof window === "undefined") {
    return CIRCLE_MIN_DIAMETER_PX;
  }

  const responsiveSize = (window.innerWidth * CIRCLE_WIDTH_VW) / 100;
  return Math.max(CIRCLE_MIN_DIAMETER_PX, Math.min(responsiveSize, CIRCLE_MAX_DIAMETER_PX));
}


function createRandomCirclePositionWithConstraints(containerRect, diameterPx, spacebarTopPx, previousPosition, minimumDistancePx) {
  const minXpx = diameterPx;
  const maxXpx = containerRect.width - diameterPx;
  const minYpx = diameterPx;
  const maxYpx = spacebarTopPx - diameterPx;

  const fallbackXpx = containerRect.width / 2;
  const fallbackYpx = Math.max(minYpx, Math.min(containerRect.height / 2, maxYpx));

  let randomXpx = maxXpx > minXpx ? minXpx + Math.random() * (maxXpx - minXpx) : fallbackXpx;
  let randomYpx = maxYpx > minYpx ? minYpx + Math.random() * (maxYpx - minYpx) : fallbackYpx;

  if (previousPosition && minimumDistancePx > 0) {
    const previousXpx = (previousPosition.x / 100) * containerRect.width;
    const previousYpx = (previousPosition.y / 100) * containerRect.height;

    let dx = randomXpx - previousXpx;
    let dy = randomYpx - previousYpx;
    let distance = Math.hypot(dx, dy);

    if (distance < minimumDistancePx) {
      if (distance < 1e-6) {
        dx = 1;
        dy = 0;
        distance = 1;
      }

      const scale = minimumDistancePx / distance;
      randomXpx = previousXpx + dx * scale;
      randomYpx = previousYpx + dy * scale;

      randomXpx = Math.max(minXpx, Math.min(randomXpx, maxXpx));
      randomYpx = Math.max(minYpx, Math.min(randomYpx, maxYpx));

      const adjustedDistance = Math.hypot(randomXpx - previousXpx, randomYpx - previousYpx);

      if (adjustedDistance < minimumDistancePx) {
        const corners = [
          { x: minXpx, y: minYpx },
          { x: minXpx, y: maxYpx },
          { x: maxXpx, y: minYpx },
          { x: maxXpx, y: maxYpx }
        ];

        let farthestCorner = corners[0];
        let farthestDistance = Math.hypot(corners[0].x - previousXpx, corners[0].y - previousYpx);

        for (let index = 1; index < corners.length; index += 1) {
          const cornerDistance = Math.hypot(corners[index].x - previousXpx, corners[index].y - previousYpx);
          if (cornerDistance > farthestDistance) {
            farthestDistance = cornerDistance;
            farthestCorner = corners[index];
          }
        }

        randomXpx = farthestCorner.x;
        randomYpx = farthestCorner.y;
      }
    }
  }

  return {
    x: (randomXpx / containerRect.width) * 100,
    y: (randomYpx / containerRect.height) * 100
  };
}

function MultiTask({ currentTask, onBack }) {
  const [secondsLeft, setSecondsLeft] = useState(TASK_DURATION_SECONDS);
  const [isRunning, setIsRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [circleVisible, setCircleVisible] = useState(true);
  const [circlePosition, setCirclePosition] = useState({ x: 50, y: 20 });

  const countdownIntervalRef = useRef(null);
  const taskContentRef = useRef(null);
  const startPromptRef = useRef(null);

  const clearCountdownTimer = useCallback(() => {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  const showNextCircle = useCallback(() => {
    setCircleVisible(false);

    requestAnimationFrame(() => {
      setCirclePosition((previousPosition) => {
        const containerRect = taskContentRef.current?.getBoundingClientRect();

        if (!containerRect || containerRect.width <= 0 || containerRect.height <= 0) {
          return { x: 50, y: 20 };
        }

        const diameterPx = getCircleDiameterPx();
        const circleRadiusPx = Math.round(diameterPx / 2);
        const localSpacebarHeightPx = Math.round(36 * 1.5);
        const localSpacebarBottomPx = Math.max(0, circleRadiusPx - Math.round(localSpacebarHeightPx / 2));
        const spacebarTopPx = containerRect.height - localSpacebarBottomPx - localSpacebarHeightPx;
        const minimumDistancePx = diameterPx * 2;

        return createRandomCirclePositionWithConstraints(
          containerRect,
          diameterPx,
          spacebarTopPx,
          previousPosition,
          minimumDistancePx
        );
      });
      setCircleVisible(true);
    });
  }, []);

  const startCountdownTimer = useCallback(() => {
    clearCountdownTimer();

    countdownIntervalRef.current = setInterval(() => {
      setSecondsLeft((previous) => {
        if (previous <= 1) {
          clearCountdownTimer();
          setIsRunning(false);
          setCircleVisible(false);
          return 0;
        }

        return previous - 1;
      });
    }, 1000);
  }, [clearCountdownTimer]);
  const circleDiameterPx = getCircleDiameterPx();
  const circleRadiusPx = Math.round(circleDiameterPx / 2);
  const spacebarHeightPx = Math.round(36 * 1.5);
  const spacebarWidthPx = Math.round(spacebarHeightPx * 6);
  const spacebarMaxWidth = Math.round(420 * 1.5);
  const spacebarBottomPx = Math.max(0, circleRadiusPx - Math.round(spacebarHeightPx / 2));

  useLayoutEffect(() => {
    if (started) return;

    const container = taskContentRef.current;
    const promptEl = startPromptRef.current;

    if (!container || !promptEl) return;

    const containerRect = container.getBoundingClientRect();
    const promptRect = promptEl.getBoundingClientRect();

      const promptTopYPercent = ((promptRect.top - containerRect.top) / containerRect.height) * 100;
      const midpointY = promptTopYPercent / 2;
    const verticalPadding = 14;
    const clampedX = 50;
    const clampedY = Math.max(verticalPadding, Math.min(midpointY, 100 - verticalPadding));

    setCirclePosition({ x: clampedX, y: clampedY });
  }, [started]);

  const handleCircleClick = useCallback(() => {
    if (!started) {
      setStarted(true);
      setIsRunning(true);
      startCountdownTimer();
      showNextCircle();
      return;
    }

    if (!isRunning) {
      return;
    }

    showNextCircle();
  }, [isRunning, showNextCircle, started, startCountdownTimer]);

  useEffect(() => {
    return () => {
      clearCountdownTimer();
    };
  }, [clearCountdownTimer]);

  const countdownProgressRatio = Math.max(0, secondsLeft / TASK_DURATION_SECONDS);
  const countdownProgressDeg = Math.round(countdownProgressRatio * 360);
  return (
    <div className="app-container task-page-container">
      <div className="task-page-header">
        <span className="task-emoji task-page-emoji" aria-hidden="true">
          {currentTask.emoji}
        </span>
        <div className="reaction-title-block">
          <h1 className="task-page-title">{currentTask.title}</h1>
          <div className="reaction-subtitle-row">
            <p className="task-page-subtitle">{currentTask.subtitle}</p>
            <p className="reaction-rule reaction-rule-inline">
              青い円をクリックし続けてください
            </p>
          </div>
        </div>
      </div>

      <div className="task-frame multi-task-frame" aria-label="マルチタスク">
        <div className="multi-task-content" ref={taskContentRef}>
          {circleVisible && (
            <button
              type="button"
              className="multi-task-circle"
              style={{ left: `${circlePosition.x}%`, top: `${circlePosition.y}%` }}
              onClick={handleCircleClick}
              aria-label="青い円"
            />
          )}
          {!started && (
            <p ref={startPromptRef} className={`reaction-main-text ${'task-start-prompt'}`}>青い円をクリックして開始</p>
          )}
          <div
            className="multi-task-spacebar"
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "50%",
              transform: "translateX(-50%)",
              bottom: `${spacebarBottomPx}px`,
              width: spacebarWidthPx,
              maxWidth: spacebarMaxWidth,
              height: spacebarHeightPx,
              borderRadius: 8,
              background: "#f0f0f0",
              boxShadow: "inset 0 -2px 0 rgba(0,0,0,0.06)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#666",
              fontSize: 14,
              userSelect: "none"
            }}
          />
        </div>
      </div>

      <div className="task-page-actions multi-task-actions">
        <div className="multi-task-countdown-wrap" aria-live="polite">
          <span
            className="multi-task-countdown-pie"
            style={{
              background: `conic-gradient(#f3b230 0deg ${countdownProgressDeg}deg, rgba(243, 178, 48, 0.14) ${countdownProgressDeg}deg 360deg)`
            }}
            aria-hidden="true"
          />
          <p className="multi-task-countdown">{secondsLeft}</p>
        </div>
        <button className="dashboard-menu-button task-back-button" type="button" onClick={onBack}>
          <span className="menu-text">戻る</span>
        </button>
      </div>
    </div>
  );
}

export default MultiTask;