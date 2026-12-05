import fs from "node:fs/promises";
import path from "node:path";
import { glob } from "glob";

// ==================================================
// CONFIGURATION
// ==================================================

const GRAPH_VERSION = "v1.0";
const GRAPH_BASE = `https://graph.threads.net/${GRAPH_VERSION}`;

const REPO = process.env.GITHUB_REPOSITORY;
const BRANCH = process.env.GITHUB_REF_NAME || "main";

const DRY_RUN = process.env.DRY_RUN === "true";
const MANUAL_RUN = process.env.GITHUB_EVENT_NAME === "workflow_dispatch";

const ALLOW_LATE_POSTS = MANUAL_RUN && process.env.ALLOW_LATE_POSTS === "true";

const MAX_LATENESS_MINUTES = Number(process.env.MAX_LATENESS_MINUTES ?? "500");

const MAX_TEXT_LENGTH = 500;
const MAX_MEDIA_ITEMS = 10;
const REQUEST_TIMEOUT_MS = 30_000;

const TEXT_WAIT_MS = 3_000;
const MEDIA_WAIT_MS = 30_000;
const CAROUSEL_ITEM_WAIT_MS = 3_000;

const TIME_ZONE = "America/New_York";

// Minutes after midnight, Eastern time.
// Matches the publishing windows in the workflow YAML.

const PUBLISHING_WINDOWS = [
  { start: 557, end: 600 }, // 9:17-9:59 AM
  { start: 727, end: 780 }, // 12:07-12:59 PM
  { start: 902, end: 960 }, // 3:02-3:59 PM
  { start: 1087, end: 1140 }, // 6:07-6:59 PM
];

const ACCOUNTS = {
  garretts_dev_desk: {
    userId: process.env.THREADS_GARRETTS_DEV_DESK_USER_ID,
    accessToken: process.env.THREADS_GARRETTS_DEV_DESK_ACCESS_TOKEN,
  },

  edge_studio: {
    userId: process.env.THREADS_EDGE_STUDIO_USER_ID,
    accessToken: process.env.THREADS_EDGE_STUDIO_ACCESS_TOKEN,
  },
};

const ACCOUNT_ALIASES = {
  garrett_dev_desk: "garretts_dev_desk",
};

// ==================================================
// GENERAL UTILITIES
// ==================================================

function requireValue(value, name) {
  if (!value) {
    throw new Error(`Missing required value: ${name}`);
  }

  return value;
}

function canonicalAccount(name) {
  const account = ACCOUNT_ALIASES[name] ?? name;

  if (!Object.hasOwn(ACCOUNTS, account)) {
    throw new Error("Unknown or missing Threads account.");
  }

  return account;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nowISO() {
  return new Date().toISOString();
}

function validateConfiguration() {
  if (!Number.isFinite(MAX_LATENESS_MINUTES) || MAX_LATENESS_MINUTES <= 0) {
    throw new Error("MAX_LATENESS_MINUTES must be a positive number.");
  }
}

// ==================================================
// EASTERN TIME AND SCHEDULING
// ==================================================

function easternTime(date = new Date()) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "long",
  }).format(date);
}

function easternMinutes(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const hour = Number(parts.find((part) => part.type === "hour").value);

  const minute = Number(parts.find((part) => part.type === "minute").value);

  return hour * 60 + minute;
}

function insidePublishingWindow(date = new Date()) {
  if (MANUAL_RUN) {
    return true;
  }

  const current = easternMinutes(date);

  return PUBLISHING_WINDOWS.some(
    (window) => current >= window.start && current < window.end,
  );
}

function parseScheduledAt(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    )
  ) {
    throw new Error(
      "scheduled_at must be an ISO timestamp " +
        "with an explicit timezone offset.",
    );
  }

  const scheduledAt = new Date(value);

  if (Number.isNaN(scheduledAt.getTime())) {
    throw new Error("Invalid scheduled_at timestamp.");
  }

  return scheduledAt;
}

function latenessMinutes(scheduledAt) {
  return (Date.now() - scheduledAt.getTime()) / 60_000;
}

function isTooLate(scheduledAt) {
  return (
    !ALLOW_LATE_POSTS && latenessMinutes(scheduledAt) > MAX_LATENESS_MINUTES
  );
}

class PublishingWindowError extends Error {
  constructor(message) {
    super(message);
    this.name = "PublishingWindowError";
  }
}

