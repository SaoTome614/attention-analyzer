import { useEffect, useState, useMemo, useRef } from "react";
import "./App.css";
import { auth, db } from "./firebase";
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, reload, signOut } from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";

import ReactionSpeed from "./tasks/ReactionSpeed";
import InhibitoryControl from "./tasks/InhibitoryControl";
import SustainedAttention from "./tasks/SustainedAttention";
import MultiTask from "./tasks/MultiTask";
import RecentResults from "./components/RecentResults";

const REPORT_TASKS = [
  { key: "reaction_speed", label: "反応速度", emoji: "⚡" },
  { key: "inhibitory_control", label: "抑制制御", emoji: "🛑" },
  { key: "multi_task", label: "マルチタスク", emoji: "🔀" },
  { key: "sustained_attention", label: "持続性注意", emoji: "⏳" }
];

const REPORT_VIEW_MODES = {
  overall: "overall",
  fatigue: "fatigue"
};

const USERNAME_STORAGE_KEY = "attention-analyzer.username";
const FATIGUE_STORAGE_KEY = "attention-analyzer.fatigue";
const DASHBOARD_FATIGUE_STORAGE_KEY = "attention-analyzer.dashboard-fatigue";

function getStoredUsername() {
  if (typeof window === "undefined") {
    return "";
  }

  return window.localStorage.getItem(USERNAME_STORAGE_KEY)?.trim() || "";
}

function getStoredFatigueLevel(defaultValue) {
  if (typeof window === "undefined") {
    return defaultValue;
  }

  const value = Number(window.localStorage.getItem(FATIGUE_STORAGE_KEY));
  return Number.isInteger(value) && value >= 1 && value <= 5 ? value : defaultValue;
}

function getStoredDashboardFatigueLevel(defaultValue) {
  if (typeof window === "undefined") {
    return defaultValue;
  }

  const value = Number(window.sessionStorage.getItem(DASHBOARD_FATIGUE_STORAGE_KEY));
  return Number.isInteger(value) && value >= 1 && value <= 5 ? value : defaultValue;
}

function clampScore(value) {
  const n = Number(value) || 0;
  return Math.max(0, Math.min(100, Math.round(n * 10) / 10));
}
const RADAR_SIZE = 420;
const RADAR_CENTER = RADAR_SIZE / 2;
const RADAR_OUTER_RADIUS = 138;
const AXIS_CARD_WIDTH = 140;
const AXIS_CARD_HEIGHT = 74;
function ReportRadarChart({ reportByTask, reportData, reportLoading, reportError }) {
  const size = RADAR_SIZE;
  const center = RADAR_CENTER;
  const outerRadius = RADAR_OUTER_RADIUS;
  const ringSteps = [0.25, 0.5, 0.75, 1];
  const axisCardWidth = AXIS_CARD_WIDTH;
  const axisCardHeight = AXIS_CARD_HEIGHT;

  const axisConfig = useMemo(() => [
    { key: "reaction_speed", angle: -90 },
    { key: "inhibitory_control", angle: 0 },
    { key: "multi_task", angle: 90 },
    { key: "sustained_attention", angle: 180 }
  ].map((a) => {
    let cardX = RADAR_CENTER - (AXIS_CARD_WIDTH / 2);
    let cardY = RADAR_CENTER - (AXIS_CARD_HEIGHT / 2);

    if (a.key === "reaction_speed") {
      cardY = RADAR_CENTER - RADAR_OUTER_RADIUS - AXIS_CARD_HEIGHT;
    } else if (a.key === "inhibitory_control") {
      cardX = RADAR_CENTER + RADAR_OUTER_RADIUS;
    } else if (a.key === "multi_task") {
      cardY = RADAR_CENTER + RADAR_OUTER_RADIUS;
    } else if (a.key === "sustained_attention") {
      cardX = RADAR_CENTER - RADAR_OUTER_RADIUS - AXIS_CARD_WIDTH;
    }

    return { key: a.key, angle: a.angle, cardX, cardY };
  }), []);

  const points = axisConfig.map((axis) => {
    const rawValue = clampScore(reportByTask[axis.key]?.absoluteScore ?? 0);
    const score = rawValue / 100;
    const radians = (axis.angle * Math.PI) / 180;
    const radius = outerRadius * score;
    const axisLabel = REPORT_TASKS.find((task) => task.key === axis.key) || {};

    return {
      ...axis,
      label: axisLabel.label,
      emoji: axisLabel.emoji,
      subtitle: {
        reaction_speed: "Reaction Speed",
        inhibitory_control: "Inhibitory Control",
        multi_task: "Multi Task",
        sustained_attention: "Sustained Attention"
      }[axis.key],
      score,
      x: center + Math.cos(radians) * radius,
      y: center + Math.sin(radians) * radius,
      value: rawValue
    };
  });

  const targetScores = useMemo(() => axisConfig.map((axis) => clampScore(reportByTask[axis.key]?.absoluteScore ?? 0) / 100), [axisConfig, reportByTask]);
  const [animatedScores, setAnimatedScores] = useState(targetScores.map(() => 0));
  const [showValues, setShowValues] = useState(false);

  useEffect(() => {
    const hasValidData = REPORT_TASKS.every((t) => {
      const entry = reportByTask[t.key];
      return entry && typeof entry.absoluteScore === 'number' && typeof entry.sampleCount === 'number' && entry.sampleCount > 0;
    });

    if (!hasValidData) {
      setAnimatedScores(targetScores.map(() => 0));
      setShowValues(false);
      return undefined;
    }

    let rafId = null;
    const startTime = performance.now();
    const duration = 1000;

    const animate = (now) => {
      const t = Math.max(0, Math.min(1, (now - startTime) / duration));
      const eased = 1 - (1 - t) * (1 - t);
      const newScores = targetScores.map((target) => target * eased);
      setAnimatedScores(newScores);
      if (t < 1) {
        rafId = requestAnimationFrame(animate);
      } else {
        setShowValues(true);
      }
    };

    rafId = requestAnimationFrame(animate);
    return () => { if (rafId) cancelAnimationFrame(rafId); };
  }, [axisConfig, targetScores, reportByTask]);

  const polygonPoints = axisConfig.map((axis, i) => {
    const radians = (axis.angle * Math.PI) / 180;
    const radius = outerRadius * (animatedScores[i] ?? 0);
    const vx = center + Math.cos(radians) * radius;
    const vy = center + Math.sin(radians) * radius;
    return `${vx},${vy}`;
  }).join(" ");

  const getDiamondPoints = (radius) => [
    `${center},${center - radius}`,
    `${center + radius},${center}`,
    `${center},${center + radius}`,
    `${center - radius},${center}`
  ].join(" ");

  const valueBoxW = 36;
  const valueBoxH = 18;
  const hasDataNow = REPORT_TASKS.every((t) => {
    const entry = reportByTask[t.key];
    return entry && typeof entry.absoluteScore === 'number' && typeof entry.sampleCount === 'number' && entry.sampleCount > 0;
  });
  const hasFetchedReport = reportData !== null;

  return (
    <svg className="report-chart" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="4課題のスコアレーダーチャート">
      <g className="report-grid">
        {ringSteps.map((step) => (
          <polygon key={step} points={getDiamondPoints(outerRadius * step)} />
        ))}
        <line x1={center} y1={center - outerRadius} x2={center} y2={center + outerRadius} />
        <line x1={center - outerRadius} y1={center} x2={center + outerRadius} y2={center} />
      </g>

      <polygon className="report-data-fill" points={polygonPoints} />
      <polygon className="report-data-outline" points={polygonPoints} />

      {points.map((point) => (
        <foreignObject
          key={`${point.key}-label`}
          data-axis={point.key}
          x={point.cardX}
          y={point.cardY}
          width={axisCardWidth}
          height={axisCardHeight}
          overflow="visible"
        >
          <div xmlns="http://www.w3.org/1999/xhtml" className="report-axis-card">
            <div className="report-axis-emoji" aria-hidden="true">{point.emoji}</div>
            <div className="report-axis-name">{point.label}</div>
            <div className="report-axis-subtitle">{point.subtitle}</div>
          </div>
        </foreignObject>
      ))}

      {!hasDataNow && (
        (() => {
          const loadingText = (!reportLoading && (reportError || hasFetchedReport)) ? "読み込み失敗" : "レーダーチャートを読み込み中...";
          const approxCharWidth = 10;
          const padding = 40;
          const loadW = Math.max(valueBoxW + 48, loadingText.length * approxCharWidth + padding);
          const loadH = valueBoxH + 6;
          const rx = center - loadW / 2;
          const ry = center - loadH / 2;
          return (
            <g key="loading">
              <rect x={rx} y={ry} width={loadW} height={loadH} fill="#ffffff" stroke="#ffffff" strokeWidth="1.2" />
              <text x={center} y={center + 1.5} className="report-data-value" textAnchor="middle" dominantBaseline="middle">{loadingText}</text>
            </g>
          );
        })()
      )}

      {axisConfig.map((axis, i) => {
        const radians = (axis.angle * Math.PI) / 180;
        const radius = outerRadius * (animatedScores[i] ?? 0);
        const vx = center + Math.cos(radians) * radius;
        const vy = center + Math.sin(radians) * radius;

        const raw = clampScore(reportByTask[axis.key]?.absoluteScore ?? 0).toFixed(1);
        const boxW = 36;
        const boxH = 18;

        let rectX = vx - boxW / 2;
        let rectY = vy - boxH / 2;

        if (axis.angle === -90) {
          rectX = vx - boxW / 2; rectY = vy - boxH;
        } else if (axis.angle === 90) {
          rectX = vx - boxW / 2; rectY = vy;
        } else if (axis.angle === 0) {
          rectX = vx; rectY = vy - boxH / 2;
        } else if (axis.angle === 180 || axis.angle === -180) {
          rectX = vx - boxW; rectY = vy - boxH / 2;
        }
        const offsetDistance = 2;
        const dx = vx - center;
        const dy = vy - center;
        const dist = Math.hypot(dx, dy) || 1;
        const ox = (dx / dist) * offsetDistance;
        const oy = (dy / dist) * offsetDistance;
        rectX += ox;
        rectY += oy;

        const textX = rectX + boxW / 2;
        const textY = rectY + boxH / 2;

        return (
          <g key={`value-${axis.key}`}>
            {showValues && (
              <>
                <rect x={rectX} y={rectY} width={boxW} height={boxH} fill="#ffffff" fillOpacity="1" stroke="#ffffff" strokeOpacity="1" strokeWidth="1.2" />
                <text x={textX} y={textY + 1} className="report-data-value" textAnchor="middle" dominantBaseline="middle">{raw}</text>
              </>
            )}
          </g>
        );
      })}

    </svg>
  );
}

function ReportControls({ reportViewMode, setReportViewMode, reportFatigueLevel, setReportFatigueLevel }) {
  return (
    <div className="report-filter-panel" role="radiogroup" aria-label="レポート表示条件">
      <label className="report-filter-option">
        <input
          type="radio"
          name="report-view-mode"
          value={REPORT_VIEW_MODES.overall}
          checked={reportViewMode === REPORT_VIEW_MODES.overall}
          onChange={() => setReportViewMode(REPORT_VIEW_MODES.overall)}
        />
        <span>総合</span>
      </label>
      <label className="report-filter-option report-filter-option-fatigue">
        <input
          type="radio"
          name="report-view-mode"
          value={REPORT_VIEW_MODES.fatigue}
          checked={reportViewMode === REPORT_VIEW_MODES.fatigue}
          onChange={() => setReportViewMode(REPORT_VIEW_MODES.fatigue)}
        />
        <span>疲労度</span>
        <select
          className="report-fatigue-input"
          value={reportFatigueLevel}
          onChange={(event) => {
            const nextValue = Number(event.target.value);
            setReportFatigueLevel(Math.min(5, Math.max(1, nextValue)));
          }}
          aria-label="疲労度を1から5で選択"
        >
          <option value={1}>1</option>
          <option value={2}>2</option>
          <option value={3}>3</option>
          <option value={4}>4</option>
          <option value={5}>5</option>
        </select>
      </label>
    </div>
  );
}
 

