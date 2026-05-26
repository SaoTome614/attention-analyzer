import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { saveTaskResult } from "../utils/taskResultApi";
import { formatPercentage } from "../utils/scoring";
import { buildMultiTaskComposite } from "../utils/scoring";

const TOTAL_CIRCLE_ROUNDS = 25;
const CIRCLE_MIN_DIAMETER_PX = 42;
const CIRCLE_MAX_DIAMETER_PX = 65;
const CIRCLE_WIDTH_VW = 5.2;
const SPACEBAR_NUMBER_DELAY_MS = 500;
const SPACEBAR_MIN_NUMBER = 3;
const SPACEBAR_MAX_NUMBER = 7;
const COUNTUP_DURATION_MS = 1200;
const CIRCLE_DISPLAY_DURATION_MS = 1000;

function getSpacebarNumberColor(number) {
  const colorMap = {
    7: "#8B0000",
    6: "#B22222",
    5: "#DC143C",
    4: "#FF0000",
    3: "#FF6347",
    2: "#FF7F50",
    1: "#FFA07A"
  };
  return colorMap[number] || "#f0f0f0";
}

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

  if (!previousPosition || minimumDistancePx <= 0) {
    const randomXpx = maxXpx > minXpx ? minXpx + Math.random() * (maxXpx - minXpx) : fallbackXpx;
    const randomYpx = maxYpx > minYpx ? minYpx + Math.random() * (maxYpx - minYpx) : fallbackYpx;
    return {
      x: (randomXpx / containerRect.width) * 100,
      y: (randomYpx / containerRect.height) * 100
    };
  }

  const prevCenterXpx = (previousPosition.x / 100) * containerRect.width + diameterPx / 2;
  const prevCenterYpx = (previousPosition.y / 100) * containerRect.height + diameterPx / 2;

  const randomXpx = maxXpx > minXpx ? minXpx + Math.random() * (maxXpx - minXpx) : fallbackXpx;
  const randomYpx = maxYpx > minYpx ? minYpx + Math.random() * (maxYpx - minYpx) : fallbackYpx;

  const newCenterXpx = randomXpx + diameterPx / 2;
  const newCenterYpx = randomYpx + diameterPx / 2;

  const dx = newCenterXpx - prevCenterXpx;
  const dy = newCenterYpx - prevCenterYpx;
  const distance = Math.hypot(dx, dy);

  if (distance >= minimumDistancePx) {
    return {
      x: (randomXpx / containerRect.width) * 100,
      y: (randomYpx / containerRect.height) * 100
    };
  }

  if (distance > 0) {
    const scale = minimumDistancePx / distance;
    const adjustedCenterXpx = prevCenterXpx + dx * scale;
    const adjustedCenterYpx = prevCenterYpx + dy * scale;

    let adjustedXpx = adjustedCenterXpx - diameterPx / 2;
    let adjustedYpx = adjustedCenterYpx - diameterPx / 2;

    adjustedXpx = Math.max(minXpx, Math.min(adjustedXpx, maxXpx));
    adjustedYpx = Math.max(minYpx, Math.min(adjustedYpx, maxYpx));

    return {
      x: (adjustedXpx / containerRect.width) * 100,
      y: (adjustedYpx / containerRect.height) * 100
    };
  }

  // Fallback: return the random position as-is
  return {
    x: (randomXpx / containerRect.width) * 100,
    y: (randomYpx / containerRect.height) * 100
  };
}

