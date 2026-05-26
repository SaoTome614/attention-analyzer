import { useCallback, useEffect, useRef, useState } from "react";
import { saveTaskResult } from "../utils/taskResultApi";
import { buildSustainedComposite } from "../utils/scoring";

const TOTAL_ROUNDS = 50;
const COUNTDOWN_SECONDS = 3;
const STIMULUS_DURATION_MS = 800;
const INTER_ROUND_DELAY_MS = 350;
const RESULT_COUNTUP_DURATION_MS = 1200;
const TARGET_LETTERS = ["X", "Y", "Z"];
const NON_TARGET_LETTERS = [
  "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L",
  "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W"
];

function formatPercentage(value) {
  return value.toFixed(1);
}

function createRounds() {
  const rounds = [];
  let previousLetter = null;
  let previousWasTarget = false;

  for (let i = 0; i < TOTAL_ROUNDS; i++) {
    const isTarget = previousWasTarget ? false : (Math.random() < 0.35);
    let letter;

    if (isTarget) {
      letter = TARGET_LETTERS[Math.floor(Math.random() * TARGET_LETTERS.length)];
      
      while (letter === previousLetter && TARGET_LETTERS.length > 1) {
        letter = TARGET_LETTERS[Math.floor(Math.random() * TARGET_LETTERS.length)];
      }
    } else {
      letter = NON_TARGET_LETTERS[Math.floor(Math.random() * NON_TARGET_LETTERS.length)];
      
      while (letter === previousLetter && NON_TARGET_LETTERS.length > 1) {
        letter = NON_TARGET_LETTERS[Math.floor(Math.random() * NON_TARGET_LETTERS.length)];
      }
    }

    previousLetter = letter;
    previousWasTarget = isTarget;
    rounds.push({ letter, isTarget });
  }

  return rounds;
}

