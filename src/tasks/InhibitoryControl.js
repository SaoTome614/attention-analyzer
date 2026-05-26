import { useCallback, useEffect, useRef, useState } from "react";
import { saveTaskResult } from "../utils/taskResultApi";
import { buildInhibitoryComposite } from "../utils/scoring";

const TOTAL_ROUNDS = 25;
const COUNTDOWN_SECONDS = 3;
const NEXT_ROUND_DELAY_MS = 500;
const RED_AUTO_ADVANCE_MS = 1000;
const COUNTUP_DURATION_MS = 1200;

function formatPercentage(value) {
  return value.toFixed(1);
}

function generateRoundColors() {
  const sequence = Array(TOTAL_ROUNDS).fill("green");

  for (let index = 0; index < TOTAL_ROUNDS; index += 1) {
    if (Math.random() < 0.35) {
      sequence[index] = "red";
    }
  }

  return sequence;
}

function InhibitoryControl({ currentTask, onBack }) {
  const [isStarted, setIsStarted] = useState(false);
  const [isPractice, setIsPractice] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [isResultAnimationDone, setIsResultAnimationDone] = useState(false);
  const [currentColor, setCurrentColor] = useState(null);
  const [displayText, setDisplayText] = useState("スペースキーを押して開始");
  const [countdown, setCountdown] = useState(0);
  const [meterSlots, setMeterSlots] = useState(() => Array(TOTAL_ROUNDS).fill("empty"));
  const [mispressCount, setMispressCount] = useState(0);
  const [redRoundCount, setRedRoundCount] = useState(0);
  const [averageGreenReactionMs, setAverageGreenReactionMs] = useState(0);
  const [animatedRedIgnoreRate, setAnimatedRedIgnoreRate] = useState(0);
  const [animatedAverageGreenReactionMs, setAnimatedAverageGreenReactionMs] = useState(0);

  const roundsRef = useRef([]);
  const roundIndexRef = useRef(-1);
  const greenStartTimeRef = useRef(null);
  const greenReactionTimesRef = useRef([]);
  const redRoundCountRef = useRef(0);
  const mispressCountRef = useRef(0);
  const nextRoundTimerRef = useRef(null);
  const countdownIntervalRef = useRef(null);
  const redAutoAdvanceTimerRef = useRef(null);
  const resultAnimationFrameRef = useRef(null);
  const saveSentRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (nextRoundTimerRef.current) {
      clearTimeout(nextRoundTimerRef.current);
      nextRoundTimerRef.current = null;
    }

    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }

    if (redAutoAdvanceTimerRef.current) {
      clearTimeout(redAutoAdvanceTimerRef.current);
      redAutoAdvanceTimerRef.current = null;
    }
  }, []);

  const clearResultAnimation = useCallback(() => {
    if (resultAnimationFrameRef.current) {
      cancelAnimationFrame(resultAnimationFrameRef.current);
      resultAnimationFrameRef.current = null;
    }
  }, []);

  const updateMeterSlot = useCallback((index, status) => {
    setMeterSlots((prev) => {
      const next = [...prev];
      next[index] = status;
      return next;
    });
  }, []);

  const finishTask = useCallback(() => {
    clearTimers();
    setCurrentColor(null);
    setIsFinished(true);
    setIsStarted(false);
    setIsResultAnimationDone(false);
    setCountdown(0);
    setDisplayText("");

    const totalGreenReaction = greenReactionTimesRef.current.reduce((sum, value) => sum + value, 0);
    const average =
      greenReactionTimesRef.current.length > 0
        ? Math.round(totalGreenReaction / greenReactionTimesRef.current.length)
        : 0;

    setMispressCount(mispressCountRef.current);
    setRedRoundCount(redRoundCountRef.current);
    setAverageGreenReactionMs(average);
  }, [clearTimers]);

  const showRound = useCallback((nextIndex) => {
    if (nextIndex >= TOTAL_ROUNDS) {
      if (isPractice) {
        nextIndex = 0;
      } else {
        finishTask();
        return;
      }
    }

    const nextColor = roundsRef.current[nextIndex];

    roundIndexRef.current = nextIndex;
    setCurrentColor(nextColor);
    setDisplayText("");
    setCountdown(0);

    if (nextColor === "green") {
      greenStartTimeRef.current = performance.now();
    } else {
      greenStartTimeRef.current = null;
      redRoundCountRef.current += 1;
      setRedRoundCount(redRoundCountRef.current);
    }

    if (nextColor === "red") {
      redAutoAdvanceTimerRef.current = setTimeout(() => {
        const activeIndex = roundIndexRef.current;

        if (activeIndex !== nextIndex || roundsRef.current[activeIndex] !== "red") {
          return;
        }

        clearTimers();
        updateMeterSlot(activeIndex, "success");
        setCurrentColor(null);

        nextRoundTimerRef.current = setTimeout(() => {
          showRound(activeIndex + 1);
        }, NEXT_ROUND_DELAY_MS);
      }, RED_AUTO_ADVANCE_MS);
    }
  }, [clearTimers, finishTask, updateMeterSlot, isPractice]);

  const completeCurrentRound = useCallback(() => {
    const activeIndex = roundIndexRef.current;

    if (activeIndex < 0 || activeIndex >= TOTAL_ROUNDS) {
      return;
    }

    const activeColor = roundsRef.current[activeIndex];
    const meterStatus = activeColor === "green" ? "success" : "fail";

    if (activeColor === "green" && greenStartTimeRef.current) {
      const reactionMs = Math.max(0, Math.round(performance.now() - greenStartTimeRef.current));
      greenReactionTimesRef.current = [...greenReactionTimesRef.current, reactionMs];
    }

    if (activeColor === "red") {
      mispressCountRef.current += 1;
      setMispressCount(mispressCountRef.current);
    }

    clearTimers();
    if (!isPractice) {
      updateMeterSlot(activeIndex, meterStatus);
    }
    setCurrentColor(null);
    setDisplayText("");
    greenStartTimeRef.current = null;

    nextRoundTimerRef.current = setTimeout(() => {
      showRound(activeIndex + 1);
    }, NEXT_ROUND_DELAY_MS);
  }, [clearTimers, showRound, updateMeterSlot, isPractice]);

  const beginInitialCountdown = useCallback(() => {
    clearTimers();
    setCountdown(COUNTDOWN_SECONDS);
    setDisplayText("");

    let remaining = COUNTDOWN_SECONDS;

    countdownIntervalRef.current = setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);

      if (remaining <= 0) {
        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }

        showRound(0);
      }
    }, 1000);
  }, [clearTimers, showRound]);

  const startTask = useCallback(() => {
    if (isStarted) {
      return;
    }

    roundsRef.current = generateRoundColors();
    roundIndexRef.current = -1;
    greenStartTimeRef.current = null;
    greenReactionTimesRef.current = [];
    redRoundCountRef.current = 0;
    mispressCountRef.current = 0;
    setIsStarted(true);
    setIsFinished(false);
    setIsResultAnimationDone(false);
    setCurrentColor(null);
    setDisplayText("");
    setMispressCount(0);
    setRedRoundCount(0);
    setAverageGreenReactionMs(0);
    setAnimatedRedIgnoreRate(0);
    setAnimatedAverageGreenReactionMs(0);
    setMeterSlots(Array(TOTAL_ROUNDS).fill("empty"));
    saveSentRef.current = false;
    beginInitialCountdown();
  }, [beginInitialCountdown, isStarted]);

  const exitPractice = useCallback(() => {
    // Reset UI and internal refs to initial pre-start state
    setIsPractice(false);
    setIsStarted(false);
    setIsFinished(false);
    setIsResultAnimationDone(false);
    setCurrentColor(null);
    setDisplayText("スペースキーを押して開始");
    setCountdown(0);
    setMispressCount(0);
    setRedRoundCount(0);
    setAverageGreenReactionMs(0);
    setAnimatedRedIgnoreRate(0);
    setAnimatedAverageGreenReactionMs(0);
    setMeterSlots(Array(TOTAL_ROUNDS).fill("empty"));

    roundsRef.current = [];
    roundIndexRef.current = -1;
    greenStartTimeRef.current = null;
    greenReactionTimesRef.current = [];
    redRoundCountRef.current = 0;
    mispressCountRef.current = 0;
    saveSentRef.current = false;

    clearTimers();
    clearResultAnimation();
  }, [clearResultAnimation, clearTimers]);


  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.code !== "Space") {
        return;
      }

      event.preventDefault();

      if (!isStarted) {
        if (isFinished && !isResultAnimationDone) {
          return;
        }

        startTask();
        return;
      }

      if (isFinished || !currentColor) {
        return;
      }

      completeCurrentRound();
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [completeCurrentRound, currentColor, isFinished, isResultAnimationDone, isStarted, startTask]);

  useEffect(() => {
    if (!isFinished) {
      clearResultAnimation();
      setIsResultAnimationDone(false);
      setAnimatedRedIgnoreRate(0);
      setAnimatedAverageGreenReactionMs(0);
      return;
    }

    clearResultAnimation();
    setIsResultAnimationDone(false);

    if (redRoundCount <= 0 && averageGreenReactionMs <= 0) {
      setAnimatedRedIgnoreRate(0);
      setAnimatedAverageGreenReactionMs(0);
      setIsResultAnimationDone(true);
      return;
    }

    const targetRedIgnoreRate = redRoundCount > 0 ? ((redRoundCount - mispressCount) / redRoundCount) * 100 : 0;

    const startAt = performance.now();

    const animate = (now) => {
      const elapsed = now - startAt;
      const progress = Math.min(1, elapsed / COUNTUP_DURATION_MS);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      const nextRedIgnoreRate = Math.round((targetRedIgnoreRate * easedProgress) * 10) / 10;
      const nextAverageValue = Math.round(averageGreenReactionMs * easedProgress);

      setAnimatedRedIgnoreRate(nextRedIgnoreRate);
      setAnimatedAverageGreenReactionMs(nextAverageValue);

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
  }, [averageGreenReactionMs, clearResultAnimation, isFinished, mispressCount, redRoundCount]);

  useEffect(() => {
    return () => {
      clearTimers();
      clearResultAnimation();
    };
  }, [clearResultAnimation, clearTimers]);

  useEffect(() => {
    console.log("[InhibitoryControl] Save effect check:", { isFinished, saveSentRef: saveSentRef.current });
    
    if (!isFinished || saveSentRef.current) {
      return;
    }

    const redIgnoreRate = redRoundCount > 0
      ? ((redRoundCount - mispressCount) / redRoundCount) * 100
      : 0;

    console.log("[InhibitoryControl] Triggering save...", { averageGreenReactionMs, redIgnoreRate });
    saveSentRef.current = true;

    void saveTaskResult("inhibitory_control", {
      averageReactionMs: averageGreenReactionMs,
      redIgnoreRate: Math.round(redIgnoreRate * 10) / 10,
      representativeValue: buildInhibitoryComposite(
        averageGreenReactionMs,
        Math.round(redIgnoreRate * 10) / 10
      )
    }).then((result) => {
      console.log("[InhibitoryControl] Save success:", result);
    }).catch((error) => {
      console.error("[InhibitoryControl] 保存失敗:", error);
      saveSentRef.current = false;
    });
  }, [averageGreenReactionMs, isFinished, mispressCount, redRoundCount]);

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
            <p className="reaction-rule reaction-rule-inline">
              <span className="inhibitory-word-green">緑色</span>の円が現れたらスペースキーを押し、<span className="inhibitory-word-red">赤色</span>の場合は無視してください
            </p>
          </div>
        </div>
      </div>

      <div className="task-frame inhibitory-frame" aria-label="抑制制御課題">
        <div className="inhibitory-content">
          {isFinished ? (
            <div className="inhibitory-result-block">
              <div className="inhibitory-result-section">
                <p className="reaction-average-label inhibitory-result-label"><span className="inhibitory-word-green">緑色</span>の平均反応時間</p>
                <p className="reaction-average-value inhibitory-result-value">{animatedAverageGreenReactionMs} ms</p>
              </div>
              <div className="inhibitory-result-spacer" aria-hidden="true" />
              <div className="inhibitory-result-section">
                <p className="reaction-average-label inhibitory-result-label"><span className="inhibitory-word-red">赤色</span>を無視できた割合</p>
                <p className="reaction-average-value inhibitory-result-value">{formatPercentage(animatedRedIgnoreRate)} %</p>
              </div>
            </div>
          ) : currentColor ? (
            <span
              className={`inhibitory-circle inhibitory-circle-${currentColor}`}
              aria-label={currentColor === "green" ? "緑色の円" : "赤色の円"}
            />
          ) : (
            displayText && <p className={`inhibitory-feedback ${!isStarted ? "task-start-prompt" : ""}`}>{displayText}</p>
          )}
          {isFinished && isResultAnimationDone && (
            <p className="reaction-rule task-start-prompt task-retry-prompt">スペースキーを押してリトライ</p>
          )}
          {countdown > 0 && <p className="reaction-countdown">{countdown}</p>}
        </div>
      </div>

      <div className="task-page-actions inhibitory-actions">
        {isPractice ? (
          <p className="practice-mode-banner reaction-rule">現在 練習モード</p>
        ) : (
          <div className="reaction-meter inhibitory-meter" aria-label="進捗メーター">
            {meterSlots.map((slot, index) => (
              <span key={index} className={`reaction-meter-cell reaction-meter-cell-${slot}`} aria-hidden="true" />
            ))}
          </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="dashboard-menu-button task-practice-button"
            type="button"
            disabled={!isPractice && (isStarted || isFinished || isResultAnimationDone)}
            onClick={() => { if (isPractice) { exitPractice(); } else { setIsPractice(true); } }}
          >
            <span className="menu-text">PRACTICE</span>
          </button>
          <button className="dashboard-menu-button task-back-button" type="button" onClick={() => { exitPractice(); onBack(); }}>
            <span className="menu-text">戻る</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default InhibitoryControl;