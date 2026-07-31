function isLocalHostname(hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

function isLocalBackendUrl(url) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(url);
}

export function getBackendBaseUrl() {
  const envUrl = (process.env.REACT_APP_BACKEND_URL || "").trim();

  if (!envUrl) {
    return "";
  }

  if (typeof window === "undefined") {
    return envUrl;
  }

  if (!isLocalHostname(window.location.hostname) && isLocalBackendUrl(envUrl)) {
    return "";
  }

  return envUrl;
}