function SustainedAttention({ currentTask, onBack }) {
  const [isStarted, setIsStarted] = useState(false);
  const [isPractice, setIsPractice] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [isResultAnimationDone, setIsResultAnimationDone] = useState(false);
  const [displayText, setDisplayText] = useState("スペースキーを押して開始");
  const [countdown, setCountdown] = useState(0);
  const [currentLetter, setCurrentLetter] = useState(null);
  const [meterSlots, setMeterSlots] = useState(() => Array(TOTAL_ROUNDS).fill("empty"));
  const [correctCount, setCorrectCount] = useState(0);
  const [animatedAccuracy, setAnimatedAccuracy] = useState(0);
  const [animatedAverageReactionMs, setAnimatedAverageReactionMs] = useState(0);

  const roundsRef = useRef([]);
  const roundIndexRef = useRef(-1);
  const awaitingResponseRef = useRef(false);
  const respondedRef = useRef(false);
  const targetStartTimeRef = useRef(null);
  const reactionTimesRef = useRef([]);
  const correctCountRef = useRef(0);
  const countdownTimerRef = useRef(null);
  const roundTimerRef = useRef(null);
  const nextRoundTimerRef = useRef(null);
  const resultAnimationFrameRef = useRef(null);
  const saveSentRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }

    if (roundTimerRef.current) {
      clearTimeout(roundTimerRef.current);
      roundTimerRef.current = null;
    }

    if (nextRoundTimerRef.current) {
      clearTimeout(nextRoundTimerRef.current);
      nextRoundTimerRef.current = null;
    }
  }, []);

  const clearResultAnimation = useCallback(() => {
    if (resultAnimationFrameRef.current) {
      cancelAnimationFrame(resultAnimationFrameRef.current);
      resultAnimationFrameRef.current = null;
    }
  }, []);

  const exitPractice = useCallback(() => {
    setIsPractice(false);
    setIsStarted(false);
    setIsFinished(false);
    setDisplayText("スペースキーを押して開始");
    setCountdown(0);
    setCurrentLetter(null);
    clearTimers();
    clearResultAnimation();
    setMeterSlots(Array(TOTAL_ROUNDS).fill("empty"));
  }, [clearResultAnimation, clearTimers]);

  const updateMeterSlot = useCallback((index, status) => {
    setMeterSlots((prev) => {
      const next = [...prev];
      next[index] = status;
      return next;
    });
  }, []);

  const finalizeRound = useCallback((pressed) => {
    if (!awaitingResponseRef.current) {
      return;
    }

    const activeIndex = roundIndexRef.current;

    if (activeIndex < 0 || activeIndex >= TOTAL_ROUNDS) {
      return;
    }

    const activeRound = roundsRef.current[activeIndex];
    const isSuccess = activeRound.isTarget ? pressed : !pressed;

    respondedRef.current = true;
    awaitingResponseRef.current = false;

    if (activeRound.isTarget && pressed && targetStartTimeRef.current !== null) {
      const reactionMs = Math.max(0, Math.round(performance.now() - targetStartTimeRef.current));
      reactionTimesRef.current = [...reactionTimesRef.current, reactionMs];
    }

    if (isSuccess) {
      correctCountRef.current += 1;
      setCorrectCount(correctCountRef.current);
    }

    if (!isPractice) {
      updateMeterSlot(activeIndex, isSuccess ? "success" : "fail");
    }
    setCurrentLetter(null);
    targetStartTimeRef.current = null;

    nextRoundTimerRef.current = setTimeout(() => {
      const nextIndex = activeIndex + 1;

      if (nextIndex >= TOTAL_ROUNDS) {
        if (isPractice) {
              roundIndexRef.current = 0;

              const nextRoundLoop = roundsRef.current[0];
          respondedRef.current = false;
          awaitingResponseRef.current = true;
          setCurrentLetter(nextRoundLoop.letter);
          setDisplayText("");

          if (nextRoundLoop.isTarget) {
            targetStartTimeRef.current = performance.now();
          } else {
            targetStartTimeRef.current = null;
          }

          roundTimerRef.current = setTimeout(() => {
            if (!respondedRef.current) {
              finalizeRound(false);
            }
          }, STIMULUS_DURATION_MS);

          return;
        }

        clearTimers();
        setIsStarted(false);
        setIsFinished(true);
        setIsResultAnimationDone(false);
        setDisplayText("");
        setCountdown(0);
        return;
      }

      roundIndexRef.current = nextIndex;
      const nextRound = roundsRef.current[nextIndex];
      respondedRef.current = false;
      awaitingResponseRef.current = true;
      setCurrentLetter(nextRound.letter);
      setDisplayText("");

      if (nextRound.isTarget) {
        targetStartTimeRef.current = performance.now();
      } else {
        targetStartTimeRef.current = null;
      }

      roundTimerRef.current = setTimeout(() => {
        if (!respondedRef.current) {
          finalizeRound(false);
        }
      }, STIMULUS_DURATION_MS);
    }, INTER_ROUND_DELAY_MS);
  }, [clearTimers, updateMeterSlot, isPractice]);

  const showRound = useCallback((roundIndex) => {
    roundIndexRef.current = roundIndex;
    const round = roundsRef.current[roundIndex];

    respondedRef.current = false;
    awaitingResponseRef.current = true;
    setCurrentLetter(round.letter);
    setDisplayText("");
    setCountdown(0);

    if (round.isTarget) {
      targetStartTimeRef.current = performance.now();
    } else {
      targetStartTimeRef.current = null;
    }

    roundTimerRef.current = setTimeout(() => {
      if (!respondedRef.current) {
        finalizeRound(false);
      }
    }, STIMULUS_DURATION_MS);
  }, [finalizeRound]);

  const beginInitialCountdown = useCallback(() => {
    clearTimers();
    setCountdown(COUNTDOWN_SECONDS);
    setDisplayText("");

    let remaining = COUNTDOWN_SECONDS;

    countdownTimerRef.current = setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);

      if (remaining <= 0) {
        if (countdownTimerRef.current) {
          clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }

        showRound(0);
      }
    }, 1000);
  }, [clearTimers, showRound]);

  const startTask = useCallback(() => {
    if (isStarted) {
      return;
    }

    const rounds = createRounds();

    roundsRef.current = rounds;
    roundIndexRef.current = -1;
    awaitingResponseRef.current = false;
    respondedRef.current = false;
    correctCountRef.current = 0;
    targetStartTimeRef.current = null;
    reactionTimesRef.current = [];

    setIsStarted(true);
    setIsFinished(false);
    setIsResultAnimationDone(false);
    setDisplayText("");
    setCountdown(0);
    setCurrentLetter(null);
    setMeterSlots(Array(TOTAL_ROUNDS).fill("empty"));
    setCorrectCount(0);
    setAnimatedAccuracy(0);
    setAnimatedAverageReactionMs(0);
    saveSentRef.current = false;

    beginInitialCountdown();
  }, [beginInitialCountdown, isStarted]);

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

      if (!awaitingResponseRef.current || respondedRef.current) {
        return;
      }

      if (roundTimerRef.current) {
        clearTimeout(roundTimerRef.current);
        roundTimerRef.current = null;
      }

      finalizeRound(true);
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [finalizeRound, isFinished, isResultAnimationDone, isStarted, startTask]);

  useEffect(() => {
    if (!isFinished) {
      clearResultAnimation();
      setIsResultAnimationDone(false);
      setAnimatedAccuracy(0);
      setAnimatedAverageReactionMs(0);
      return;
    }

    clearResultAnimation();
    setIsResultAnimationDone(false);

    const accuracy = (correctCount / TOTAL_ROUNDS) * 100;
    const averageReaction = reactionTimesRef.current.length > 0
      ? Math.round(reactionTimesRef.current.reduce((sum, value) => sum + value, 0) / reactionTimesRef.current.length)
      : 0;

    if (accuracy <= 0 && averageReaction <= 0) {
      setAnimatedAccuracy(0);
      setAnimatedAverageReactionMs(0);
      setIsResultAnimationDone(true);
      return;
    }

    const startedAt = performance.now();

    const animate = (now) => {
      const elapsed = now - startedAt;
      const progress = Math.min(1, elapsed / RESULT_COUNTUP_DURATION_MS);
      const eased = 1 - Math.pow(1 - progress, 3);

      setAnimatedAccuracy(Math.round((accuracy * eased) * 10) / 10);
      setAnimatedAverageReactionMs(Math.round(averageReaction * eased));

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
  }, [clearResultAnimation, correctCount, isFinished]);

  useEffect(() => {
    return () => {
      clearTimers();
      clearResultAnimation();
    };
  }, [clearResultAnimation, clearTimers]);

  useEffect(() => {
    console.log("[SustainedAttention] Save effect check:", { isFinished, saveSentRef: saveSentRef.current });
    
    if (!isFinished || saveSentRef.current) {
      return;
    }

    const accuracyRate = (correctCount / TOTAL_ROUNDS) * 100;
    const averageReactionMs = reactionTimesRef.current.length > 0
      ? Math.round(reactionTimesRef.current.reduce((sum, value) => sum + value, 0) / reactionTimesRef.current.length)
      : 0;

    console.log("[SustainedAttention] Triggering save...", { averageReactionMs, accuracyRate });
    saveSentRef.current = true;

    void saveTaskResult("sustained_attention", {
      averageReactionMs,
      accuracyRate: Math.round(accuracyRate * 10) / 10,
      representativeValue: buildSustainedComposite(
        averageReactionMs,
        Math.round(accuracyRate * 10) / 10
      )
    }).then((result) => {
      console.log("[SustainedAttention] Save success:", result);
    }).catch((error) => {
      console.error("[SustainedAttention] 保存失敗:", error);
      saveSentRef.current = false;
    });
  }, [correctCount, isFinished]);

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
              X, Y, Zの文字が現れた場合のみ、スペースキーを押してください
            </p>
          </div>
        </div>
      </div>

      <div className={`task-frame inhibitory-frame`} aria-label="持続性注意課題">
        <div className="inhibitory-content">
          {isFinished ? (
            <div className="inhibitory-result-block">
              <div className="inhibitory-result-section">
                <p className="reaction-average-label inhibitory-result-label">平均反応時間</p>
                <p className="reaction-average-value inhibitory-result-value">{animatedAverageReactionMs} ms</p>
              </div>
              <div className="inhibitory-result-spacer" aria-hidden="true" />
              <div className="inhibitory-result-section">
                <p className="reaction-average-label inhibitory-result-label">正答率</p>
                <p className="reaction-average-value inhibitory-result-value">{formatPercentage(animatedAccuracy)} %</p>
              </div>
            </div>
          ) : currentLetter ? (
            <p className="sustained-letter" aria-label={`刺激文字 ${currentLetter}`}>{currentLetter}</p>
          ) : (
            displayText && <p className={`inhibitory-feedback ${!isStarted ? "task-start-prompt" : ""}`}>{displayText}</p>
          )}

          {isFinished && isResultAnimationDone && (
            <p className="reaction-rule task-start-prompt task-retry-prompt">スペースキーを押してリトライ</p>
          )}

          {countdown > 0 && <p className="reaction-countdown">{countdown}</p>}
        </div>
      </div>

      <div className="task-page-actions sustained-actions">
        {isPractice ? (
          <p className="practice-mode-banner reaction-rule">現在 練習モード</p>
        ) : (
          <div className="sustained-meter" aria-label="進捗メーター">
            <div className="sustained-meter-row sustained-meter-row-20">
              {meterSlots.slice(0, 20).map((slot, index) => (
                <span key={index} className={`reaction-meter-cell reaction-meter-cell-${slot}`} aria-hidden="true" />
              ))}
            </div>
            <div className="sustained-meter-row sustained-meter-row-20">
              {meterSlots.slice(20, 40).map((slot, index) => (
                <span key={index + 20} className={`reaction-meter-cell reaction-meter-cell-${slot}`} aria-hidden="true" />
              ))}
            </div>
            <div className="sustained-meter-row sustained-meter-row-10">
              {meterSlots.slice(40, 50).map((slot, index) => (
                <span key={index + 40} className={`reaction-meter-cell reaction-meter-cell-${slot}`} aria-hidden="true" />
              ))}
            </div>
          </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          <button className="dashboard-menu-button task-practice-button" type="button" disabled={!isPractice && (isStarted || isFinished || isResultAnimationDone)} onClick={() => { if (isPractice) { exitPractice(); } else { setIsPractice(true); } }}>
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

export default SustainedAttention;