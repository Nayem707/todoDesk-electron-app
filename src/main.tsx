import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import { restoreFeatureSessions } from "./session/restoreSession";
import { loadAppSession } from "./session/sessionClient";

async function bootstrap() {
  try {
    const session = await loadAppSession();
    restoreFeatureSessions(session);
  } catch (error) {
    console.error("[session] restore failed", error);
  }

  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

void bootstrap();
