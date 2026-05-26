import { useEffect, useMemo, useRef, useState } from "react";
import { saveTaskResult } from "../utils/taskResultApi";
import { reactionTimeToScore } from "../utils/scoring";

const TARGET_SUCCESS_COUNT = 5;
const MIN_GREEN_DELAY_MS = 3000;
const MAX_GREEN_DELAY_MS = 5000;
const REACTION_WINDOW_MS = 1000;
const COUNTDOWN_SECONDS = 3;
const FINAL_RESULT_DISPLAY_MS = 3000;
const AVERAGE_COUNTUP_DURATION_MS = 1200;

function ReactionSpeed({ currentTask, onBack }) {
  const [isStarted, setIsStarted] = useState(false);
  const [isPractice, setIsPractice] = useState(false);
  const [phase, setPhase] = useState("idle");
  const [isResultAnimationDone, setIsResultAnimationDone] = useState(false);
  const [displayText, setDisplayText] = useState("スペースキーを押して開始");
  const [countdown, setCountdown] = useState(0);
  const [averageMs, setAverageMs] = useState(null);
  const [animatedAverageMs, setAnimatedAverageMs] = useState(0);
  const [successTimes, setSuccessTimes] = useState([]);
  const [roundsCompleted, setRoundsCompleted] = useState(0);
  const [meterSlots, setMeterSlots] = useState(() => Array(TARGET_SUCCESS_COUNT).fill("empty"));

  const greenStartRef = useRef(null);
  const greenTimerRef = useRef(null);
  const timeoutTimerRef = useRef(null);
  const countdownIntervalRef = useRef(null);
  const finalResultTimerRef = useRef(null);
  const averageAnimationFrameRef = useRef(null);
  const finishedRef = useRef(false);
  const successTimesRef = useRef([]);
  const roundsCompletedRef = useRef(0);
  const handleRoundResultRef = useRef(null);
  const startTaskRef = useRef(null);
  const saveSentRef = useRef(false);

  const clearRoundTimers = () => {
    if (greenTimerRef.current) {
      clearTimeout(greenTimerRef.current);
      greenTimerRef.current = null;
    }

    if (timeoutTimerRef.current) {
      clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }
  };

  const clearCountdownTimer = () => {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  };

  const clearFinalResultTimer = () => {
    if (finalResultTimerRef.current) {
      clearTimeout(finalResultTimerRef.current);
      finalResultTimerRef.current = null;
    }
  };

  const clearAverageAnimationFrame = () => {
    if (averageAnimationFrameRef.current) {
      cancelAnimationFrame(averageAnimationFrameRef.current);
      averageAnimationFrameRef.current = null;
    }
  };

  const fillNextMeterSlot = (status) => {
    setMeterSlots((prev) => {
      const next = [...prev];
      const nextEmptyIndex = next.indexOf("empty");

      if (nextEmptyIndex === -1) {
        return prev;
      }

      next[nextEmptyIndex] = status;
      return next;
    });
  };

  const endTask = (times) => {
    finishedRef.current = true;
    setPhase("finished");
    setIsStarted(false);
    setIsResultAnimationDone(false);

    const average = times.length > 0
      ? Math.round(times.reduce((total, value) => total + value, 0) / times.length)
      : 0;
    setAverageMs(average);
    setDisplayText("");
    setCountdown(0);
    clearRoundTimers();
    clearCountdownTimer();
    clearFinalResultTimer();
  };

  const scheduleTaskFinish = (times) => {
    clearCountdownTimer();
    clearFinalResultTimer();

    finalResultTimerRef.current = setTimeout(() => {
      endTask(times);
    }, FINAL_RESULT_DISPLAY_MS);
  };

  const startRound = () => {
    clearRoundTimers();
    clearCountdownTimer();

    greenStartRef.current = null;
    setCountdown(0);
    setPhase("red");
    setDisplayText("待機中...");

    const greenDelay =
      MIN_GREEN_DELAY_MS + Math.floor(Math.random() * (MAX_GREEN_DELAY_MS - MIN_GREEN_DELAY_MS + 1));

    greenTimerRef.current = setTimeout(() => {
      greenStartRef.current = performance.now();
      setPhase("green");
      setDisplayText("今！");

      timeoutTimerRef.current = setTimeout(() => {
        if (handleRoundResultRef.current) {
          handleRoundResultRef.current("miss");
        }
      }, REACTION_WINDOW_MS);
    }, greenDelay);
  };

  const beginCountdownToNext = () => {
    clearCountdownTimer();
    setCountdown(COUNTDOWN_SECONDS);

    let remaining = COUNTDOWN_SECONDS;

    countdownIntervalRef.current = setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);

      if (remaining <= 0) {
        clearCountdownTimer();

        if (!finishedRef.current) {
          startRound();
        }
      }
    }, 1000);
  };

  const handleRoundResult = (resultType, reactionMs) => {
    if (finishedRef.current) {
      return;
    }

    clearRoundTimers();
    setPhase("result");

    if (isPractice) {
      if (resultType === "success") {
        setDisplayText(`${reactionMs} ms`);
      } else if (resultType === "tooEarly") {
        setDisplayText("早すぎます");
      } else if (resultType === "miss") {
        setDisplayText("失敗");
      }

      beginCountdownToNext();
      return;
    }

    if (resultType === "success") {
      const nextSuccessTimes = [...successTimesRef.current, reactionMs];
      const nextRoundsCompleted = roundsCompletedRef.current + 1;

      setDisplayText(`${reactionMs} ms`);
      fillNextMeterSlot("success");
      setSuccessTimes(nextSuccessTimes);
      setRoundsCompleted(nextRoundsCompleted);
      successTimesRef.current = nextSuccessTimes;
      roundsCompletedRef.current = nextRoundsCompleted;

      if (nextRoundsCompleted >= TARGET_SUCCESS_COUNT) {
        scheduleTaskFinish(nextSuccessTimes);
      } else {
        beginCountdownToNext();
      }

      return;
    }

    if (resultType === "tooEarly") {
      setDisplayText("早すぎます");
    }

    if (resultType === "miss") {
      const nextRoundsCompleted = roundsCompletedRef.current + 1;

      setDisplayText("失敗");
      fillNextMeterSlot("fail");
      setRoundsCompleted(nextRoundsCompleted);
      roundsCompletedRef.current = nextRoundsCompleted;

      if (nextRoundsCompleted >= TARGET_SUCCESS_COUNT) {
        scheduleTaskFinish(successTimesRef.current);
      } else {
        beginCountdownToNext();
      }

      return;
    }

    beginCountdownToNext();
  };

  const startTask = () => {
    if (isStarted) {
      return;
    }

    setIsStarted(true);
    setIsResultAnimationDone(false);
    finishedRef.current = false;
    setAverageMs(null);
    setAnimatedAverageMs(0);
    setSuccessTimes([]);
    setRoundsCompleted(0);
    successTimesRef.current = [];
    roundsCompletedRef.current = 0;
    saveSentRef.current = false;
    setMeterSlots(Array(TARGET_SUCCESS_COUNT).fill("empty"));
    clearFinalResultTimer();
    clearAverageAnimationFrame();
    startRound();
  };

  const exitPractice = () => {
    setIsPractice(false);
    setIsStarted(false);
    setPhase("idle");
    setDisplayText("スペースキーを押して開始");
    setCountdown(0);
    clearRoundTimers();
    clearCountdownTimer();
    clearFinalResultTimer();
    clearAverageAnimationFrame();
    setMeterSlots(Array(TARGET_SUCCESS_COUNT).fill("empty"));
  };

  successTimesRef.current = successTimes;
  roundsCompletedRef.current = roundsCompleted;

  handleRoundResultRef.current = handleRoundResult;
  startTaskRef.current = startTask;

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.code !== "Space") {
        return;
      }

      event.preventDefault();

      if (!isStarted) {
        if (phase === "finished" && !isResultAnimationDone) {
          return;
        }

        if (startTaskRef.current) {
          startTaskRef.current();
        }
        return;
      }

      if (phase === "red") {
        if (handleRoundResultRef.current) {
          handleRoundResultRef.current("tooEarly");
        }
        return;
      }

      if (phase === "green" && greenStartRef.current) {
        const reactionMs = Math.max(0, Math.round(performance.now() - greenStartRef.current));
        if (handleRoundResultRef.current) {
          handleRoundResultRef.current("success", reactionMs);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isResultAnimationDone, isStarted, phase]);

  useEffect(() => {
    if (phase !== "finished" || averageMs === null) {
      setIsResultAnimationDone(false);
      return;
    }

    clearAverageAnimationFrame();
    setAnimatedAverageMs(0);
    setIsResultAnimationDone(false);

    if (averageMs <= 0) {
      setAnimatedAverageMs(0);
      setIsResultAnimationDone(true);
      return;
    }

    const startAt = performance.now();

    const animate = (now) => {
      const elapsed = now - startAt;
      const progress = Math.min(1, elapsed / AVERAGE_COUNTUP_DURATION_MS);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      const nextValue = Math.round(averageMs * easedProgress);

      setAnimatedAverageMs(nextValue);

      if (progress < 1) {
        averageAnimationFrameRef.current = requestAnimationFrame(animate);
      } else {
        averageAnimationFrameRef.current = null;
        setIsResultAnimationDone(true);
      }
    };

    averageAnimationFrameRef.current = requestAnimationFrame(animate);

    return () => {
      clearAverageAnimationFrame();
    };
  }, [averageMs, phase]);

  useEffect(() => {
    return () => {
      clearRoundTimers();
      clearCountdownTimer();
      clearFinalResultTimer();
      clearAverageAnimationFrame();
    };
  }, []);

  useEffect(() => {
    console.log("[ReactionSpeed] Save effect check:", { phase, averageMs, saveSentRef: saveSentRef.current });
    
    if (phase !== "finished" || averageMs === null || saveSentRef.current) {
      return;
    }

    console.log("[ReactionSpeed] Triggering save...");
    saveSentRef.current = true;

    void saveTaskResult("reaction_speed", {
      averageReactionMs: averageMs,
      representativeValue: reactionTimeToScore(averageMs)
    }).then((result) => {
      console.log("[ReactionSpeed] Save success:", result);
    }).catch((error) => {
      console.error("[ReactionSpeed] 保存失敗:", error);
      saveSentRef.current = false; // Allow retry if failed
    });
  }, [averageMs, phase]);

  const frameClassName = useMemo(() => {
    if (phase === "finished") {
      return "task-frame reaction-frame reaction-frame-finished";
    }

    if (phase === "red") {
      return "task-frame reaction-frame reaction-frame-red";
    }

    if (phase === "green") {
      return "task-frame reaction-frame reaction-frame-green";
    }

    return "task-frame reaction-frame";
  }, [phase]);

  const isReactionMsResult = phase === "result" && /^\d+\sms$/.test(displayText);
  const showAverageResult = phase === "finished" && averageMs !== null;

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
              画面が<span className="reaction-word-red">赤色</span>から<span className="reaction-word-green">緑色</span>に変わる時にスペースキーを押してください
            </p>
          </div>
        </div>
      </div>

      <div className={frameClassName} aria-label="反応速度課題">
        <div className="reaction-content">
          {showAverageResult ? (
            <div className="reaction-average-block">
              <p className="reaction-average-label">平均</p>
              <p className="reaction-average-value">{animatedAverageMs} ms</p>
            </div>
          ) : (
            <p className={`reaction-main-text ${isReactionMsResult ? "reaction-main-text-large" : ""} ${!isStarted && phase === "idle" ? "task-start-prompt" : ""}`}>{displayText}</p>
          )}
          {phase === "finished" && isResultAnimationDone && (
            <p className="reaction-rule task-start-prompt task-retry-prompt">スペースキーを押してリトライ</p>
          )}
          {countdown > 0 && <p className="reaction-countdown">{countdown}</p>}
        </div>
      </div>

      <div className="task-page-actions">
        {isPractice ? (
          <p className="practice-mode-banner reaction-rule">現在 練習モード</p>
        ) : (
          <div className="reaction-meter" aria-label="進捗メーター">
            {meterSlots.map((slot, index) => (
              <span key={index} className={`reaction-meter-cell reaction-meter-cell-${slot}`} aria-hidden="true" />
            ))}
          </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="dashboard-menu-button task-practice-button"
            type="button"
            disabled={!isPractice && (isStarted || isResultAnimationDone || phase === "finished")}
            onClick={() => { if (isPractice) { exitPractice(); } else { setIsPractice(true); } }}
          >
            <span className="menu-text">PRACTICE</span>
          </button>
          <button
            className="dashboard-menu-button task-back-button"
            type="button"
            onClick={() => { exitPractice(); onBack(); }}
          >
            <span className="menu-text">戻る</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default ReactionSpeed;