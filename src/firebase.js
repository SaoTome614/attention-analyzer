import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCAM4qI26z6IqF05TTRBOIs8IRX300dNow",
  authDomain: "attention-analyzer.firebaseapp.com",
  projectId: "attention-analyzer",
  storageBucket: "attention-analyzer.firebasestorage.app",
  messagingSenderId: "276091152010",
  appId: "1:276091152010:web:81731a57e86dc2b760ef73"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };