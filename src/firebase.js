import { initializeApp } from "firebase/app";

const firebaseConfig = {
  apiKey: "AIzaSyCAM4qI26z6IqF05TTRBOIs8IRX300dNow",
  authDomain: "attention-analyzer.firebaseapp.com",
  projectId: "attention-analyzer",
  storageBucket: "attention-analyzer.firebasestorage.app",
  messagingSenderId: "276091152010",
  appId: "1:276091152010:web:81731a57e86dc2b760ef73"
};

const app = initializeApp(firebaseConfig);

export default app;