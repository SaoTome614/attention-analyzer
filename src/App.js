import { useEffect, useState } from "react";
import "./App.css";
import { auth, db } from "./firebase";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  reload
} from "firebase/auth";
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import ReactionSpeed from "./tasks/ReactionSpeed";
import InhibitoryControl from "./tasks/InhibitoryControl";
import SustainedAttention from "./tasks/SustainedAttention";
import MultiTask from "./tasks/MultiTask";

const REPORT_TASKS = [
  {
    key: "reaction_speed",
    emoji: "⚡",
    label: "反応速度"
  },
  {
    key: "inhibitory_control",
    emoji: "🛑",
    label: "抑制制御"
  },
  {
    key: "multi_task",
    emoji: "🔀",
    label: "マルチタスク"
  },
  {
    key: "sustained_attention",
    emoji: "⏳",
    label: "持続性注意"
  }
];

function clampScore(value) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.min(100, Math.max(0, value));
}

function ReportRadarChart({ reportByTask }) {
  const size = 420;
  const center = size / 2;
  const outerRadius = 138;
  const ringSteps = [0.25, 0.5, 0.75, 1];
  const labelDistance = outerRadius + 20; // さらに少し寄せる
  const axisCardWidth = 140;
  const axisCardHeight = 74;

  const baseAxes = [
    { key: "reaction_speed", angle: -90 },
    { key: "inhibitory_control", angle: 0 },
    { key: "multi_task", angle: 90 },
    { key: "sustained_attention", angle: 180 }
  ];

  const axisConfig = baseAxes.map((a) => {
    const radians = (a.angle * Math.PI) / 180;
    const cardCenterX = center + Math.cos(radians) * labelDistance;
    const cardCenterY = center + Math.sin(radians) * labelDistance;

    return {
      key: a.key,
      angle: a.angle,
      cardX: cardCenterX - (axisCardWidth / 2),
      cardY: cardCenterY - (axisCardHeight / 2)
    };
  });

  const points = axisConfig.map((axis) => {
    const score = clampScore(reportByTask[axis.key]?.deviationScore ?? 0) / 100;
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
      y: center + Math.sin(radians) * radius
    };
  });

  // animation: manage animated scores so grid/labels show always
  const targetScores = axisConfig.map((axis) => clampScore(reportByTask[axis.key]?.deviationScore ?? 0) / 100);
  const [animatedScores, setAnimatedScores] = useState(targetScores.map(() => 0));

  useEffect(() => {
    // detect if there's any real data (non-zero or defined)
    const hasData = axisConfig.some((axis) => typeof reportByTask[axis.key]?.deviationScore === 'number');

    if (!hasData) {
      // keep zeros
      setAnimatedScores(targetScores.map(() => 0));
      return undefined;
    }

    let rafId = null;
    const startTime = performance.now();
    const duration = 800;

    const animate = (now) => {
      const t = Math.max(0, Math.min(1, (now - startTime) / duration));
      const eased = 1 - (1 - t) * (1 - t);
      const newScores = targetScores.map((target) => target * eased);

      setAnimatedScores(newScores);

      if (t < 1) {
        rafId = requestAnimationFrame(animate);
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportByTask]);

  const polygonPoints = axisConfig.map((axis, i) => {
    const radians = (axis.angle * Math.PI) / 180;
    const radius = outerRadius * (animatedScores[i] ?? 0);
    const x = center + Math.cos(radians) * radius;
    const y = center + Math.sin(radians) * radius;
    return `${x},${y}`;
  }).join(" ");

  const getDiamondPoints = (radius) => [
    `${center},${center - radius}`,
    `${center + radius},${center}`,
    `${center},${center + radius}`,
    `${center - radius},${center}`
  ].join(" ");

  return (
    <svg className="report-chart" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="4課題の偏差値レーダーチャート">
      <g className="report-grid">
        {ringSteps.map((step) => (
          <polygon key={step} points={getDiamondPoints(outerRadius * step)} />
        ))}
        <line x1={center} y1={center - outerRadius} x2={center} y2={center + outerRadius} />
        <line x1={center - outerRadius} y1={center} x2={center + outerRadius} y2={center} />
      </g>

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
    </svg>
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
  const currentTask = taskPages[pathname];
  const isTaskPage = Boolean(currentTask);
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
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");
  const authFallbackUsername = authUser?.displayName?.trim() || authUser?.email?.split("@")[0]?.trim() || "";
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
            setDashboardUsername(userDoc.data().username);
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

    const loadReportData = async () => {
      try {
        setReportLoading(true);
        setReportError("");

        const backendUrl = process.env.REACT_APP_BACKEND_URL || "http://localhost:5000";
        const response = await fetch(`${backendUrl}/api/report-data?username=${encodeURIComponent(resolvedUsername)}`);

        if (!response.ok) {
          throw new Error(await response.text());
        }

        const payload = await response.json();

        if (!cancelled) {
          setReportData(payload.result);
        }
      } catch (error) {
        if (!cancelled) {
          setReportError("レポートデータの取得に失敗しました");
          setReportData(null);
          console.error("レポート取得失敗:", error);
        }
      } finally {
        if (!cancelled) {
          setReportLoading(false);
        }
      }
    };

    loadReportData();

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

      // show success message briefly so user sees it before redirect
      setSignupMessage("アカウントを作成しました");
      // wait a moment to ensure the message renders
      await new Promise((resolve) => setTimeout(resolve, 800));

      const birthday = `${birthYear}/${birthMonth}/${birthDay}`;

      // スプレッドシートへの記録を先に実行し、Firestore の遅延で止まらないようにする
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
          <button className="task-card" type="button" onClick={() => handleNavigate("/tasks/reaction-speed")}>
            <span className="task-emoji" aria-hidden="true">⚡</span>
            <span className="task-title">反応速度</span>
            <span className="task-subtitle">Reaction Speed</span>
          </button>
          <button className="task-card" type="button" onClick={() => handleNavigate("/tasks/inhibitory-control")}>
            <span className="task-emoji" aria-hidden="true">🛑</span>
            <span className="task-title">抑制制御</span>
            <span className="task-subtitle">Inhibitory Control</span>
          </button>
          <button className="task-card" type="button" onClick={() => handleNavigate("/tasks/sustained-attention")}>
            <span className="task-emoji" aria-hidden="true">⏳</span>
            <span className="task-title">持続性注意</span>
            <span className="task-subtitle">Sustained Attention</span>
          </button>
          <button className="task-card" type="button" onClick={() => handleNavigate("/tasks/multi-task")}>
            <span className="task-emoji" aria-hidden="true">🔀</span>
            <span className="task-title">マルチタスク</span>
            <span className="task-subtitle">Multi Task</span>
          </button>
        </div>

        <div className="dashboard-menu">
          <button className="dashboard-menu-button" type="button" onClick={() => handleNavigate("/report")}>
            <span className="menu-emoji" aria-hidden="true">📊</span>
            <span className="menu-text">レポート</span>
          </button>
          <button className="dashboard-menu-button" type="button">
            <span className="menu-emoji" aria-hidden="true">🏆</span>
            <span className="menu-text">ランキング</span>
          </button>
        </div>
        <p className="dashboard-welcome">ようこそ、{dashboardUserName}さん！</p>
        <button className="dashboard-logout" type="button" onClick={handleLogout}>
          <span className="dashboard-logout-text">ログアウト</span>
        </button>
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

    const reportByTask = reportData?.tasks || {};

    return (
      <div className="app-container task-page-container report-page-container">
        <div className="report-page-header" />

        <div className="task-frame report-frame" aria-label="レポート表示エリア">
          <div className="report-frame-body">
            <div className="report-chart-panel">
              <ReportRadarChart reportByTask={reportByTask} />
            </div>
          </div>

          {reportLoading && <div className="report-loading-overlay"><p className="task-frame-label task-start-prompt report-loading-text">レーダーチャートを読み込み中...</p></div>}

          {!reportLoading && reportError && <div className="report-loading-overlay"><p className="task-frame-label report-frame-error">レポートの読み込みに失敗しました</p></div>}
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