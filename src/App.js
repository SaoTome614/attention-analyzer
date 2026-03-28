import app from "./firebase";
import "./App.css";

function App() {
  console.log(app);

  return (
    <div className="app-container">
      <img src="/banner.png" alt="Banner" className="banner" />
    </div>
  );
}

export default App;