function assertPublishingAllowed(scheduledAt) {
  if (!insidePublishingWindow()) {
    throw new PublishingWindowError("Eastern publishing window has closed.");
  }

  if (isTooLate(scheduledAt)) {
    throw new PublishingWindowError("Maximum posting delay has been exceeded.");
  }
}

// ==================================================
// TEXT AND MEDIA NORMALIZATION
// ==================================================

function getPostTexts(post) {
  if (!Array.isArray(post.posts)) {
    throw new Error("posts must be an array.");
  }

  for (const text of post.posts) {
    if (typeof text !== "string" || !text.trim()) {
      throw new Error("posts contains an empty or invalid text entry.");
    }

    if (text.length > MAX_TEXT_LENGTH) {
      throw new Error(`Post text exceeds ${MAX_TEXT_LENGTH} characters.`);
    }
  }

  return post.posts;
}

function normalizeMedia(post) {
  const media = post.media ?? [];
  const alt = post.alt ?? [];

  if (!Array.isArray(media) || !Array.isArray(alt)) {
    throw new Error("media and alt must be arrays.");
  }

  if (media.length > MAX_MEDIA_ITEMS) {
    throw new Error(`Media limit is ${MAX_MEDIA_ITEMS} items.`);
  }

  if (alt.length && alt.length !== media.length) {
    throw new Error("Legacy alt array must match the media array.");
  }

  return media.map((item, index) => {
    // Legacy image path format.
    if (typeof item === "string") {
      return {
        type: "image",
        path: item,
        alt: alt[index] ?? "",
      };
    }

    // Current media object format.
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`Invalid media entry at index ${index}.`);
    }

    if (!["image", "video"].includes(item.type)) {
      throw new Error(`Unsupported media type at index ${index}.`);
    }

    const altText = item.alt ?? alt[index] ?? "";

    if (typeof altText !== "string") {
      throw new Error("Media alt text must be a string.");
    }

    return {
      type: item.type,
      path: item.path,
      url: item.url,
      alt: altText,
    };
  });
}

async function publicMediaUrl(mediaItem) {
  if (mediaItem.url) {
    let url;

    try {
      url = new URL(mediaItem.url);
    } catch {
      throw new Error("Invalid media URL.");
    }

    if (url.protocol !== "https:" || url.username || url.password) {
      throw new Error("Media URL must use HTTPS without credentials.");
    }

    return url.toString();
  }

  const mediaPath = mediaItem.path;

  if (typeof mediaPath !== "string" || !mediaPath.trim()) {
    throw new Error("Missing media path.");
  }

  if (
    path.isAbsolute(mediaPath) ||
    mediaPath.includes("\\") ||
    mediaPath.split("/").includes("..")
  ) {
    throw new Error("Media path must be relative to the repository.");
  }

  const filePath = path.resolve(mediaPath);

  try {
    const stats = await fs.stat(filePath);

    if (!stats.isFile()) {
      throw new Error("Not a file.");
    }
  } catch {
    throw new Error(`Media file not found: ${mediaPath}`);
  }

  requireValue(REPO, "GITHUB_REPOSITORY");

  const encodedPath = mediaPath.split("/").map(encodeURIComponent).join("/");

  return (
    `https://raw.githubusercontent.com/` +
    `${REPO}/${encodeURIComponent(BRANCH)}/` +
    encodedPath
  );
}

// ==================================================
// POST VALIDATION
// ==================================================

async function validatePost(post) {
  if (typeof post.id !== "string" || !post.id.trim()) {
    throw new Error("Missing or invalid post ID.");
  }

  const accountName = canonicalAccount(post.account);
  const scheduledAt = parseScheduledAt(post.scheduled_at);

  const texts = getPostTexts(post);
  const media = normalizeMedia(post);

  if (!texts.length && !media.length) {
    throw new Error("Post must contain text or media.");
  }

  if (media.length && texts.length > 1) {
    throw new Error("Media posts currently support one text segment.");
  }

  for (const item of media) {
    item.publicUrl = await publicMediaUrl(item);
  }

  return {
    accountName,
    scheduledAt,
    texts,
    media,
  };
}

// ==================================================
// THREADS API
// ==================================================

class ThreadsAPIError extends Error {
  constructor(message, uncertain = false) {
    super(message);
    this.name = "ThreadsAPIError";
    this.uncertain = uncertain;
  }
}

