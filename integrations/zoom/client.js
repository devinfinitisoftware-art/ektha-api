import { env } from "../../config/env.js";

let _accessToken = null;
let _expAt = 0;

async function fetchAccessToken() {
  const { ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET } = env;
  if (!ZOOM_ACCOUNT_ID || !ZOOM_CLIENT_ID || !ZOOM_CLIENT_SECRET) {
    return { token: null, expiresIn: 0 };
  }
  const basic = Buffer.from(`${ZOOM_CLIENT_ID}:${ZOOM_CLIENT_SECRET}`).toString("base64");
  const url = `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(ZOOM_ACCOUNT_ID)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`Zoom token error: ${res.status} ${t}`);
  }
  const json = await res.json();
  return { token: json.access_token, expiresIn: json.expires_in || 3600 };
}

async function getAccessToken(force = false) {
  const now = Date.now();
  if (!force && _accessToken && now < _expAt - 15_000) return _accessToken;
  const { token, expiresIn } = await fetchAccessToken();
  _accessToken = token;
  _expAt = token ? now + expiresIn * 1000 : 0;
  return _accessToken;
}

export async function zoomFetch(path, { method = "GET", headers = {}, body } = {}, _retry = false) {
  let token = await getAccessToken();
  const doFetch = async () =>
    fetch(`https://api.zoom.us/v2${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });

  let res = await doFetch();
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    const lower = (txt || "").toLowerCase();

    // If token is stale/missing scopes, drop cache and retry once with a fresh token
    if ((res.status === 401 || res.status === 403 || lower.includes("does not contain scopes")) && !_retry) {
      _accessToken = null; _expAt = 0;
      token = await getAccessToken(true);
      res = await doFetch();
      if (!res.ok) return res; // bubble up to service to classify
      return res;
    }
    // Return the original failed response so caller can parse details
    // We already consumed text; recreate a Response with the same body text for upstream parsing.
    return new Response(txt, { status: res.status, headers: res.headers });
  }
  return res;
}
