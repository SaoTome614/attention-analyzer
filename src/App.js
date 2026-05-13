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

function App() {
  const pathname = window.location.pathname;
  const isSignupPage = pathname === "/signup";
  const isDashboardPage = pathname === "/dashboard";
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
  const isProtectedPage = isDashboardPage || isTaskPage;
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
  const dashboardUserName = dashboardUsername || authUser?.displayName || authUser?.email?.split("@")[0] || "ユーザー";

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
    if (isDashboardPage && authUser?.uid) {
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
  }, [isDashboardPage, authUser?.uid]);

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
          <button className="dashboard-menu-button" type="button">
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