async function graphPost(endpoint, params) {
  const url = new URL(`${GRAPH_BASE}/${endpoint}`);

  const body = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      body.set(key, String(value));
    }
  }

  let response;

  try {
    response = await fetch(url, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      redirect: "error",
    });
  } catch {
    throw new ThreadsAPIError("Threads API request failed or timed out.", true);
  }

  let data;

  try {
    data = await response.json();
  } catch {
    throw new ThreadsAPIError(
      `Invalid Threads API response (HTTP ${response.status}).`,
      true,
    );
  }

  if (!response.ok || data.error) {
    const code = data.error?.code;
    const subcode = data.error?.error_subcode;

    if (code === 190) {
      throw new ThreadsAPIError(
        "Threads access token is expired, invalid, " +
          "or revoked (OAuth code 190).",
      );
    }

    const safeCode = typeof code === "number" ? code : "unknown";

    const safeSubcode = typeof subcode === "number" ? subcode : "none";

    throw new ThreadsAPIError(
      `Threads API error: HTTP ${response.status}; ` +
        `code ${safeCode}; subcode ${safeSubcode}.`,
      response.status >= 500,
    );
  }

  return data;
}

function requireContainerId(data) {
  if (!data.id) {
    throw new Error("Threads API did not return a container ID.");
  }

  return data.id;
}

// ==================================================
// CONTAINER CREATION
// ==================================================

async function createTextContainer(account, text) {
  const data = await graphPost(`${account.userId}/threads`, {
    media_type: "TEXT",
    text,
    access_token: account.accessToken,
  });

  return requireContainerId(data);
}

async function createMediaContainer(
  account,
  mediaItem,
  text = "",
  carouselItem = false,
) {
  const params = {
    media_type: mediaItem.type === "image" ? "IMAGE" : "VIDEO",

    access_token: account.accessToken,
    alt_text: mediaItem.alt,
  };

  if (carouselItem) {
    params.is_carousel_item = "true";
  } else {
    params.text = text;
  }

  if (mediaItem.type === "image") {
    params.image_url = mediaItem.publicUrl;
  } else {
    params.video_url = mediaItem.publicUrl;
  }

  const data = await graphPost(`${account.userId}/threads`, params);

  return requireContainerId(data);
}

async function createContainerForPost(account, text, media, scheduledAt) {
  assertPublishingAllowed(scheduledAt);

  if (media.length === 0) {
    return createTextContainer(account, text);
  }

  if (media.length === 1) {
    return createMediaContainer(account, media[0], text);
  }

  const childIds = [];

  for (const mediaItem of media) {
    assertPublishingAllowed(scheduledAt);

    const childId = await createMediaContainer(account, mediaItem, "", true);

    childIds.push(childId);

    await sleep(CAROUSEL_ITEM_WAIT_MS);
  }

  assertPublishingAllowed(scheduledAt);

  const data = await graphPost(`${account.userId}/threads`, {
    media_type: "CAROUSEL",
    children: childIds.join(","),
    text,
    access_token: account.accessToken,
  });

  return requireContainerId(data);
}

async function publishContainer(account, creationId) {
  const data = await graphPost(`${account.userId}/threads_publish`, {
    creation_id: creationId,
    access_token: account.accessToken,
  });

  if (!data.id) {
    throw new ThreadsAPIError(
      "Publish response did not contain a post ID.",
      true,
    );
  }

  return data.id;
}

// ==================================================
// JSON STATUS PERSISTENCE
// ==================================================

async function savePosts(filePath, posts) {
  if (DRY_RUN) {
    return;
  }

  const temporaryPath = `${filePath}.${process.pid}.tmp`;

  try {
    await fs.writeFile(
      temporaryPath,
      `${JSON.stringify(posts, null, 2)}\n`,
      "utf8",
    );

    await fs.rename(temporaryPath, filePath);
  } catch {
    await fs
      .rm(temporaryPath, {
        force: true,
      })
      .catch(() => {});

    throw new Error(`Unable to save post statuses in ${filePath}.`);
  }
}

function clearPreviousErrors(post) {
  delete post.error;
  delete post.error_at;
  delete post.missed_at;
  delete post.missed_reason;
  delete post.uncertain_at;
  delete post.partial_at;
}

function markMissed(post, reason) {
  clearPreviousErrors(post);

  post.status = "missed";
  post.missed_at = nowISO();
  post.missed_reason = reason;
}

function markError(post, error) {
  post.status = "error";
  post.error_at = nowISO();
  post.error = error.message;
}

// ==================================================
// PUBLISH INDIVIDUAL POST
// ==================================================

