import { useState } from "react";
import "./App.css";
import { auth, db } from "./firebase";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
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

  const [loginName, setLoginName] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginMessage, setLoginMessage] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signupMessage, setSignupMessage] = useState("");
  const [signupLoading, setSignupLoading] = useState(false);

  const resolveEmailFromUsername = async (nameOrEmail) => {
    const value = nameOrEmail.trim();
    
    if (value.includes("@")) {
      return value;
    }

    const q = query(
      collection(db, "users"),
      where("usernameLower", "==", value.toLowerCase()),
      limit(1)
    );
    const snap = await getDocs(q);

    if (snap.empty) return null;

    return snap.docs[0].data().email || null;
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginMessage("");

    if (!loginName.trim() || !loginPassword) {
      setLoginMessage("未入力の項目があります");
      return;
    }

    try {
      setLoginLoading(true);

      const emailToLogin = await resolveEmailFromUsername(loginName);
      if (!emailToLogin) {
        setLoginMessage("ユーザーが見つかりません");
        return;
      }

      await signInWithEmailAndPassword(
        auth,
        emailToLogin,
        loginPassword
      );

      window.location.href = "/dashboard";

    } catch (error) {
      if (error.code === "auth/invalid-credential") {
        setLoginMessage("パスワードが間違っています");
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

    if (!username.trim() || !email.trim() || !password) {
      setSignupMessage("未入力の項目があります");
      return;
    }

    if (username.includes("@")) {
      setSignupMessage("ユーザー名に@は使用できません");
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
      await sendEmailVerification(user);

      await setDoc(doc(db, "users", user.uid), {
        username: username.trim(),
        usernameLower: normalizedUsername,
        email: user.email,
        createdAt: serverTimestamp()
      });

      setSignupMessage("登録完了！確認メールを送信しました。");
      setUsername("");
      setEmail("");
      setPassword("");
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
          value={loginName}
          maxLength={20}
          onChange={(e) => setLoginName(e.target.value)}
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