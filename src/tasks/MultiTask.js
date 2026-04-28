import { useCallback, useEffect, useRef, useState } from "react";

const TASK_DURATION_SECONDS = 30;
const RANDOM_POSITION_MAX_TRIES = 40;
const CIRCLE_MIN_DIAMETER_PX = 42;
const CIRCLE_MAX_DIAMETER_PX = 65;
const CIRCLE_WIDTH_VW = 5.2;

function createRandomCirclePosition() {
  const horizontalPadding = 12;
  const verticalPadding = 14;

  return {
    x: horizontalPadding + Math.random() * (100 - horizontalPadding * 2),
    y: verticalPadding + Math.random() * (100 - verticalPadding * 2)
  };
}

function getCircleDiameterPx() {
  if (typeof window === "undefined") {
    return CIRCLE_MIN_DIAMETER_PX;
  }

  const responsiveSize = (window.innerWidth * CIRCLE_WIDTH_VW) / 100;
  return Math.max(CIRCLE_MIN_DIAMETER_PX, Math.min(responsiveSize, CIRCLE_MAX_DIAMETER_PX));
}

function getDistancePx(positionA, positionB, containerRect) {
  const dx = ((positionA.x - positionB.x) / 100) * containerRect.width;
  const dy = ((positionA.y - positionB.y) / 100) * containerRect.height;

  return Math.hypot(dx, dy);
}

function createRandomCirclePositionWithMargin(containerRect, diameterPx) {
  const paddingPercentX = (diameterPx / containerRect.width) * 100;
  const paddingPercentY = (diameterPx / containerRect.height) * 100;

  return {
    x: paddingPercentX + Math.random() * (100 - paddingPercentX * 2),
    y: paddingPercentY + Math.random() * (100 - paddingPercentY * 2)
  };
}

function DualTask({ currentTask, onBack }) {
  const [secondsLeft, setSecondsLeft] = useState(TASK_DURATION_SECONDS);
  const [isRunning, setIsRunning] = useState(true);
  const [circleVisible, setCircleVisible] = useState(true);
  const [circlePosition, setCirclePosition] = useState(() => createRandomCirclePosition());

  const countdownIntervalRef = useRef(null);
  const taskContentRef = useRef(null);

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
          return createRandomCirclePosition();
        }

        const minimumDistancePx = getCircleDiameterPx() * 2;
        let fallbackPosition = createRandomCirclePosition();

        for (let index = 0; index < RANDOM_POSITION_MAX_TRIES; index += 1) {
          const candidate = createRandomCirclePositionWithMargin(containerRect, minimumDistancePx);

          if (!previousPosition || getDistancePx(candidate, previousPosition, containerRect) >= minimumDistancePx) {
            return candidate;
          }

          fallbackPosition = candidate;
        }

        return fallbackPosition;
      });
      setCircleVisible(true);
    });
  }, []);

  const handleCircleClick = useCallback(() => {
    if (!isRunning) {
      return;
    }

    showNextCircle();
  }, [isRunning, showNextCircle]);

  useEffect(() => {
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

      <div className="task-frame dual-task-frame" aria-label="マルチタスク">
        <div className="dual-task-content" ref={taskContentRef}>
          {circleVisible && (
            <button
              type="button"
              className="dual-task-circle"
              style={{ left: `${circlePosition.x}%`, top: `${circlePosition.y}%` }}
              onClick={handleCircleClick}
              aria-label="青い円"
            />
          )}
          {!isRunning && <p className="dual-task-finished-text">終了</p>}
        </div>
      </div>

      <div className="task-page-actions dual-task-actions">
        <div className="dual-task-countdown-wrap" aria-live="polite">
          <span
            className="dual-task-countdown-pie"
            style={{
              background: `conic-gradient(#f3b230 0deg ${countdownProgressDeg}deg, rgba(243, 178, 48, 0.14) ${countdownProgressDeg}deg 360deg)`
            }}
            aria-hidden="true"
          />
          <p className="dual-task-countdown">{secondsLeft}</p>
        </div>
        <button className="dashboard-menu-button task-back-button" type="button" onClick={onBack}>
          <span className="menu-text">戻る</span>
        </button>
      </div>
    </div>
  );
}

export default DualTask;