async function processPost(post, filePath, posts) {
  const validated = await validatePost(post);

  const { accountName, scheduledAt, texts, media } = validated;

  if (scheduledAt.getTime() > Date.now()) {
    return { status: "future", count: 0 };
  }

  // Do not automatically republish entries that
  // already contain evidence of a publication attempt.

  if (
    post.pending_publication ||
    post.posted_at ||
    (Array.isArray(post.threads_posts) && post.threads_posts.length > 0)
  ) {
    throw new Error(
      "Existing publication history detected. " +
        "Review manually before requeuing.",
    );
  }

  if (isTooLate(scheduledAt)) {
    const delay = Math.floor(latenessMinutes(scheduledAt));

    console.log(`Missed ${post.id}: ${delay} minutes late.`);

    if (!DRY_RUN) {
      markMissed(
        post,
        `Exceeded ${MAX_LATENESS_MINUTES}-minute posting limit.`,
      );

      await savePosts(filePath, posts);
    }

    return { status: "missed", count: 0 };
  }

  if (!insidePublishingWindow()) {
    return { status: "deferred", count: 0 };
  }

  const segments = media.length
    ? [{ text: texts[0] ?? "", media }]
    : texts.map((text) => ({
        text,
        media: [],
      }));

  console.log("");
  console.log(`Post: ${post.id}`);
  console.log(`Account: ${accountName}`);
  console.log(`Scheduled: ${easternTime(scheduledAt)}`);
  console.log(`Delay: ${latenessMinutes(scheduledAt).toFixed(1)} minutes`);
  console.log(`Segments: ${segments.length}`);
  console.log(`Media items: ${media.length}`);

  if (DRY_RUN) {
    console.log("DRY RUN: Would publish this post.");

    return {
      status: "previewed",
      count: segments.length,
    };
  }

  const account = ACCOUNTS[accountName];

  requireValue(account.userId, `${accountName} user ID`);

  requireValue(account.accessToken, `${accountName} access token`);

  clearPreviousErrors(post);

  post.status = "publishing";
  post.publishing_started_at = nowISO();
  post.threads_posts = [];

  await savePosts(filePath, posts);

  let publishedCount = 0;
  let publishAttempted = false;

  try {
    for (const [index, segment] of segments.entries()) {
      assertPublishingAllowed(scheduledAt);

      const creationId = await createContainerForPost(
        account,
        segment.text,
        segment.media,
        scheduledAt,
      );

      // Save the container ID before publication.
      post.pending_publication = {
        index,
        threads_creation_id: creationId,
        created_at: nowISO(),
        publish_attempted: false,
      };

      await savePosts(filePath, posts);

      await sleep(segment.media.length ? MEDIA_WAIT_MS : TEXT_WAIT_MS);

      // Recheck time immediately before publishing.
      assertPublishingAllowed(scheduledAt);

      post.pending_publication.publish_attempted = true;
      post.pending_publication.attempted_at = nowISO();

      await savePosts(filePath, posts);

      publishAttempted = true;

      const publishedId = await publishContainer(account, creationId);

      post.threads_posts.push({
        index,
        text: segment.text,
        threads_creation_id: creationId,
        threads_post_id: publishedId,
        posted_at: nowISO(),
      });

      publishedCount += 1;
      publishAttempted = false;

      delete post.pending_publication;

      await savePosts(filePath, posts);

      console.log(`Published segment ${index + 1}/${segments.length}.`);

      if (index < segments.length - 1) {
        await sleep(TEXT_WAIT_MS);
      }
    }

    post.status = "posted";
    post.posted_at = nowISO();
    post.posted_account = accountName;

    delete post.publishing_started_at;
    delete post.pending_publication;

    await savePosts(filePath, posts);

    console.log(`Successfully posted ${post.id}.`);

    return {
      status: "posted",
      count: publishedCount,
    };
  } catch (error) {
    const uncertain =
      publishAttempted &&
      (!(error instanceof ThreadsAPIError) || error.uncertain);

    if (uncertain) {
      post.status = "uncertain";
      post.uncertain_at = nowISO();
    } else if (publishedCount > 0) {
      post.status = "partial";
      post.partial_at = nowISO();
    } else if (error instanceof PublishingWindowError) {
      if (isTooLate(scheduledAt)) {
        markMissed(post, error.message);
      } else {
        post.status = "queued";
      }

      // No publish request was made.
      delete post.pending_publication;
      delete post.publishing_started_at;
      delete post.threads_posts;
    } else {
      post.status = "error";
    }

    post.error = error.message;
    post.error_at = nowISO();

    await savePosts(filePath, posts);

    console.error(`Post ${post.id}: ${post.status}. ${error.message}`);

    return {
      status: post.status === "queued" ? "deferred" : post.status,

      count: publishedCount,
    };
  }
}

