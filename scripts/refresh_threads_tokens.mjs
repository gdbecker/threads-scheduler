import { spawnSync } from "node:child_process";

// ==================================================
// CONFIGURATION
// ==================================================

const REFRESH_ENDPOINT = "https://graph.threads.net/refresh_access_token";

const REQUEST_TIMEOUT_MS = 30_000;

const REPOSITORY = process.env.GITHUB_REPOSITORY;
const SECRET_UPDATE_PAT = process.env.THREADS_SECRET_UPDATE_PAT;

const ACCOUNTS = [
  {
    name: "Garrett's Dev Desk",
    secretName: "THREADS_GARRETTS_DEV_DESK_ACCESS_TOKEN",
    token: process.env.THREADS_GARRETTS_DEV_DESK_ACCESS_TOKEN,
  },
  {
    name: "Edge Studio",
    secretName: "THREADS_EDGE_STUDIO_ACCESS_TOKEN",
    token: process.env.THREADS_EDGE_STUDIO_ACCESS_TOKEN,
  },
];

// ==================================================
// VALIDATION
// ==================================================

function validateConfiguration() {
  if (!REPOSITORY) {
    throw new Error("Missing GITHUB_REPOSITORY.");
  }

  if (!SECRET_UPDATE_PAT) {
    throw new Error(
      "Missing THREADS_SECRET_UPDATE_PAT. " +
        "Automatic GitHub secret updates are unavailable.",
    );
  }

  const result = spawnSync("gh", ["--version"], {
    encoding: "utf8",
    timeout: REQUEST_TIMEOUT_MS,
  });

  if (result.error || result.status !== 0) {
    throw new Error("GitHub CLI is unavailable.");
  }
}

function githubEnvironment() {
  return {
    ...process.env,
    GH_TOKEN: SECRET_UPDATE_PAT,
    GH_PROMPT_DISABLED: "1",
  };
}

// ==================================================
// VERIFY GITHUB SECRET ACCESS
// ==================================================

function verifyGitHubAccess() {
  const result = spawnSync(
    "gh",
    ["secret", "list", "--repo", REPOSITORY, "--app", "actions"],
    {
      env: githubEnvironment(),
      encoding: "utf8",
      timeout: REQUEST_TIMEOUT_MS,
    },
  );

  if (result.error || result.status !== 0) {
    throw new Error(
      "Unable to access repository secrets. " +
        "Check the GitHub PAT and its Secrets permissions.",
    );
  }

  console.log("GitHub repository secret access verified.");
}

// ==================================================
// REFRESH THREADS ACCESS TOKEN
// ==================================================

async function refreshToken(account) {
  if (!account.token) {
    throw new Error("Missing existing Threads access token.");
  }

  const url = new URL(REFRESH_ENDPOINT);

  url.searchParams.set("grant_type", "th_refresh_token");

  url.searchParams.set("access_token", account.token);

  let response;

  try {
    response = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      redirect: "error",
    });
  } catch {
    throw new Error("Threads token refresh request failed or timed out.");
  }

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error(`Invalid Threads API response (HTTP ${response.status}).`);
  }

  if (!response.ok || data.error) {
    const code = data.error?.code ?? "unknown";
    const subcode = data.error?.error_subcode ?? "none";

    if (code === 190) {
      throw new Error(
        "Threads rejected the access token (code 190). " +
          "The token may be expired, invalid, or revoked. " +
          "Manual reauthorization may be required.",
      );
    }

    throw new Error(
      `Threads API refresh failed. ` +
        `HTTP: ${response.status}; ` +
        `Code: ${code}; Subcode: ${subcode}.`,
    );
  }

  if (
    typeof data.access_token !== "string" ||
    !data.access_token.trim() ||
    /[\r\n]/.test(data.access_token)
  ) {
    throw new Error("Threads API did not return a valid access token.");
  }

  return {
    accessToken: data.access_token,
    expiresIn: Number(data.expires_in),
  };
}

// ==================================================
// SECURELY UPDATE GITHUB REPOSITORY SECRET
// ==================================================

function updateGitHubSecret(secretName, accessToken) {
  // Pass the token through stdin rather than command
  // arguments, files, or workflow output.

  const result = spawnSync(
    "gh",
    ["secret", "set", secretName, "--repo", REPOSITORY, "--app", "actions"],
    {
      input: accessToken,
      env: githubEnvironment(),
      encoding: "utf8",
      timeout: REQUEST_TIMEOUT_MS,
    },
  );

  if (result.error || result.status !== 0) {
    // Do not print raw CLI output or credentials.

    throw new Error(
      `Unable to update GitHub secret ${secretName}. ` +
        "Check PAT permissions and expiration.",
    );
  }
}

// ==================================================
// EXPIRATION LOGGING
// ==================================================

function getExpirationDetails(expiresIn) {
  if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
    return {
      days: "Unknown",
      expiresAt: "Not provided by Threads API",
    };
  }

  const days = (expiresIn / 86_400).toFixed(1);

  const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();

  return {
    days,
    expiresAt,
  };
}

// ==================================================
// PROCESS INDIVIDUAL ACCOUNT
// ==================================================

async function processAccount(account) {
  console.log("");
  console.log("----------------------------------------");
  console.log(`Account: ${account.name}`);
  console.log("----------------------------------------");

  console.log("Requesting Threads token renewal...");

  const renewed = await refreshToken(account);

  console.log("Threads token renewal successful.");

  const expiration = getExpirationDetails(renewed.expiresIn);

  console.log("Updating GitHub repository secret...");

  updateGitHubSecret(account.secretName, renewed.accessToken);

  console.log("GitHub secret updated successfully.");
  console.log(`Secret: ${account.secretName}`);
  console.log(`Remaining validity: ${expiration.days} days`);
  console.log(`Estimated expiration: ${expiration.expiresAt}`);

  return {
    account: account.name,
    success: true,
    expiresAt: expiration.expiresAt,
  };
}

// ==================================================
// MAIN
// ==================================================

async function main() {
  console.log("========================================");
  console.log("Threads Access Token Maintenance");
  console.log("========================================");
  console.log(`Repository: ${REPOSITORY ?? "Unknown"}`);
  console.log(`Started: ${new Date().toISOString()}`);

  validateConfiguration();
  verifyGitHubAccess();

  const results = [];

  for (const account of ACCOUNTS) {
    try {
      const result = await processAccount(account);
      results.push(result);
    } catch (error) {
      console.error(`Failed: ${account.name}`);
      console.error(error.message);

      results.push({
        account: account.name,
        success: false,
        error: error.message,
      });
    }
  }

  const successful = results.filter((result) => result.success).length;

  const failed = results.length - successful;

  console.log("");
  console.log("========================================");
  console.log("Token Refresh Summary");
  console.log("========================================");

  for (const result of results) {
    console.log(
      `${result.account}: ` + `${result.success ? "SUCCESS" : "FAILED"}`,
    );

    if (result.success) {
      console.log(`  Expires: ${result.expiresAt}`);
    } else {
      console.log(`  Reason: ${result.error}`);
    }
  }

  console.log("");
  console.log(`Accounts processed: ${results.length}`);
  console.log(`Successful: ${successful}`);
  console.log(`Failed: ${failed}`);
  console.log(`Finished: ${new Date().toISOString()}`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("Token refresh workflow failed.");
  console.error(error.message);
  process.exitCode = 1;
});
