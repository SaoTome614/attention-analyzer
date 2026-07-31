import { auth } from "../firebase";
import { getBackendBaseUrl } from "./backendUrl";

const USERNAME_STORAGE_KEY = "attention-analyzer.username";
const REPORT_FATIGUE_STORAGE_KEY = "attention-analyzer.fatigue";
const DASHBOARD_FATIGUE_STORAGE_KEY = "attention-analyzer.dashboard-fatigue";

function getStoredUsername() {
  if (typeof window === "undefined") {
    return "";
  }

  return window.localStorage.getItem(USERNAME_STORAGE_KEY)?.trim() || "";
}

function getCurrentUsername() {
  const storedUsername = getStoredUsername();
  if (storedUsername) {
    return storedUsername;
  }

  const displayName = auth.currentUser?.displayName?.trim();
  if (displayName) {
    return displayName;
  }

  const email = auth.currentUser?.email || "";
  const atIndex = email.indexOf("@");
  if (atIndex > 0) {
    return email.slice(0, atIndex);
  }

  return "unknown-user";
}

function getCurrentFatigueLevel() {
  if (typeof window === "undefined") {
    return 0;
  }

  const dashboardFatigueLevel = Number(window.sessionStorage.getItem(DASHBOARD_FATIGUE_STORAGE_KEY));
  if (Number.isInteger(dashboardFatigueLevel) && dashboardFatigueLevel >= 1 && dashboardFatigueLevel <= 5) {
    return dashboardFatigueLevel;
  }

  const reportFatigueLevel = Number(window.localStorage.getItem(REPORT_FATIGUE_STORAGE_KEY));
  return Number.isInteger(reportFatigueLevel) && reportFatigueLevel >= 1 && reportFatigueLevel <= 5 ? reportFatigueLevel : 0;
}

export async function saveTaskResult(taskType, metrics) {
  const backendUrl = getBackendBaseUrl();
  const username = getCurrentUsername();
  const fatigueLevel = getCurrentFatigueLevel();
  const payloadMetrics = {
    ...metrics,
    fatigueLevel
  };

  console.log("[taskResultApi] Saving:", { backendUrl, username, taskType, metrics: payloadMetrics });

  const response = await fetch(`${backendUrl}/api/task-result`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username,
      taskType,
      metrics: payloadMetrics
    })
  });

  console.log("[taskResultApi] Response status:", response.status, response.statusText);

  if (!response.ok) {
    const errorText = await response.text();
    console.error("[taskResultApi] Error response:", errorText);
    throw new Error(errorText);
  }

  const result = await response.json();
  console.log("[taskResultApi] Success response:", result);
  return result;
}