// ==================================================
// MAIN SCHEDULER
// ==================================================

async function main() {
  validateConfiguration();

  console.log("========================================");
  console.log("Threads Scheduler");
  console.log("========================================");
  console.log(`UTC: ${nowISO()}`);
  console.log(`Eastern: ${easternTime()}`);
  console.log(`Branch: ${BRANCH}`);
  console.log(`Manual run: ${MANUAL_RUN}`);
  console.log(`Dry run: ${DRY_RUN}`);
  console.log(`Allow late posts: ${ALLOW_LATE_POSTS}`);
  console.log(`Maximum delay: ${MAX_LATENESS_MINUTES} minutes`);

  if (!insidePublishingWindow() && !DRY_RUN) {
    console.log("Outside Eastern publishing window. Exiting.");

    return;
  }

  const files = (await glob("posts/**/*.json")).sort();

  const summary = {
    files: files.length,
    posted: 0,
    publishedSegments: 0,
    previewed: 0,
    missed: 0,
    future: 0,
    deferred: 0,
    error: 0,
    partial: 0,
    uncertain: 0,
    fileErrors: 0,
  };

  for (const file of files) {
    const filePath = path.resolve(file);

    let posts;

    try {
      const raw = await fs.readFile(filePath, "utf8");

      posts = JSON.parse(raw);

      if (!Array.isArray(posts)) {
        throw new Error("JSON file must contain an array.");
      }
    } catch {
      console.error(`Unable to read or parse JSON file: ${file}`);

      summary.fileErrors += 1;
      continue;
    }

    for (const post of posts) {
      if (!post || typeof post !== "object" || Array.isArray(post)) {
        console.error(`Invalid entry in ${file}.`);
        summary.error += 1;
        continue;
      }

      // Interrupted publication requires manual review.
      if (post.status === "publishing") {
        console.error(`Interrupted publication: ${post.id}.`);

        if (!DRY_RUN) {
          post.status = "uncertain";
          post.uncertain_at = nowISO();
          post.error = "Previous publishing run was interrupted.";

          await savePosts(filePath, posts);
        }

        summary.uncertain += 1;
        continue;
      }

      // Historical posts are not revalidated.
      if (post.status !== "queued") {
        continue;
      }

      if (!insidePublishingWindow() && !DRY_RUN) {
        console.log(
          "Publishing window closed. " + "Remaining posts will stay queued.",
        );

        break;
      }

      try {
        const result = await processPost(post, filePath, posts);

        summary[result.status] += 1;

        if (result.status !== "previewed") {
          summary.publishedSegments += result.count;
        }
      } catch (error) {
        console.error(`Failed ${post.id ?? "unknown post"}: ` + error.message);

        if (!DRY_RUN) {
          // Preserve evidence of an interrupted publish.
          if (
            post.status === "publishing" ||
            post.pending_publication?.publish_attempted
          ) {
            post.status = "uncertain";
            post.uncertain_at = nowISO();
            post.error = error.message;
            post.error_at = nowISO();
          } else {
            markError(post, error);
          }

          await savePosts(filePath, posts);
        }

        if (post.status === "uncertain") {
          summary.uncertain += 1;
        } else {
          summary.error += 1;
        }
      }
    }
  }

  console.log("");
  console.log("========================================");
  console.log("Threads Scheduler Summary");
  console.log("========================================");

  console.log(`JSON files: ${summary.files}`);
  console.log(`Posts completed: ${summary.posted}`);
  console.log(`Published segments: ${summary.publishedSegments}`);
  console.log(`Dry-run previews: ${summary.previewed}`);
  console.log(`Future posts: ${summary.future}`);
  console.log(`Deferred posts: ${summary.deferred}`);
  console.log(`Missed posts: ${summary.missed}`);
  console.log(`Failed posts: ${summary.error}`);
  console.log(`Partial posts: ${summary.partial}`);
  console.log(`Uncertain posts: ${summary.uncertain}`);
  console.log(`File errors: ${summary.fileErrors}`);
  console.log(`Finished: ${easternTime()}`);

  if (
    summary.error > 0 ||
    summary.partial > 0 ||
    summary.uncertain > 0 ||
    summary.fileErrors > 0
  ) {
    process.exitCode = 1;
  }
}

main().catch(() => {
  console.error(
    "Threads scheduler encountered a fatal error. " +
      "Review publication statuses before retrying.",
  );

  process.exitCode = 1;
});
