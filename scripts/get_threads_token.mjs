import { createInterface } from "node:readline/promises";

// ==================================================
// CONFIGURATION
// ==================================================

const GRAPH_BASE = "https://graph.threads.net";
const GRAPH_VERSION = "v1.0";
const REQUEST_TIMEOUT_MS = 30_000;

const {
  THREADS_APP_ID,
  THREADS_APP_SECRET,
  THREADS_REDIRECT_URI,
  THREADS_AUTH_CODE,
  THREADS_SHORT_LIVED_TOKEN,
} = process.env;

// ==================================================
// GENERAL UTILITIES
// ==================================================

function requireValue(value, name) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing required value: ${name}`);
  }

  return value.trim();
}

function validateLocalExecution() {
  if (process.env.GITHUB_ACTIONS === "true" || process.env.CI === "true") {
    throw new Error(
      "This utility must be executed locally. " +
        "Do not run it inside GitHub Actions or CI.",
    );
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Run this utility in an interactive terminal.");
  }
}

function normalizeAuthorizationCode(value) {
  const input = requireValue(value, "THREADS_AUTH_CODE");

  // Accept either the authorization code itself
  // or the complete OAuth redirect URL.

  if (/^https?:\/\//i.test(input)) {
    let url;

    try {
      url = new URL(input);
    } catch {
      throw new Error("Invalid OAuth redirect URL.");
    }

    if (url.searchParams.has("error")) {
      throw new Error("OAuth authorization was rejected.");
    }

    return requireValue(
      url.searchParams.get("code"),
      "Authorization code in redirect URL",
    );
  }

  // Remove the fragment sometimes appended by Meta.
  return input.split("#")[0].trim();
}

// ==================================================
// SAFE API REQUESTS
// ==================================================

async function requestJSON(url, options, operation) {
  let response;

  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      redirect: "error",
    });
  } catch {
    throw new Error(`${operation} failed or timed out.`);
  }

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error(
      `${operation}: Invalid API response ` + `(HTTP ${response.status}).`,
    );
  }

  if (!response.ok || data.error) {
    const code =
      typeof data.error?.code === "number" ? data.error.code : "unknown";

    const subcode =
      typeof data.error?.error_subcode === "number"
        ? data.error.error_subcode
        : "none";

    throw new Error(
      `${operation} failed. ` +
        `HTTP ${response.status}; ` +
        `API code ${code}; subcode ${subcode}.`,
    );
  }

  return data;
}

function validateToken(token) {
  if (typeof token !== "string" || !token.trim() || /[\r\n]/.test(token)) {
    throw new Error("Threads API did not return a valid access token.");
  }

  return token;
}

// ==================================================
// STEP 1: AUTHORIZATION CODE TO SHORT-LIVED TOKEN
// ==================================================

async function exchangeCodeForShortLivedToken() {
  console.log("");
  console.log("Step 1: Requesting short-lived token...");

  const form = new FormData();

  form.append("client_id", requireValue(THREADS_APP_ID, "THREADS_APP_ID"));

  form.append(
    "client_secret",
    requireValue(THREADS_APP_SECRET, "THREADS_APP_SECRET"),
  );

  form.append("grant_type", "authorization_code");

  form.append(
    "redirect_uri",
    requireValue(THREADS_REDIRECT_URI, "THREADS_REDIRECT_URI"),
  );

  form.append("code", normalizeAuthorizationCode(THREADS_AUTH_CODE));

  const data = await requestJSON(
    `${GRAPH_BASE}/oauth/access_token`,
    {
      method: "POST",
      body: form,
    },
    "Authorization code exchange",
  );

  const accessToken = validateToken(data.access_token);

  console.log("Short-lived access token obtained.");

  return {
    accessToken,
    userId: data.user_id ?? null,
  };
}

// ==================================================
// STEP 2: SHORT-LIVED TO LONG-LIVED TOKEN
// ==================================================

async function exchangeShortForLongLivedToken(shortToken) {
  console.log("");
  console.log("Step 2: Requesting long-lived token...");

  const url = new URL(`${GRAPH_BASE}/access_token`);

  url.searchParams.set("grant_type", "th_exchange_token");

  url.searchParams.set(
    "client_secret",
    requireValue(THREADS_APP_SECRET, "THREADS_APP_SECRET"),
  );

  url.searchParams.set("access_token", shortToken);

  const data = await requestJSON(
    url,
    { method: "GET" },
    "Long-lived token exchange",
  );

  const accessToken = validateToken(data.access_token);

  console.log("Long-lived access token obtained.");

  return {
    accessToken,
    tokenType: data.token_type ?? "bearer",
    expiresIn: Number(data.expires_in),
  };
}

// ==================================================
// STEP 3: VERIFY THREADS ACCOUNT
// ==================================================

async function verifyAccount(accessToken) {
  console.log("");
  console.log("Step 3: Verifying Threads account...");

  const url = new URL(`${GRAPH_BASE}/${GRAPH_VERSION}/me`);

  url.searchParams.set("fields", "id,username");

  const data = await requestJSON(
    url,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    "Threads account verification",
  );

  if (!data.id || !data.username) {
    throw new Error("Unable to verify Threads account identity.");
  }

  console.log("Threads account verified.");

  return {
    userId: String(data.id),
    username: data.username,
  };
}

// ==================================================
// EXPIRATION INFORMATION
// ==================================================

function getExpirationDetails(expiresIn) {
  if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
    return {
      days: "Unknown",
      expiresAt: "Not provided by API",
    };
  }

  return {
    days: (expiresIn / 86_400).toFixed(1),
    expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
  };
}

// ==================================================
// DISPLAY RESULTS
// ==================================================

async function displayResults(account, token, expiration) {
  console.log("");
  console.log("========================================");
  console.log("Threads Authentication Successful");
  console.log("========================================");

  console.log(`Username: @${account.username}`);
  console.log(`User ID: ${account.userId}`);
  console.log(`Token type: ${token.tokenType}`);
  console.log(`Validity: ${expiration.days} days`);
  console.log(`Estimated expiration: ${expiration.expiresAt}`);

  console.log("");
  console.log(
    "Confirm that the username matches the " +
      "Threads account you intended to authorize.",
  );

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  let answer;

  try {
    answer = await rl.question(
      "\nReveal the access token for copying? [y/N]: ",
    );
  } finally {
    rl.close();
  }

  if (!["y", "yes"].includes(answer.trim().toLowerCase())) {
    console.log("Token not displayed. No credentials were saved.");

    return;
  }

  console.log("");
  console.log("========================================");
  console.log("PRIVATE ACCESS TOKEN");
  console.log("========================================");
  console.log(token.accessToken);
  console.log("========================================");

  console.log("");
  console.log(
    "Copy this token into the matching " + "GitHub Actions repository secret.",
  );

  console.log(
    "Do not commit this token, share it, " + "or include it in screenshots.",
  );
}

// ==================================================
// MAIN
// ==================================================

async function main() {
  validateLocalExecution();

  console.log("========================================");
  console.log("Threads Access Token Generator");
  console.log("Local authentication utility");
  console.log("========================================");

  requireValue(THREADS_APP_SECRET, "THREADS_APP_SECRET");

  let shortToken;

  if (THREADS_AUTH_CODE && THREADS_SHORT_LIVED_TOKEN) {
    throw new Error(
      "Provide either THREADS_AUTH_CODE or " +
        "THREADS_SHORT_LIVED_TOKEN, not both.",
    );
  }

  if (THREADS_AUTH_CODE) {
    const result = await exchangeCodeForShortLivedToken();

    shortToken = result.accessToken;
  } else if (THREADS_SHORT_LIVED_TOKEN) {
    shortToken = requireValue(
      THREADS_SHORT_LIVED_TOKEN,
      "THREADS_SHORT_LIVED_TOKEN",
    );

    console.log("Using existing short-lived access token.");
  } else {
    throw new Error(
      "Provide THREADS_AUTH_CODE or " + "THREADS_SHORT_LIVED_TOKEN.",
    );
  }

  const longToken = await exchangeShortForLongLivedToken(shortToken);

  const account = await verifyAccount(longToken.accessToken);

  const expiration = getExpirationDetails(longToken.expiresIn);

  await displayResults(account, longToken, expiration);
}

main().catch((error) => {
  console.error("");
  console.error("Threads authentication failed.");
  console.error(error.message);

  process.exitCode = 1;
});