function MultiTask({ currentTask, onBack }) {
  const [circleRoundsRemaining, setCircleRoundsRemaining] = useState(TOTAL_CIRCLE_ROUNDS);
  const [isPractice, setIsPractice] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [isResultAnimationDone, setIsResultAnimationDone] = useState(false);
  const [circleVisible, setCircleVisible] = useState(true);
  const [circlePosition, setCirclePosition] = useState({ x: 50, y: 20 });
  const [circleFillProgress, setCircleFillProgress] = useState(1);
  const [spacebarNumber, setSpacebarNumber] = useState(null);
  const [spacebarMessage, setSpacebarMessage] = useState("");
  const [circleClickCount, setCircleClickCount] = useState(0);
  const [circleClickPrecisionRate, setCircleClickPrecisionRate] = useState(0);
  const [spacebarAccuracyRate, setSpacebarAccuracyRate] = useState(0);
  const [animatedCircleClickPrecisionRate, setAnimatedCircleClickPrecisionRate] = useState(0);
  const [animatedSpacebarAccuracyRate, setAnimatedSpacebarAccuracyRate] = useState(0);
  const [missMarkers, setMissMarkers] = useState([]);

  const taskContentRef = useRef(null);
  const startPromptRef = useRef(null);
  const initialPositionRef = useRef(true);
  const prevCirclePositionRef = useRef(null);
  const nextNumberTimerRef = useRef(null);
  const spacebarTimeoutRef = useRef(null);
  const circleAnimationFrameRef = useRef(null);
  const circleSequenceIdRef = useRef(0);
  const resultAnimationFrameRef = useRef(null);
  const pendingSpacebarSuccessRef = useRef(false);
  const spacebarSetsRef = useRef({ completed: 0, total: 0 });
  const circleStatsRef = useRef({ clicks: 0, appearances: 0 });
  const missMarkerIdRef = useRef(0);
  const missClickCountRef = useRef(0);
  const missedCircleCountRef = useRef(0);
  const saveSentRef = useRef(false);

  const clearNextNumberTimer = useCallback(() => {
    if (nextNumberTimerRef.current) {
      clearTimeout(nextNumberTimerRef.current);
      nextNumberTimerRef.current = null;
    }
  }, []);

  const clearSpacebarTimeout = useCallback(() => {
    if (spacebarTimeoutRef.current) {
      clearTimeout(spacebarTimeoutRef.current);
      spacebarTimeoutRef.current = null;
    }
  }, []);

  const clearCircleTimers = useCallback(() => {
    circleSequenceIdRef.current += 1;

    if (circleAnimationFrameRef.current) {
      cancelAnimationFrame(circleAnimationFrameRef.current);
      circleAnimationFrameRef.current = null;
    }
  }, []);

  const clearResultAnimation = useCallback(() => {
    if (resultAnimationFrameRef.current) {
      cancelAnimationFrame(resultAnimationFrameRef.current);
      resultAnimationFrameRef.current = null;
    }
  }, []);

  const resetToInitialScreen = useCallback(() => {
    clearNextNumberTimer();
    clearSpacebarTimeout();
    clearCircleTimers();
    clearResultAnimation();
    pendingSpacebarSuccessRef.current = false;

    setCircleRoundsRemaining(TOTAL_CIRCLE_ROUNDS);
    setIsRunning(false);
    setStarted(false);
    setIsFinished(false);
    setIsResultAnimationDone(false);
    setCircleVisible(true);
    setCirclePosition({ x: 50, y: 20 });
    setCircleFillProgress(1);
    setSpacebarNumber(null);
    setSpacebarMessage("");
    setCircleClickCount(0);
    setCircleClickPrecisionRate(0);
    setSpacebarAccuracyRate(0);
    setAnimatedCircleClickPrecisionRate(0);
    setAnimatedSpacebarAccuracyRate(0);
    setMissMarkers([]);
    spacebarSetsRef.current = { completed: 0, total: 0 };
    circleStatsRef.current = { clicks: 0, appearances: 0 };
    missClickCountRef.current = 0;
    missedCircleCountRef.current = 0;
    saveSentRef.current = false;
    // ensure the circle is reset to the initial fixed position and
    // prevent the layout-effect from recalculating it again
    setCirclePosition({ x: 50, y: 20 });
    initialPositionRef.current = false;
    prevCirclePositionRef.current = null;
  }, [
    clearNextNumberTimer,
    clearResultAnimation,
    clearSpacebarTimeout,
    clearCircleTimers
  ]);

  const exitPractice = useCallback(() => {
    setIsPractice(false);
    prevCirclePositionRef.current = null;
    resetToInitialScreen();
  }, [resetToInitialScreen]);

  const displayNextSpacebarNumber = useCallback(() => {
    clearNextNumberTimer();
    clearSpacebarTimeout();
    setSpacebarMessage("");
    pendingSpacebarSuccessRef.current = false;

    const newNumber = Math.floor(Math.random() * (SPACEBAR_MAX_NUMBER - SPACEBAR_MIN_NUMBER + 1)) + SPACEBAR_MIN_NUMBER;
    setSpacebarNumber(newNumber);
    spacebarSetsRef.current.total += 1;

    const timeoutMs = 0.5 * newNumber * 1000;
    spacebarTimeoutRef.current = setTimeout(() => {
      pendingSpacebarSuccessRef.current = false;
      setSpacebarNumber(null);
      nextNumberTimerRef.current = setTimeout(() => {
        displayNextSpacebarNumber();
      }, SPACEBAR_NUMBER_DELAY_MS);
    }, timeoutMs);
  }, [clearNextNumberTimer, clearSpacebarTimeout]);

  const finishTask = useCallback(() => {
    clearNextNumberTimer();
    clearSpacebarTimeout();
    clearCircleTimers();
    
    // If there's a pending spacebar success, count it as completed
    if (pendingSpacebarSuccessRef.current) {
      spacebarSetsRef.current.completed += 1;
    }
    
    pendingSpacebarSuccessRef.current = false;
    setIsRunning(false);
    setStarted(false);
    setIsFinished(true);
    setIsResultAnimationDone(false);
    setCircleVisible(false);
    setCircleFillProgress(0);
    setSpacebarNumber(null);
    setSpacebarMessage("");

    const { clicks, appearances } = circleStatsRef.current;
    const missCount = missClickCountRef.current + missedCircleCountRef.current;
    const rawClickPrecisionRate = appearances > 0 ? (1 - missCount / appearances) * 100 : 0;
    const clickPrecisionRate = Math.max(0, rawClickPrecisionRate);
    const { completed, total } = spacebarSetsRef.current;
    const activeSpacebarRoundCounted = spacebarNumber !== null ? 1 : 0;
    const adjustedTotal = Math.max(0, total - activeSpacebarRoundCounted);
    const rawAccuracyRate = adjustedTotal > 0 ? (completed / adjustedTotal) * 100 : 0;
    const accuracyRate = Math.max(0, rawAccuracyRate);

    setCircleClickCount(clicks);
    setCircleClickPrecisionRate(clickPrecisionRate);
    setSpacebarAccuracyRate(accuracyRate);
  }, [clearCircleTimers, clearNextNumberTimer, clearSpacebarTimeout, spacebarNumber]);

  const showNextCircle = useCallback(() => {
    clearCircleTimers();
    const sequenceId = circleSequenceIdRef.current;
    setCircleFillProgress(1);
    setCircleVisible(false);

    requestAnimationFrame(() => {
      if (circleSequenceIdRef.current !== sequenceId) {
        return;
      }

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
        const minimumDistancePx = diameterPx * 1.5;

        return createRandomCirclePositionWithConstraints(
          containerRect,
          diameterPx,
          spacebarTopPx,
          previousPosition,
          minimumDistancePx
        );
      });
      circleStatsRef.current.appearances += 1;
      setCircleVisible(true);

      const startedAt = performance.now();
      const animateCircleFill = (now) => {
        if (circleSequenceIdRef.current !== sequenceId) {
          return;
        }

        const elapsed = now - startedAt;
        const progress = Math.max(0, 1 - (elapsed / CIRCLE_DISPLAY_DURATION_MS));
        setCircleFillProgress(progress);

        if (elapsed < CIRCLE_DISPLAY_DURATION_MS) {
          circleAnimationFrameRef.current = requestAnimationFrame(animateCircleFill);
          return;
        }

        clearCircleTimers();
        setCircleFillProgress(0);
        setCircleVisible(false);
        missedCircleCountRef.current += 1;

        if (isPractice) {
          showNextCircle();
          return;
        }

        setCircleRoundsRemaining((previous) => {
          const next = Math.max(0, previous - 1);

          if (next <= 0) {
            finishTask();
          } else {
            showNextCircle();
          }

          return next;
        });
      };

      circleAnimationFrameRef.current = requestAnimationFrame(animateCircleFill);
    });
  }, [clearCircleTimers, finishTask, isPractice]);

  const startTask = useCallback((countInitialClick) => {
    clearNextNumberTimer();
    clearSpacebarTimeout();
    clearCircleTimers();
    clearResultAnimation();
    pendingSpacebarSuccessRef.current = false;

    spacebarSetsRef.current = { completed: 0, total: 0 };
    circleStatsRef.current = { clicks: 0, appearances: 0 };
    missMarkerIdRef.current = 0;
    setMissMarkers([]);
    missClickCountRef.current = 0;

    setCircleRoundsRemaining(TOTAL_CIRCLE_ROUNDS);
    setStarted(true);
    setIsRunning(true);
    setIsFinished(false);
    setIsResultAnimationDone(false);
    setCircleVisible(true);
    setCircleFillProgress(1);
    setSpacebarNumber(null);
    setSpacebarMessage("");
    setCircleClickCount(0);
    setCircleClickPrecisionRate(0);
    setSpacebarAccuracyRate(0);
    setAnimatedCircleClickPrecisionRate(0);
    setAnimatedSpacebarAccuracyRate(0);
    saveSentRef.current = false;

    showNextCircle();
  }, [
    clearResultAnimation,
    clearSpacebarTimeout,
    clearCircleTimers,
    showNextCircle,
    clearNextNumberTimer
  ]);

  const circleDiameterPx = getCircleDiameterPx();
  const circleRadiusPx = Math.round(circleDiameterPx / 2);
  const spacebarHeightPx = Math.round(36 * 1.5);
  const spacebarWidthPx = Math.round(spacebarHeightPx * 6);
  const spacebarMaxWidth = Math.round(420 * 1.5);
  const spacebarBottomPx = Math.max(0, circleRadiusPx - Math.round(spacebarHeightPx / 2));

  useLayoutEffect(() => {
    if (started || isFinished) return;

    // Only compute initial automatic position once on mount. After that
    // keep the circle at its explicit position (so toggling PRACTICE won't shift it).
    if (!initialPositionRef.current) return;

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
    initialPositionRef.current = false;
  }, [isFinished, started]);

  const handleCircleClick = useCallback(() => {
    if (isFinished || (!isRunning && started)) {
      return;
    }

    if (!started) {
      startTask(false);
      return;
    }

    circleStatsRef.current.clicks += 1;
    clearCircleTimers();
    setCircleFillProgress(0);

    if (isPractice) {
      showNextCircle();
      return;
    }

    setCircleRoundsRemaining((previous) => {
      const next = Math.max(0, previous - 1);

      if (next <= 0) {
        finishTask();
      } else {
        showNextCircle();
      }

      return next;
    });
  }, [clearCircleTimers, finishTask, isFinished, isRunning, isPractice, showNextCircle, startTask, started]);

  const handleTaskContentClick = useCallback((event) => {
    if (!started || isFinished) {
      return;
    }

    const target = event.target;
    if (target instanceof HTMLElement && target.closest(".multi-task-circle")) {
      return;
    }

    const container = taskContentRef.current;
    if (!container) {
      return;
    }

    const rect = container.getBoundingClientRect();
    const missX = event.clientX - rect.left;
    const missY = event.clientY - rect.top;

    circleStatsRef.current.clicks += 1;
    missClickCountRef.current += 1;
    const markerId = missMarkerIdRef.current += 1;
    setMissMarkers((previous) => [...previous, { id: markerId, x: missX, y: missY }]);

    window.setTimeout(() => {
      setMissMarkers((previous) => previous.filter((marker) => marker.id !== markerId));
    }, 520);
  }, [isFinished, started]);

  const handleSpacebarPress = useCallback(() => {
    if (!isRunning || isFinished) {
      return;
    }

    if (spacebarNumber === null) {
      if (pendingSpacebarSuccessRef.current) {
        pendingSpacebarSuccessRef.current = false;
        clearNextNumberTimer();
        setSpacebarMessage("多すぎます");
        nextNumberTimerRef.current = setTimeout(() => {
          displayNextSpacebarNumber();
        }, SPACEBAR_NUMBER_DELAY_MS);
      }
      return;
    }

    if (spacebarNumber <= 0) {
      return;
    }

    setSpacebarMessage("");

    const newNumber = spacebarNumber - 1;
    setSpacebarNumber(newNumber);

    if (newNumber === 0) {
      clearSpacebarTimeout();
      pendingSpacebarSuccessRef.current = true;
      setSpacebarNumber(null);
      nextNumberTimerRef.current = setTimeout(() => {
        if (pendingSpacebarSuccessRef.current) {
          spacebarSetsRef.current.completed += 1;
        }
        pendingSpacebarSuccessRef.current = false;
        displayNextSpacebarNumber();
      }, SPACEBAR_NUMBER_DELAY_MS);
    }
  }, [
    clearNextNumberTimer,
    clearSpacebarTimeout,
    displayNextSpacebarNumber,
    isFinished,
    isRunning,
    spacebarNumber
  ]);

  useEffect(() => {
    if (!started || !isRunning || isFinished) return;

    nextNumberTimerRef.current = setTimeout(() => {
      displayNextSpacebarNumber();
    }, SPACEBAR_NUMBER_DELAY_MS);

    return () => {
      clearNextNumberTimer();
    };
  }, [started, isRunning, isFinished, displayNextSpacebarNumber, clearNextNumberTimer]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.code !== "Space") {
        return;
      }

      event.preventDefault();

      if (isFinished) {
        if (!isResultAnimationDone) {
          return;
        }

        resetToInitialScreen();
        return;
      }

      handleSpacebarPress();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleSpacebarPress, isFinished, isResultAnimationDone, resetToInitialScreen]);

  useEffect(() => {
    if (!isFinished) {
      clearResultAnimation();
      setIsResultAnimationDone(false);
      setAnimatedCircleClickPrecisionRate(0);
      setAnimatedSpacebarAccuracyRate(0);
      return;
    }

    clearResultAnimation();
    setIsResultAnimationDone(false);

    if (circleClickCount <= 0 && circleClickPrecisionRate <= 0 && spacebarAccuracyRate <= 0) {
      setAnimatedCircleClickPrecisionRate(0);
      setAnimatedSpacebarAccuracyRate(0);
      setIsResultAnimationDone(true);
      return;
    }

    const startedAt = performance.now();

    const animate = (now) => {
      const elapsed = now - startedAt;
      const progress = Math.min(1, elapsed / COUNTUP_DURATION_MS);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextCirclePrecisionRate = Math.round((circleClickPrecisionRate * eased) * 10) / 10;
      const nextSpacebarAccuracyRate = Math.round((spacebarAccuracyRate * eased) * 10) / 10;

      setAnimatedCircleClickPrecisionRate(nextCirclePrecisionRate);
      setAnimatedSpacebarAccuracyRate(nextSpacebarAccuracyRate);

      if (progress < 1) {
        resultAnimationFrameRef.current = requestAnimationFrame(animate);
      } else {
        resultAnimationFrameRef.current = null;
        setIsResultAnimationDone(true);
      }
    };

    resultAnimationFrameRef.current = requestAnimationFrame(animate);

    return () => {
      clearResultAnimation();
    };
  }, [circleClickCount, circleClickPrecisionRate, clearResultAnimation, isFinished, spacebarAccuracyRate]);

  useEffect(() => {
    return () => {
      clearNextNumberTimer();
      clearSpacebarTimeout();
      clearCircleTimers();
      clearResultAnimation();
    };
  }, [clearNextNumberTimer, clearResultAnimation, clearSpacebarTimeout, clearCircleTimers]);

  useEffect(() => {
    console.log("[MultiTask] Save effect check:", { isFinished, saveSentRef: saveSentRef.current });
    
    if (!isFinished || saveSentRef.current) {
      return;
    }

    console.log("[MultiTask] Triggering save...", { circleClickPrecisionRate, spacebarAccuracyRate });
    saveSentRef.current = true;

    void saveTaskResult("multi_task", {
      clickScore: Math.round(circleClickPrecisionRate * 10) / 10,
      pushScore: Math.round(spacebarAccuracyRate * 10) / 10,
      missedCircleCount: missedCircleCountRef.current,
      representativeValue: buildMultiTaskComposite(
        Math.round(circleClickPrecisionRate * 10) / 10,
        Math.round(spacebarAccuracyRate * 10) / 10
      )
    }).then((result) => {
      console.log("[MultiTask] Save success:", result);
    }).catch((error) => {
      console.error("[MultiTask] 保存失敗:", error);
      saveSentRef.current = false;
    });
  }, [circleClickPrecisionRate, isFinished, spacebarAccuracyRate]);

  const circleRoundsCompleted = TOTAL_CIRCLE_ROUNDS - circleRoundsRemaining;

  return (
    <div className={`app-container task-page-container${isPractice ? " practice" : ""}`}>
      <div className="task-page-header">
        <span className="task-emoji task-page-emoji" aria-hidden="true">
          {currentTask.emoji}
        </span>
        <div className="reaction-title-block">
          <h1 className="task-page-title">{currentTask.title}</h1>
          <div className="reaction-subtitle-row">
            <p className="task-page-subtitle">{currentTask.subtitle}</p>
            <div style={{ marginLeft: "auto", position: "relative", minWidth: 0 }}>
              <p
                className="reaction-rule reaction-rule-inline"
                style={{
                  position: "absolute",
                  right: 0,
                  top: "-1.2em",
                  margin: 0,
                  textAlign: "right",
                  whiteSpace: "nowrap"
                }}
              >
                <span style={{ color: "#0066cc" }}>青い</span>円をクリックしつつ、スペースキーを
              </p>
              <p
                className="reaction-rule reaction-rule-inline"
                style={{
                  margin: 0,
                  textAlign: "right",
                  whiteSpace: "nowrap"
                }}
              >
                表示された回数だけ押してください
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className={`task-frame multi-task-frame`} aria-label="マルチタスク">
        <div className="multi-task-content" ref={taskContentRef} onClick={handleTaskContentClick}>
          {isFinished ? (
            <div className="inhibitory-result-block">
              <div className="inhibitory-result-section">
                <p className="reaction-average-label inhibitory-result-label">Click</p>
                <p className="reaction-average-value inhibitory-result-value">{formatPercentage(animatedCircleClickPrecisionRate)} %</p>
              </div>
              <div className="inhibitory-result-spacer" aria-hidden="true" />
              <div className="inhibitory-result-section">
                <p className="reaction-average-label inhibitory-result-label">Press</p>
                <p className="reaction-average-value inhibitory-result-value">{formatPercentage(animatedSpacebarAccuracyRate)} %</p>
              </div>
            </div>
          ) : (
            <>
              {circleVisible && (
                <button
                  type="button"
                  className="multi-task-circle"
                  style={{
                    left: `${circlePosition.x}%`,
                    top: `${circlePosition.y}%`,
                    "--circle-empty-angle": `${Math.max(0, (1 - circleFillProgress) * 360)}deg`
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    handleCircleClick();
                  }}
                  aria-label="青い円"
                />
              )}
              {missMarkers.map((marker) => (
                <span
                  key={marker.id}
                  aria-hidden="true"
                  className="multi-task-miss-marker"
                  style={{ left: marker.x, top: marker.y }}
                >
                  ✖
                </span>
              ))}
              {!started && (
                <p ref={startPromptRef} className={`reaction-main-text ${"task-start-prompt"}`}>青い円をクリックして開始</p>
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
                  background: spacebarNumber !== null ? getSpacebarNumberColor(spacebarNumber) : "#f0f0f0",
                  boxShadow: "inset 0 -2px 0 rgba(0,0,0,0.06)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#666",
                  fontSize: 14,
                  userSelect: "none",
                  transition: "background-color 0.1s ease-out"
                }}
              >
                {spacebarMessage && (
                  <span style={{
                    fontSize: "clamp(14px, 2vw, 22px)",
                    fontWeight: "700",
                    color: "#42516c"
                  }}>
                    {spacebarMessage}
                  </span>
                )}
                {!spacebarMessage && spacebarNumber !== null && (
                  <span style={{
                    fontSize: "clamp(20px, 2.5vw, 34px)",
                    fontWeight: "700",
                    color: "#fff",
                    transform: "translateY(-1.25px)"
                  }}>
                    {spacebarNumber}
                  </span>
                )}
              </div>
            </>
          )}
          {isFinished && isResultAnimationDone && (
            <p className="reaction-rule task-start-prompt task-retry-prompt">スペースキーを押してリトライ</p>
          )}
        </div>
      </div>

      <div className="task-page-actions inhibitory-actions">
        {isPractice ? (
          <p className="practice-mode-banner reaction-rule">現在 練習モード</p>
        ) : (
          <div className="reaction-meter inhibitory-meter" aria-label="円の進捗">
            {Array.from({ length: TOTAL_CIRCLE_ROUNDS }, (_, index) => (
              <span
                key={index}
                className={`reaction-meter-cell ${index < circleRoundsCompleted ? "reaction-meter-cell-success" : ""}`}
                aria-hidden="true"
              />
            ))}
          </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="dashboard-menu-button task-practice-button"
            type="button"
            disabled={!isPractice && (started || isFinished || isResultAnimationDone)}
            onClick={() => { if (isPractice) { exitPractice(); } else { prevCirclePositionRef.current = circlePosition; setIsPractice(true); } }}
          >
            <span className="menu-text">PRACTICE</span>
          </button>
          <button className="dashboard-menu-button task-back-button" type="button" onClick={onBack}>
            <span className="menu-text">戻る</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default MultiTask;