function App() {
  const pathname = window.location.pathname;
  const isSignupPage = pathname === "/signup";
  const isDashboardPage = pathname === "/dashboard";
  const isReportPage = pathname === "/report";
  const taskPages = {
    "/tasks/reaction-speed": {
      title: "反応速度",
      subtitle: "Reaction Speed",
      emoji: "⚡"
    },
    "/tasks/inhibitory-control": {
      title: "抑制制御",
      subtitle: "Inhibitory Control",
      emoji: "🛑"
    },
    "/tasks/sustained-attention": {
      title: "持続性注意",
      subtitle: "Sustained Attention",
      emoji: "⏳"
    },
    "/tasks/multi-task": {
      title: "マルチタスク",
      subtitle: "Multi Task",
      emoji: "🔀"
    }
  };
  const isTaskPage = pathname.startsWith("/tasks");
  const currentTask = taskPages[pathname] || {};
  const isProtectedPage = isDashboardPage || isTaskPage || isReportPage;
  const currentYear = new Date().getFullYear();
  const minBirthYear = currentYear - 100;
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginMessage, setLoginMessage] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [birthMonth, setBirthMonth] = useState("");
  const [birthDay, setBirthDay] = useState("");
  const [gender, setGender] = useState("");
  const [handedness, setHandedness] = useState("");
  const [signupMessage, setSignupMessage] = useState("");
  const [signupLoading, setSignupLoading] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [authUser, setAuthUser] = useState(auth.currentUser);
  const [protectedPageReady, setProtectedPageReady] = useState(!isProtectedPage);
  const [dashboardUsername, setDashboardUsername] = useState("");
  const [reportRadarData, setReportRadarData] = useState(null);
  const [reportRadarLoading, setReportRadarLoading] = useState(false);
  const [reportRadarError, setReportRadarError] = useState("");
  const [reportRecentData, setReportRecentData] = useState(null);
  const [reportRecentLoading, setReportRecentLoading] = useState(false);
  const [reportRecentError, setReportRecentError] = useState("");
  const authUserUidRef = useRef(auth.currentUser?.uid || null);
  useEffect(() => {
    if (!isReportPage) return;

    const updateHeaderPosition = () => {
      const filter = document.querySelector('.report-filter-panel');
      const header = document.querySelector('.report-frame .report-recent-header-below');
      const frame = document.querySelector('.report-frame');
      const chart = document.querySelector('.report-chart');
      if (!filter || !header || !frame) return;

      const filterRect = filter.getBoundingClientRect();
      const frameRect = frame.getBoundingClientRect();
      const headerRect = header.getBoundingClientRect();
      // vertical: align with the filter panel (same band as 総合/疲労度)
      const top = filterRect.top - frameRect.top + (filterRect.height - headerRect.height) / 2;

      // horizontal: prefer centering over the right-side report chart if present,
      // otherwise fallback to previous 75% rule.
      let leftPx = null;
      if (chart) {
        const chartRect = chart.getBoundingClientRect();
        const centerX = chartRect.left - frameRect.left + chartRect.width / 2;
        leftPx = Math.round(centerX);
      }

      header.style.position = 'absolute';
      header.style.top = `${Math.round(top)}px`;
      if (leftPx !== null) {
        header.style.left = `${leftPx}px`;
        header.style.transform = 'translateX(-50%)';
      } else {
        header.style.left = '';
        header.style.transform = '';
      }
      header.style.visibility = 'visible';
    };

    updateHeaderPosition();
    window.addEventListener('resize', updateHeaderPosition);

    return () => window.removeEventListener('resize', updateHeaderPosition);
  }, [isReportPage, reportRadarLoading, reportRecentLoading]);
  const [reportViewMode, setReportViewMode] = useState(REPORT_VIEW_MODES.overall);
  const [reportFatigueLevel, setReportFatigueLevel] = useState(() => getStoredFatigueLevel(1));
  const activeReportFatigueLevel = reportViewMode === REPORT_VIEW_MODES.fatigue ? reportFatigueLevel : null;
  const [fatigueLevel, setFatigueLevelRaw] = useState(() => getStoredDashboardFatigueLevel(0));
  const setFatigueLevel = (n) => {
    setFatigueLevelRaw(n);

    try {
      if (typeof window === "undefined") return;
      if (n === 0) window.sessionStorage.removeItem(DASHBOARD_FATIGUE_STORAGE_KEY);
      else window.sessionStorage.setItem(DASHBOARD_FATIGUE_STORAGE_KEY, String(n));
    } catch (e) {}
  };
  const authFallbackUsername = authUser?.displayName?.trim() || authUser?.email?.split("@")[0]?.trim() || getStoredUsername() || "";
  const resolvedUsername = dashboardUsername || authFallbackUsername;
  const dashboardUserName = resolvedUsername || "ユーザー";

  const buildAuthEmailFromUsername = (value) => {
    const normalized = value.trim().toLowerCase();
    let hash = 0;

    for (let index = 0; index < normalized.length; index += 1) {
      hash = (hash * 31 + normalized.charCodeAt(index)) >>> 0;
    }

    return `user-${hash.toString(36)}@attention-analyzer.local`;
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      const nextUid = user?.uid || null;
      const previousUid = authUserUidRef.current;

      if (previousUid && previousUid !== nextUid) {
        setDashboardUsername("");
        window.sessionStorage.removeItem(DASHBOARD_FATIGUE_STORAGE_KEY);
        setFatigueLevelRaw(0);
      } else if (previousUid && nextUid === null) {
        setDashboardUsername("");
        window.sessionStorage.removeItem(DASHBOARD_FATIGUE_STORAGE_KEY);
        setFatigueLevelRaw(0);
      }

      authUserUidRef.current = nextUid;
      setAuthUser(user);

      if (user) {
        if ((isSignupPage || pathname === "/") && !signupLoading) {
          window.location.replace("/dashboard");
          return;
        }

        if (isProtectedPage) {
          setProtectedPageReady(true);
        }

        return;
      }

      if (isProtectedPage) {
        window.location.replace("/");
        return;
      }

      setProtectedPageReady(true);
    });

    return unsubscribe;
  }, [isProtectedPage, isSignupPage, pathname, signupLoading]);

  useEffect(() => {
    if ((isDashboardPage || isReportPage) && authUser?.uid) {
      const loadUsername = async () => {
        try {
          const userDoc = await getDoc(doc(db, "users", authUser.uid));
          if (userDoc.exists()) {
            const username = String(userDoc.data().username || "").trim();
            setDashboardUsername(username);
            if (username) {
              window.localStorage.setItem(USERNAME_STORAGE_KEY, username);
            }
          }
        } catch (error) {
          console.error("ユーザー名取得失敗:", error);
        }
      };
      loadUsername();
    }
  }, [authUser?.uid, isDashboardPage, isReportPage]);

  useEffect(() => {
    if (!isReportPage || !resolvedUsername) {
      return undefined;
    }

    let cancelled = false;

    const loadRadarData = async () => {
      try {
        setReportRadarLoading(true);
        setReportRadarError("");
        setReportRadarData(null);

        const backendUrl = process.env.REACT_APP_BACKEND_URL || "http://localhost:5000";
        const reportUrl = new URL(`${backendUrl}/api/report-data`);
        reportUrl.searchParams.set("username", resolvedUsername);

        if (activeReportFatigueLevel !== null) {
          reportUrl.searchParams.set("fatigueLevel", String(activeReportFatigueLevel));
        }

        const response = await fetch(reportUrl.toString());

        if (!response.ok) {
          throw new Error(await response.text());
        }

        const payload = await response.json();

        if (!cancelled) {
          try {
            console.debug("[REPORT_PAYLOAD]", payload.result);
          } catch (e) {}

          setReportRadarData(payload.result);
        }
      } catch (error) {
        if (!cancelled) {
          setReportRadarError("レーダーチャートの取得に失敗しました");
          setReportRadarData(null);
          console.error("レポート取得失敗(レーダー):", error);
        }
      } finally {
        if (!cancelled) {
          setReportRadarLoading(false);
        }
      }
    };

    loadRadarData();

    return () => {
      cancelled = true;
    };
  }, [isReportPage, activeReportFatigueLevel, resolvedUsername]);

  useEffect(() => {
    if (!isReportPage || !resolvedUsername) {
      return undefined;
    }

    let cancelled = false;

    const loadRecentData = async () => {
      try {
        setReportRecentLoading(true);
        setReportRecentError("");
        setReportRecentData(null);

        const backendUrl = process.env.REACT_APP_BACKEND_URL || "http://localhost:5000";
        const reportUrl = new URL(`${backendUrl}/api/report-data`);
        reportUrl.searchParams.set("username", resolvedUsername);

        const response = await fetch(reportUrl.toString());

        if (!response.ok) {
          throw new Error(await response.text());
        }

        const payload = await response.json();

        if (!cancelled) {
          setReportRecentData(payload.result);
        }
      } catch (error) {
        if (!cancelled) {
          setReportRecentError("直近10回の結果の取得に失敗しました");
          setReportRecentData(null);
          console.error("レポート取得失敗(直近10回):", error);
        }
      } finally {
        if (!cancelled) {
          setReportRecentLoading(false);
        }
      }
    };

    loadRecentData();

    return () => {
      cancelled = true;
    };
  }, [isReportPage, resolvedUsername]);

  const normalizeTwoDigitInput = (value) => {
    const digits = value.replace(/\D/g, "");

    if (!digits) {
      return "";
    }

    return digits.slice(-2);
  };

  const handleBirthYearChange = (e) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
    setBirthYear(digits);
  };

  const handleBirthMonthChange = (e) => {
    setBirthMonth(normalizeTwoDigitInput(e.target.value));
  };

  const handleBirthMonthBlur = () => {
    if (birthMonth.length === 1) {
      setBirthMonth(birthMonth.padStart(2, "0"));
    }
  };

  const handleBirthDayChange = (e) => {
    setBirthDay(normalizeTwoDigitInput(e.target.value));
  };

  const handleBirthDayBlur = () => {
    if (birthDay.length === 1) {
      setBirthDay(birthDay.padStart(2, "0"));
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginMessage("");

    if (!loginEmail.trim() || !loginPassword) {
      setLoginMessage("未入力の項目があります");
      return;
    }

    const authEmail = buildAuthEmailFromUsername(loginEmail);

    try {
      setLoginLoading(true);

      await signInWithEmailAndPassword(auth, authEmail, loginPassword);

      window.location.href = "/dashboard";

    } catch (error) {
      if (
        error.code === "auth/invalid-credential" ||
        error.code === "auth/user-not-found" ||
        error.code === "auth/wrong-password"
      ) {
        setLoginMessage("ユーザー名またはパスワードが間違っています");
      } else {
        setLoginMessage("ログインに失敗しました。時間を空けて再度お試しください。");
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setSignupMessage("");

    if (
      !username.trim() ||
      !password ||
      !confirmPassword ||
      !birthYear ||
      !birthMonth ||
      !birthDay ||
      !gender ||
      !handedness
    ) {
      setSignupMessage("未入力の項目があります");
      return;
    }

    if (birthYear.length !== 4) {
      setSignupMessage("生年月日の入力に誤りがあります");
      return;
    }

    const birthYearNumber = Number(birthYear);
    const birthMonthNumber = Number(birthMonth);
    const birthDayNumber = Number(birthDay);

    if (
      Number.isNaN(birthYearNumber) ||
      birthYearNumber < minBirthYear ||
      birthYearNumber > currentYear
    ) {
      setSignupMessage("生年月日の入力に誤りがあります");
      return;
    }

    if (Number.isNaN(birthMonthNumber) || birthMonthNumber < 1 || birthMonthNumber > 12) {
      setSignupMessage("生年月日の入力に誤りがあります");
      return;
    }

    if (Number.isNaN(birthDayNumber) || birthDayNumber < 1 || birthDayNumber > 31) {
      setSignupMessage("生年月日の入力に誤りがあります");
      return;
    }

    if (password !== confirmPassword) {
      setSignupMessage("パスワードが一致しません");
      return;
    }

    if (password.length < 6) {
      setSignupMessage("パスワードは6文字以上で入力してください");
      return;
    }

    try {
      setSignupLoading(true);
      setSignupMessage("アカウントを作成中...");

      const normalizedUsername = username.trim().toLowerCase();
      const authEmail = buildAuthEmailFromUsername(username);

      const credential = await createUserWithEmailAndPassword(auth, authEmail, password);
      const user = credential.user;

      await updateProfile(user, { displayName: username.trim() });
      await reload(user);
      window.localStorage.setItem(USERNAME_STORAGE_KEY, username.trim());

      setSignupMessage("アカウントを作成しました");
      await new Promise((resolve) => setTimeout(resolve, 800));

      const birthday = `${birthYear}/${birthMonth}/${birthDay}`;

      try {
        const backendUrl = process.env.REACT_APP_BACKEND_URL || 'http://localhost:5000';
        const response = await fetch(`${backendUrl}/api/register-user`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: username.trim(),
            birthday,
            gender,
            handedness,
            uid: user.uid
          })
        });

        if (!response.ok) {
          console.error('Failed to register user to sheets:', await response.text());
        }
      } catch (sheetsError) {
        console.error("スプレッドシート記録失敗:", sheetsError);
      }

      void setDoc(doc(db, "users", user.uid), {
        username: username.trim(),
        usernameLower: normalizedUsername,
        email: authEmail,
        birthday,
        gender,
        handedness,
        createdAt: serverTimestamp()
      }).catch((firestoreError) => {
        console.error("users保存失敗:", firestoreError);
      });

      setUsername("");
      setPassword("");
      setConfirmPassword("");
      setBirthYear("");
      setBirthMonth("");
      setBirthDay("");
      setGender("");
      setHandedness("");

      window.location.replace("/dashboard");
    } catch (error) {
      if (error.code === "auth/email-already-in-use") {
        setSignupMessage("このユーザー名は既に使われています");
      } else {
        setSignupMessage("登録に失敗しました。時間を空けて再度お試しください。");
      }
    } finally {
      setSignupLoading(false);
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);

    try {
      window.sessionStorage.removeItem(DASHBOARD_FATIGUE_STORAGE_KEY);
      void signOut(auth);
    } catch (error) {
      console.error("ログアウト失敗:", error);
    }

    window.location.replace("/");
  };

  const handleNavigate = (path) => {
    window.location.href = path;
  };

  if (isTaskPage) {
    if (isLoggingOut) {
      return null;
    }

    if (!protectedPageReady) {
      return null;
    }

    if (pathname === "/tasks/reaction-speed") {
      return (
        <ReactionSpeed
          currentTask={currentTask}
          onBack={() => handleNavigate("/dashboard")}
        />
      );
    }

    if (pathname === "/tasks/inhibitory-control") {
      return (
        <InhibitoryControl
          currentTask={currentTask}
          onBack={() => handleNavigate("/dashboard")}
        />
      );
    }

    if (pathname === "/tasks/sustained-attention") {
      return (
        <SustainedAttention
          currentTask={currentTask}
          onBack={() => handleNavigate("/dashboard")}
        />
      );
    }

    if (pathname === "/tasks/multi-task") {
      return (
        <MultiTask
          currentTask={currentTask}
          onBack={() => handleNavigate("/dashboard")}
        />
      );
    }

    return (
      <div className="app-container task-page-container">
        <div className="task-page-header">
          <span className="task-emoji task-page-emoji" aria-hidden="true">
            {currentTask.emoji}
          </span>
          <div>
            <h1 className="task-page-title">{currentTask.title}</h1>
            <p className="task-page-subtitle">{currentTask.subtitle}</p>
          </div>
        </div>

        <div className="task-frame" aria-label="認知課題表示エリア">
          <p className="task-frame-label">この枠内で認知課題を提示します</p>
        </div>

        <div className="task-page-actions">
          <button className="dashboard-menu-button task-back-button" type="button" onClick={() => handleNavigate("/dashboard")}>
            <span className="menu-text">戻る</span>
          </button>
        </div>
      </div>
    );
  }

  if (isDashboardPage) {
    if (isLoggingOut) {
      return null;
    }

    if (!protectedPageReady) {
      return null;
    }

    

    return (
      <div className="app-container">
        <img src="/banner.png" alt="Banner" className="banner" />

        <div className="task-grid">
          <button className="task-card" type="button" onClick={() => handleNavigate("/tasks/reaction-speed")} disabled={fatigueLevel === 0}> 
            <span className="task-emoji" aria-hidden="true">⚡</span>
            <span className="task-title">反応速度</span>
            <span className="task-subtitle">Reaction Speed</span>
          </button>
          <button className="task-card" type="button" onClick={() => handleNavigate("/tasks/inhibitory-control")} disabled={fatigueLevel === 0}>
            <span className="task-emoji" aria-hidden="true">🛑</span>
            <span className="task-title">抑制制御</span>
            <span className="task-subtitle">Inhibitory Control</span>
          </button>
          <button className="task-card" type="button" onClick={() => handleNavigate("/tasks/sustained-attention")} disabled={fatigueLevel === 0}>
            <span className="task-emoji" aria-hidden="true">⏳</span>
            <span className="task-title">持続性注意</span>
            <span className="task-subtitle">Sustained Attention</span>
          </button>
          <button className="task-card" type="button" onClick={() => handleNavigate("/tasks/multi-task")} disabled={fatigueLevel === 0}>
            <span className="task-emoji" aria-hidden="true">🔀</span>
            <span className="task-title">マルチタスク</span>
            <span className="task-subtitle">Multi Task</span>
          </button>
        </div>

        
        <div className="fatigue-meter" aria-label="疲労度">
          <div className="fatigue-scale">
            <span className="fatigue-end fatigue-low">
              <span className="fatigue-emoji" aria-hidden="true">😊</span>
              <span>低</span>
            </span>
            <div className="fatigue-boxes">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={"fatigue-box" + (fatigueLevel === n ? " selected" : "")}
                  onClick={() => setFatigueLevel(fatigueLevel === n ? 0 : n)}
                  aria-pressed={fatigueLevel === n}
                  aria-label={`疲労レベル ${n}`}
                />
              ))}
            </div>
            <span className="fatigue-end fatigue-high">
              <span>高</span>
              <span className="fatigue-emoji" aria-hidden="true">😵</span>
            </span>
          </div>
            <div className="fatigue-label">疲労度</div>
        </div>

        <div className="dashboard-controls">
          <p className="dashboard-welcome">ようこそ、{dashboardUserName}さん！</p>

          <div className="dashboard-actions">
            <a
              className="dashboard-logout"
              href="/report"
              title="レポートを確認する"
            >
              <span className="dashboard-logout-text">レポートを確認する</span>
            </a>

            <button className="dashboard-logout" type="button" onClick={handleLogout}>
              <span className="dashboard-logout-text">ログアウト</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isReportPage) {
    if (isLoggingOut) {
      return null;
    }

    if (!protectedPageReady) {
      return null;
    }

    const reportByTask = reportRadarData?.tasks || {};

    return (
      <div className="app-container task-page-container report-page-container">
        <div className="report-page-header" />

        <div className="task-frame report-frame" aria-label="レポート表示エリア">
          <div className="report-frame-body">
            <div className="report-chart-panel">
              <ReportRadarChart reportByTask={reportByTask} reportData={reportRadarData} reportLoading={reportRadarLoading} reportError={reportRadarError} />
              <ReportControls
                reportViewMode={reportViewMode}
                setReportViewMode={setReportViewMode}
                reportFatigueLevel={reportFatigueLevel}
                setReportFatigueLevel={setReportFatigueLevel}
              />
            </div>
            <div className="report-recent-panel">
              <RecentResults reportData={reportRecentData} reportLoading={reportRecentLoading} reportError={reportRecentError} reportUsername={resolvedUsername} />
            </div>
          </div>
        </div>

        <div className="report-actions">
          <button className="dashboard-menu-button task-back-button" type="button" onClick={() => handleNavigate("/dashboard")}>戻る</button>
        </div>
      </div>
    );
  }

  if (isSignupPage) {
    return (
      <div className="app-container">
        <img src="/banner.png" alt="Banner" className="banner" />

        <form className="auth-form" onSubmit={handleSignup}>
          <label>生年月日</label>
          <div className="birthday-inputs">
            <input
              className="birthday-year"
              type="text"
              value={birthYear}
              maxLength={4}
              inputMode="numeric"
              placeholder="yyyy"
              onChange={handleBirthYearChange}
            />
            <span className="birthday-separator">/</span>
            <input
              className="birthday-month"
              type="text"
              value={birthMonth}
              maxLength={2}
              inputMode="numeric"
              placeholder="mm"
              onChange={handleBirthMonthChange}
              onBlur={handleBirthMonthBlur}
            />
            <span className="birthday-separator">/</span>
            <input
              className="birthday-day"
              type="text"
              value={birthDay}
              maxLength={2}
              inputMode="numeric"
              placeholder="dd"
              onChange={handleBirthDayChange}
              onBlur={handleBirthDayBlur}
            />
          </div>

          <div className="single-select-row single-select-row-tight">
            <label className="single-select-row-label">性別</label>
            <div className="single-select-group" role="radiogroup" aria-label="性別">
            <label className="single-select-option">
              <input
                type="radio"
                name="gender"
                value="男"
                checked={gender === "男"}
                onChange={(e) => setGender(e.target.value)}
              />
              <span>男</span>
            </label>
            <label className="single-select-option">
              <input
                type="radio"
                name="gender"
                value="女"
                checked={gender === "女"}
                onChange={(e) => setGender(e.target.value)}
              />
              <span>女</span>
            </label>
            <label className="single-select-option">
              <input
                type="radio"
                name="gender"
                value="他"
                checked={gender === "他"}
                onChange={(e) => setGender(e.target.value)}
              />
              <span>他</span>
            </label>
            </div>
          </div>

          <div className="single-select-row">
            <label className="single-select-row-label">利手</label>
            <div className="single-select-group" role="radiogroup" aria-label="利き手">
            <label className="single-select-option">
              <input
                type="radio"
                name="handedness"
                value="左"
                checked={handedness === "左"}
                onChange={(e) => setHandedness(e.target.value)}
              />
              <span>左</span>
            </label>
            <label className="single-select-option">
              <input
                type="radio"
                name="handedness"
                value="右"
                checked={handedness === "右"}
                onChange={(e) => setHandedness(e.target.value)}
              />
              <span>右</span>
            </label>
            <label className="single-select-option">
              <input
                type="radio"
                name="handedness"
                value="両"
                checked={handedness === "両"}
                onChange={(e) => setHandedness(e.target.value)}
              />
              <span>両</span>
            </label>
            </div>
          </div>

          <label>ユーザー名</label>
          <input
            type="text"
            value={username}
            maxLength={20}
            onChange={(e) => setUsername(e.target.value)}
          />

          <label>パスワード</label>
          <input
            type="password"
            value={password}
            maxLength={18}
            onChange={(e) => setPassword(e.target.value)}
          />

          <label>パスワード（確認）</label>
          <input
            type="password"
            value={confirmPassword}
            maxLength={18}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          <button type="submit" disabled={signupLoading}>
            新規登録
          </button>

          <a className="auth-link" href="/">
            ログインへ戻る
          </a>
        </form>

        {signupMessage && <p className="message">{signupMessage}</p>}
      </div>
    );
  }

  return (
    <div className="app-container">
      <img src="/banner.png" alt="Banner" className="banner" />

      <form className="auth-form" onSubmit={handleLogin}>
        <label>ユーザー名</label>
        <input
          type="text"
          value={loginEmail}
          maxLength={40}
          onChange={(e) => setLoginEmail(e.target.value)}
        />

        <label>パスワード</label>
        <input
          className="login-password-input"
          type="password"
          value={loginPassword}
          maxLength={18}
          onChange={(e) => setLoginPassword(e.target.value)}
        />

        <button type="submit" disabled={loginLoading}>
          ログイン
        </button>

        <a className="auth-link" href="/signup">
          新規登録
        </a>
      </form>

      {loginMessage && <p className="message">{loginMessage}</p>}
    </div>
  );
}

export default App;