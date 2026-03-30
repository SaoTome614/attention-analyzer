import { useState } from "react";
import "./App.css";
import { auth, db } from "./firebase";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  updateProfile
} from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where
} from "firebase/firestore";

function App() {
  const isSignupPage = window.location.pathname === "/signup";
  const isDashboardPage = window.location.pathname === "/dashboard";

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginMessage, setLoginMessage] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [signupMessage, setSignupMessage] = useState("");
  const [signupLoading, setSignupLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginMessage("");

    if (!loginEmail.trim() || !loginPassword) {
      setLoginMessage("未入力の項目があります");
      return;
    }

    try {
      setLoginLoading(true);

      await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPassword);

      window.location.href = "/dashboard";

    } catch (error) {
      if (
        error.code === "auth/invalid-credential" ||
        error.code === "auth/user-not-found" ||
        error.code === "auth/wrong-password"
      ) {
        setLoginMessage("メールアドレスまたはパスワードが間違っています");
      } else if (error.code === "auth/invalid-email") {
        setLoginMessage("無効なメールアドレスです");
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

    if (!username.trim() || !email.trim() || !password || !confirmPassword) {
      setSignupMessage("未入力の項目があります");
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

      const normalizedUsername = username.trim().toLowerCase();
      const usernameQuery = query(
        collection(db, "users"),
        where("usernameLower", "==", normalizedUsername),
        limit(1)
      );
      const usernameSnap = await getDocs(usernameQuery);

      if (!usernameSnap.empty) {
        setSignupMessage("このユーザー名は既に使われています");
        return;
      }

      const credential = await createUserWithEmailAndPassword(auth, email, password);
      const user = credential.user;

      await updateProfile(user, { displayName: username.trim() });
      setSignupMessage("確認メールを送信中...");
      await sendEmailVerification(user);

      setSignupMessage("確認メールを送信しました");

      try {
        await setDoc(doc(db, "users", user.uid), {
          username: username.trim(),
          usernameLower: normalizedUsername,
          email: user.email,
          createdAt: serverTimestamp()
        });
      } catch (firestoreError) {
        console.error("users保存失敗:", firestoreError);
      }

      setUsername("");
      setEmail("");
      setPassword("");
      setConfirmPassword("");
    } catch (error) {
      if (error.code === "auth/email-already-in-use") {
        setSignupMessage("このメールアドレスは既に使われています");
      } else if (error.code === "auth/invalid-email") {
        setSignupMessage("無効なメールアドレスです");
      } else {
        setSignupMessage("登録に失敗しました。時間を空けて再度お試しください。");
      }
    } finally {
      setSignupLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("ログアウト失敗:", error);
    }

    window.location.href = "/";
  };

  if (isDashboardPage) {
    return (
      <div className="app-container dashboard-page">
        <img src="/banner.png" alt="Banner" className="banner" />
        <h1 className="dashboard-title">ダッシュボード</h1>

        <div className="task-grid">
          <div className="task-card">課題 1</div>
          <div className="task-card">課題 2</div>
          <div className="task-card">課題 3</div>
          <div className="task-card">課題 4</div>
        </div>

        <button className="dashboard-logout" type="button" onClick={handleLogout}>
          ログアウト
        </button>
      </div>
    );
  }

  if (isSignupPage) {
    return (
      <div className="app-container">
        <img src="/banner.png" alt="Banner" className="banner" />

        <form className="auth-form" onSubmit={handleSignup}>
          <label>メールアドレス</label>
          <input
            type="email"
            value={email}
            maxLength={40}
            onChange={(e) => setEmail(e.target.value)}
          />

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
        <label>メールアドレス</label>
        <input
          type="email"
          value={loginEmail}
          maxLength={40}
          onChange={(e) => setLoginEmail(e.target.value)}
        />

        <label>パスワード</label>
        <input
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