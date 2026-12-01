
# Threads Scheduler

![Threads Scheduler](https://github.com/gdbecker/threads-scheduler/actions/workflows/threads-scheduler.yml/badge.svg)

![Token Refresh](https://github.com/gdbecker/threads-scheduler/actions/workflows/refresh-tokens.yml/badge.svg)

A lightweight, multi-account Threads content scheduler built with Node.js, GitHub Actions, and the Meta Threads API.

Threads Scheduler automates the publication of scheduled social media content using structured JSON files, repository-hosted media, and serverless GitHub Actions workflows.

The project was originally developed as an internal content distribution utility for Garrett's Dev Desk and Edge Studio, with an emphasis on simplicity, maintainability, secure authentication, and minimal infrastructure costs.

## Overview

Managing content across multiple social media accounts can become repetitive, especially when content is prepared in advance.

Threads Scheduler provides a file-based approach to content scheduling that eliminates the need for a dedicated scheduling application, database, or continuously running server.

Content is prepared in JSON files, committed to the repository, and automatically published when its scheduled time arrives.

The scheduler is designed to remain lightweight while providing safeguards against delayed execution, expired credentials, accidental duplicate publications, and individual posting failures.

## Features

### Content Publishing

- Automated scheduled Threads publishing
- Multi-account support
- Text-only posts
- Single-image posts
- Video posts
- Image and video carousels
- Image accessibility descriptions and alt text
- Repository-hosted media
- External HTTPS media URLs
- Multiple text segments
- Recursive JSON file discovery
- Account aliases
- Compatibility with legacy media formats

### Scheduling

- GitHub Actions scheduled workflows
- Manual workflow execution
- Eastern time publishing windows
- Automatic daylight saving time handling
- Configurable maximum posting delay
- Missed-post detection
- Concurrent publishing safeguards
- Execution time logging

### Authentication

- Meta Threads OAuth authentication
- Short-lived to long-lived access token exchange
- Local account verification
- Automatic weekly access token renewal
- Secure GitHub repository secret updates
- Independent account renewal
- Token expiration reporting
- Manual authentication recovery utility

### Reliability

- Individual post validation
- Per-post error isolation
- API request timeouts
- Atomic local JSON file updates
- Publication progress tracking
- Partial publication detection
- Uncertain publication detection
- Conservative duplicate prevention
- Dry-run testing
- JavaScript syntax validation

## Technology Stack

| Technology | Purpose |
|---|---|
| Node.js 24 | JavaScript runtime |
| JavaScript ES Modules | Application logic |
| GitHub Actions | Workflow execution and automation |
| Meta Threads API | Authentication and content publishing |
| GitHub CLI | Secure repository secret updates |
| GitHub Actions Secrets | Credential storage |
| JSON | Content scheduling and publication records |
| glob | Recursive file discovery |
| Git | Version control and publication history |

The project intentionally minimizes external dependencies.

Most functionality is implemented using native Node.js APIs, including fetch, filesystem operations, date formatting, request timeouts, and child process execution.

## Architecture

The project consists of two automated workflows and three supporting JavaScript utilities.

### Content Publishing Flow

```mermaid
flowchart TD
    A[Prepare scheduled content] --> B[JSON files]
    C[Images and videos] --> D[Repository media folder]
    B --> E[GitHub Actions scheduler]
    D --> E
    E --> F[Validate schedule and publishing window]
    F --> G[Validate content and account]
    G --> H[Create Threads media container]
    H --> I[Publish through Threads API]
    I --> J[Update JSON publication status]
    J --> K[Commit status changes]
```

### Token Renewal Flow

```mermaid
flowchart TD
    A[Weekly GitHub Actions workflow] --> B[Read existing access tokens]
    B --> C[Verify GitHub secret access]
    C --> D[Request Threads token renewal]
    D --> E[Receive renewed credentials]
    E --> F[Update GitHub repository secrets]
    F --> G[Log expiration information]
    G --> H[Future publishing workflows]
```

### Manual Authentication Flow

```mermaid
flowchart TD
    A[Authorize Threads account] --> B[Receive OAuth authorization code]
    B --> C[Exchange for short-lived token]
    C --> D[Exchange for long-lived token]
    D --> E[Verify Threads account]
    E --> F[Store token in GitHub Secrets]
```

## Repository Structure

```text
threads-scheduler/
│
├── .github/
│   └── workflows/
│       ├── threads-scheduler.yml
│       └── refresh-tokens.yml
│
├── scripts/
│   ├── get_threads_token.mjs
│   ├── post_due_threads.mjs
│   └── refresh_threads_tokens.mjs
│
├── posts/
│   ├── garretts-dev-desk/
│   │   └── YYYY_MM.json
│   └── edge-studio/
│       └── YYYY_MM.json
│
├── media/
│   ├── garretts_dev_desk/
│   └── edge_studio/
│
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

The `posts/` and `media/` directories can contain additional nested folders.

The scheduler recursively discovers JSON files within the `posts/` directory.

Folder names are used for organization only. Account routing is determined by the `account` field within each JSON entry.

## Core Components

### threads-scheduler.yml

Responsible for triggering the content publishing process.

The workflow:

- Runs during configured scheduling windows.
- Converts execution times to Eastern time.
- Prevents scheduled publishing outside permitted windows.
- Supports manual execution.
- Prevents overlapping publishing runs.
- Installs Node.js dependencies.
- Executes the publishing script.
- Commits updated JSON publication statuses.

### refresh-tokens.yml

Responsible for ongoing access token maintenance.

The workflow:

- Runs weekly.
- Supports manual execution.
- Reads existing Threads credentials from GitHub Secrets.
- Executes the token renewal script.
- Reports individual account renewal results.
- Logs execution and expiration information.

### post_due_threads.mjs

The primary content publishing engine.

Responsibilities include:

- Discovering scheduled content files.
- Validating JSON entries.
- Resolving account credentials.
- Checking scheduled publication times.
- Enforcing publishing windows.
- Detecting overdue content.
- Preparing media containers.
- Publishing through the Threads API.
- Tracking individual publication results.
- Updating JSON statuses.
- Reporting execution summaries.

### refresh_threads_tokens.mjs

The automated authentication maintenance utility.

Responsibilities include:

- Validating GitHub secret access.
- Requesting renewed Threads access tokens.
- Updating repository secrets using GitHub CLI.
- Processing accounts independently.
- Reporting estimated expiration dates.
- Returning a failed exit code when renewal operations fail.

Access tokens are not intentionally printed or written to repository files.

### get_threads_token.mjs

A local authentication and emergency recovery utility.

Responsibilities include:

- Exchanging OAuth authorization codes.
- Obtaining short-lived access tokens.
- Obtaining long-lived access tokens.
- Verifying Threads account identity.
- Reporting token expiration information.
- Displaying credentials only after explicit confirmation.

This utility is intended for interactive local execution and is not part of the automated GitHub Actions workflows.

## Requirements

To deploy an independent instance of this scheduler, the following are required:

- A GitHub account
- A GitHub repository
- GitHub Actions enabled
- Node.js 24 or newer
- npm
- A Meta developer account
- A Meta application configured for the Threads API
- One or more authorized Threads accounts
- GitHub CLI for automated repository secret updates
- A fine-grained GitHub personal access token for credential maintenance

GitHub-hosted Ubuntu runners provide GitHub CLI.

A continuously running server or dedicated database is not required.

## Installation

Clone your repository:

```bash
git clone https://github.com/YOUR_USERNAME/threads-scheduler.git
```

Navigate to the project:

```bash
cd threads-scheduler
```

Verify the installed Node.js version:

```bash
node --version
```

Install dependencies:

```bash
npm install
```

Validate the JavaScript files:

```bash
npm run check:syntax
```

The package is configured as a private npm package to prevent accidental publication to the npm registry.

This setting does not affect the visibility of the GitHub repository.

## Available Commands

| Command | Description |
|---|---|
| `npm install` | Install project dependencies |
| `npm run post:due` | Process eligible scheduled posts |
| `npm run post:dry-run` | Preview publishing eligibility |
| `npm run tokens:get` | Generate new Threads access tokens |
| `npm run tokens:refresh` | Renew and persist existing access tokens |
| `npm run check:syntax` | Validate JavaScript syntax |
| `npm audit` | Review dependency security findings |

The publishing and token renewal commands are primarily intended for GitHub Actions execution.

The token generation and syntax validation commands can be executed locally.

## Account Configuration

The current implementation supports two account identifiers:

| Account Identifier | Description |
|---|---|
| `garretts_dev_desk` | Garrett's Dev Desk |
| `edge_studio` | Edge Studio |

The following legacy account alias is also supported:

```text
garrett_dev_desk
```

It resolves to:

```text
garretts_dev_desk
```

These identifiers are internal routing labels rather than authentication credentials.

To adapt this project for other Threads accounts, update the account configuration objects in the publishing and token renewal scripts and configure the corresponding GitHub Secrets.

## GitHub Secrets

Navigate to:

```text
Repository Settings
  → Secrets and variables
    → Actions
      → Repository secrets
```

The current implementation expects the following secrets:

| Secret Name | Purpose |
|---|---|
| `THREADS_GARRETTS_DEV_DESK_USER_ID` | Primary account user ID |
| `THREADS_GARRETTS_DEV_DESK_ACCESS_TOKEN` | Primary account access token |
| `THREADS_EDGE_STUDIO_USER_ID` | Secondary account user ID |
| `THREADS_EDGE_STUDIO_ACCESS_TOKEN` | Secondary account access token |
| `THREADS_SECRET_UPDATE_PAT` | Repository secret maintenance |

Only secret names are documented here.

Actual credential values must never be committed to the repository.

The publishing workflow uses the automatically provided `GITHUB_TOKEN` for committing JSON status changes.

The separate personal access token is used for updating repository secrets.

## GitHub Personal Access Token Configuration

Automatic Threads token persistence requires permission to update GitHub Actions repository secrets.

Create a fine-grained personal access token:

https://github.com/settings/personal-access-tokens

Recommended configuration:

| Setting | Recommended Value |
|---|---|
| Token name | Threads Scheduler Secret Updater |
| Repository access | Only selected repositories |
| Selected repository | Your scheduler repository |
| Secrets permission | Read and write |
| Metadata permission | Read-only |
| Expiration | Finite expiration appropriate to your maintenance schedule |

Additional repository permissions are not required for the intended secret maintenance operation.

Save the generated token as:

```text
THREADS_SECRET_UPDATE_PAT
```

The token should be restricted to the scheduler repository.

Record its expiration date privately and replace it before expiration.

The GitHub personal access token is not automatically renewed by this project.

## Content Scheduling

Scheduled content is stored in JSON files within the `posts/` directory.

Files may be organized by account, month, campaign, content series, or another preferred structure.

Example:

```text
posts/
├── garretts-dev-desk/
│   ├── 2026_12.json
│   └── 2027_01.json
└── edge-studio/
    ├── 2026_12.json
    └── 2027_01.json
```

Each JSON file must contain an array of post objects.

### Basic Text Post

```json
[
  {
    "id": "example-text-001",
    "account": "garretts_dev_desk",
    "theme": "example_theme",
    "series": "example_series",
    "scheduled_at": "2027-01-05T09:15:00-05:00",
    "posts": [
      "This is an example scheduled Threads post."
    ],
    "media": [],
    "alt": [],
    "status": "queued"
  }
]
```

### JSON Field Reference

| Field | Required | Description |
|---|---|---|
| `id` | Yes | Unique content identifier |
| `account` | Yes | Configured account identifier |
| `theme` | No | Content theme or topic |
| `series` | No | Content series identifier |
| `scheduled_at` | Yes | ISO 8601 scheduled timestamp |
| `posts` | Yes | Array of text segments |
| `media` | No | Array of media items |
| `alt` | No | Legacy media accessibility descriptions |
| `status` | Yes | Current publication status |

The `theme` and `series` fields are organizational metadata.

They are not published to Threads.

Use unique post IDs to simplify content management and troubleshooting. The scheduler does not currently enforce global ID uniqueness across all JSON files.

## Text Formatting

Each text segment must contain no more than 500 characters according to the scheduler's current validation rules.

Line breaks can be included using escaped newline characters:

```json
{
  "posts": [
    "This is the first paragraph.\n\nThis is the second paragraph."
  ]
}
```

The resulting Threads post will contain a blank line between paragraphs.

### Multiple Text Segments

```json
{
  "posts": [
    "First text segment.",
    "Second text segment.",
    "Third text segment."
  ],
  "media": [],
  "alt": []
}
```

In the current implementation, multiple text segments are published as separate Threads posts.

They are not automatically connected as replies.

Media-containing entries currently support a maximum of one text segment.

## Media Publishing

Media files can be stored directly within the repository.

Example:

```text
media/
└── garretts_dev_desk/
    └── example-series/
        ├── cover.png
        ├── slide-02.png
        └── demo.mp4
```

The scheduler converts repository-relative media paths into publicly accessible GitHub raw content URLs.

Because the Threads API retrieves media remotely, repository-hosted media must be publicly accessible.

Private or authentication-protected media URLs are not supported by the current implementation.

### Single Image

```json
[
  {
    "id": "example-image-001",
    "account": "garretts_dev_desk",
    "theme": "example_theme",
    "series": "example_series",
    "scheduled_at": "2027-01-05T09:15:00-05:00",
    "posts": [
      "An example post containing an image."
    ],
    "media": [
      {
        "type": "image",
        "path": "media/garretts_dev_desk/example-series/cover.png",
        "alt": "Description of the example image."
      }
    ],
    "alt": [],
    "status": "queued"
  }
]
```

### Image Carousel

```json
{
  "media": [
    {
      "type": "image",
      "path": "media/garretts_dev_desk/example-series/cover.png",
      "alt": "Carousel cover image."
    },
    {
      "type": "image",
      "path": "media/garretts_dev_desk/example-series/slide-02.png",
      "alt": "Second carousel image."
    }
  ],
  "alt": []
}
```

The scheduler currently permits up to 10 media items per entry.

This is an application-level limit and does not necessarily represent the maximum supported by the Threads platform.

### Video

```json
{
  "media": [
    {
      "type": "video",
      "path": "media/garretts_dev_desk/example-series/demo.mp4"
    }
  ],
  "alt": []
}
```

Video files must comply with the current Threads API media requirements.

### External Media URL

```json
{
  "media": [
    {
      "type": "image",
      "url": "https://example.com/image.png",
      "alt": "Description of the externally hosted image."
    }
  ],
  "alt": []
}
```

External media URLs must use HTTPS and be accessible to the Threads API.

### Legacy Media Format

The scheduler also supports older image path arrays:

```json
{
  "media": [
    "media/garretts_dev_desk/example-series/cover.png"
  ],
  "alt": [
    "Description of the example image."
  ]
}
```

The object-based media format is recommended for new content.

## Scheduling and Time Zones

All scheduled timestamps should use ISO 8601 formatting with an explicit timezone offset.

The scheduler uses:

```text
America/New_York
```

for its publishing window calculations.

### Eastern Standard Time

During standard time, use:

```text
-05:00
```

Example:

```json
"scheduled_at": "2027-01-05T09:15:00-05:00"
```

### Eastern Daylight Time

During daylight saving time, use:

```text
-04:00
```

Example:

```json
"scheduled_at": "2027-07-05T09:15:00-04:00"
```

The workflow and JavaScript publishing windows account for daylight saving time automatically.

However, the timestamp supplied in the JSON file must still contain the correct offset.

An incorrect offset represents a different scheduled instant and will not be automatically corrected.

## Publishing Schedule

The default publishing schedule is optimized around morning and afternoon content distribution.

### Eastern Publishing Windows

| Window | Allowed Publishing Time |
|---|---|
| Morning | 9:17 AM – 9:59 AM |
| Midday backup | 12:07 PM – 12:59 PM |
| Afternoon | 3:02 PM – 3:59 PM |
| Evening backup | 6:07 PM – 6:59 PM |

The GitHub Actions workflow uses UTC cron expressions covering both Eastern Standard Time and Eastern Daylight Time.

Runtime checks determine whether execution falls within an allowed Eastern publishing window.

### Default Cron Configuration

```yaml
schedule:
  - cron: "17-57/5 13,14 * * *"
  - cron: "2-57/5 19,20 * * *"
  - cron: "7 16,17 * * *"
  - cron: "7 22,23 * * *"
```

The primary morning and afternoon windows contain multiple scheduled checks to improve the likelihood of timely execution.

The midday and evening checks provide additional opportunities to process eligible content or identify missed posts.

GitHub Actions does not guarantee exact scheduled execution times.

### Changing Publishing Windows

Publishing windows are enforced in two locations:

```text
.github/workflows/threads-scheduler.yml
scripts/post_due_threads.mjs
```

When changing the publishing schedule, update both files to maintain consistency.

## Maximum Posting Delay

The scheduler defaults to a maximum acceptable posting delay of 60 minutes.

For example:

| Scheduled Time | Execution Time | Result |
|---|---|---|
| 9:15 AM | 9:22 AM | Eligible to publish |
| 9:15 AM | 9:47 AM | Eligible to publish |
| 9:15 AM | 12:07 PM | Marked as missed |
| 3:30 PM | 3:42 PM | Eligible to publish |
| 3:30 PM | 6:07 PM | Marked as missed |

Publication also requires an allowed publishing window, valid credentials, and successful API processing.

This safeguard prevents old content from accumulating and being published unexpectedly during a later workflow execution.

## Scheduler Configuration

The following environment variables can be configured in the publishing workflow.

| Variable | Default | Description |
|---|---|---|
| `MAX_LATENESS_MINUTES` | `60` | Maximum acceptable publication delay |
| `DRY_RUN` | `false` | Preview without publishing |
| `ALLOW_LATE_POSTS` | `false` | Permit overdue content during manual execution |

Example:

```yaml
env:
  MAX_LATENESS_MINUTES: "60"
  DRY_RUN: "false"
  ALLOW_LATE_POSTS: "false"
```

Manual workflow executions bypass the normal publishing window restrictions.

The maximum lateness threshold remains active unless `ALLOW_LATE_POSTS` is explicitly enabled.

Enabling late publication may cause multiple overdue queued entries to publish during the same execution.

Review queued content before using this option.

## Publication Statuses

Each JSON entry contains a publication status.

| Status | Description |
|---|---|
| `queued` | Waiting for eligible publication |
| `publishing` | Publication is in progress |
| `posted` | All intended segments published |
| `missed` | Maximum acceptable delay exceeded |
| `error` | Validation or publication failure |
| `partial` | Some segments published successfully |
| `uncertain` | Publication outcome requires verification |

Only entries marked `queued` are automatically selected for new publication attempts.

Interrupted `publishing` entries are marked as uncertain when encountered by a subsequent eligible execution.

### Successful Publication

A successfully published entry may contain additional metadata:

```json
{
  "status": "posted",
  "posted_at": "2027-01-05T14:22:00.000Z",
  "posted_account": "garretts_dev_desk",
  "threads_posts": [
    {
      "index": 0,
      "text": "Example published content.",
      "threads_creation_id": "EXAMPLE_CONTAINER_ID",
      "threads_post_id": "EXAMPLE_POST_ID",
      "posted_at": "2027-01-05T14:22:00.000Z"
    }
  ]
}
```

The original content remains in the JSON file.

Publication metadata provides an operational record of successful publishing.

### Missed Publication

```json
{
  "status": "missed",
  "missed_at": "2027-01-05T17:07:00.000Z",
  "missed_reason": "Exceeded 60-minute posting limit."
}
```

To reschedule a missed post:

1. Assign a new future `scheduled_at` timestamp.
2. Change the status to `queued`.
3. Remove outdated missed-post metadata if desired.
4. Commit the updated JSON file.

### Failed or Uncertain Publication

Do not immediately requeue entries marked `error`, `partial`, `publishing`, or `uncertain`.

First:

1. Review the GitHub Actions execution logs.
2. Check the corresponding Threads account.
3. Determine whether any content was published.
4. Review saved publication and container IDs.
5. Identify which segments, if any, still need publishing.

For partial publications, create a new queued entry containing only the remaining unpublished content.

For uncertain publications, verify the actual platform state before retrying.

The scheduler intentionally avoids automatic retries of ambiguous publication attempts.

## Dry-Run Testing

Dry-run mode allows scheduled content to be inspected without publishing to Threads or modifying JSON files.

From the local repository:

```bash
npm run post:dry-run
```

For repository-hosted media, provide the repository name:

```bash
GITHUB_REPOSITORY="YOUR_USERNAME/threads-scheduler" \
npm run post:dry-run
```

If GitHub CLI is installed and authenticated:

```bash
GITHUB_REPOSITORY="$(gh repo view --json nameWithOwner --jq .nameWithOwner)" \
npm run post:dry-run
```

Dry-run mode can help validate:

- JSON structure
- Account identifiers
- Scheduled timestamps
- Text length
- Media paths
- Media types
- Posting eligibility
- Maximum lateness rules

Dry-run mode does not verify live Threads credentials, remote media availability, API permissions, or actual publication behavior.

The npm dry-run command simulates manual workflow execution, so it does not test scheduled publishing window restrictions.

## Threads Authentication

The Threads API requires an authorized access token for each account.

Long-lived Threads access tokens generally have a validity period of approximately 60 days.

The project separates initial authentication from ongoing token renewal.

Initial authentication is performed locally.

Routine token renewal is performed automatically through GitHub Actions.

### Meta Developer Configuration

Visit:

https://developers.facebook.com/apps/

Create or select a Meta application configured for the Threads API.

The application must be configured with the appropriate OAuth redirect URI and permissions.

The publishing implementation requires the following permissions:

```text
threads_basic
threads_content_publish
```

Meta application roles, app review, access levels, and account authorization requirements may vary depending on the deployment configuration.

Consult the current Threads API documentation when configuring a new application.

## Generate New Access Tokens

Use this process when:

- Configuring a new account
- Recovering an expired access token
- Recovering revoked authorization
- Replacing invalid credentials

Routine weekly renewal does not require this process.

### Step 1: Authorize the Threads Account

Construct an authorization URL using the application's registered configuration.

```text
https://threads.com/oauth/authorize
  ?client_id=YOUR_APP_ID
  &redirect_uri=YOUR_ENCODED_REDIRECT_URI
  &scope=threads_basic%2Cthreads_content_publish
  &response_type=code
```

Combine the URL into a single line before opening it.

Ensure that the redirect URI exactly matches the value registered in the Meta developer application.

For a production OAuth application, implement and validate a random OAuth state parameter to protect against authorization request substitution.

This repository uses a manual, local authorization recovery process rather than hosting an OAuth callback application.

Sign into the intended Threads account and authorize the requested permissions.

Copy the resulting redirect URL or authorization code.

Authorization codes are short-lived and generally single-use.

### Step 2: Run the Local Authentication Utility

The following commands are intended for macOS Zsh.

Navigate to the local repository and execute:

```bash
unset THREADS_SHORT_LIVED_TOKEN

read "THREADS_APP_ID?Enter your Threads App ID: "

read -s "THREADS_APP_SECRET?Enter your Threads App Secret: "
echo

read "THREADS_REDIRECT_URI?Enter your registered redirect URI: "

read -s "THREADS_AUTH_CODE?Paste the OAuth redirect URL or code: "
echo

export THREADS_APP_ID
export THREADS_APP_SECRET
export THREADS_REDIRECT_URI
export THREADS_AUTH_CODE

npm run tokens:get
```

The authentication utility will:

1. Exchange the authorization code for a short-lived token.
2. Exchange the short-lived token for a long-lived token.
3. Verify the authorized Threads account.
4. Display the account username and user ID.
5. Report estimated token expiration.
6. Ask for confirmation before displaying the access token.

### Step 3: Verify the Account

Confirm that the displayed Threads username matches the intended account.

Do not store a token under the wrong account's GitHub secret.

### Step 4: Update GitHub Secrets

Copy the generated long-lived access token into the corresponding repository secret.

| Account | Access Token Secret |
|---|---|
| Garrett's Dev Desk | `THREADS_GARRETTS_DEV_DESK_ACCESS_TOKEN` |
| Edge Studio | `THREADS_EDGE_STUDIO_ACCESS_TOKEN` |

For initial setup, also configure the corresponding account user ID secret.

Repeat the authorization process for each account.

### Step 5: Clean Up Local Credentials

After completing authentication:

```bash
unset THREADS_APP_ID
unset THREADS_APP_SECRET
unset THREADS_REDIRECT_URI
unset THREADS_AUTH_CODE
unset THREADS_SHORT_LIVED_TOKEN

clear
```

Close the terminal session afterward.

Clearing the terminal does not necessarily erase terminal scrollback.

Never include revealed credentials in screenshots, screen recordings, logs, or public documentation.

## Automatic Token Renewal

The token renewal workflow runs every Sunday.

Default schedule:

```yaml
schedule:
  - cron: "17 10 * * 0"
```

Equivalent Eastern execution times:

| Season | Approximate Scheduled Time |
|---|---|
| EST | Sunday, 5:17 AM |
| EDT | Sunday, 6:17 AM |

Actual execution times depend on GitHub Actions scheduling.

The weekly cadence provides a substantial buffer before normal long-lived access token expiration.

### Renewal Process

The renewal script:

1. Verifies access to repository secrets.
2. Reads the existing Threads access tokens.
3. Requests renewal from the Threads API.
4. Receives renewed credentials.
5. Securely updates the corresponding GitHub repository secrets.
6. Reports estimated expiration information.
7. Processes the remaining account independently.
8. Returns a failure status if any account renewal fails.

Renewed access tokens are passed to GitHub CLI through standard input rather than command-line arguments.

### Renewal Requirements

Threads long-lived access tokens generally must:

- Remain valid and unexpired.
- Meet Meta's minimum token age requirements.
- Retain the required permissions.

Newly generated long-lived tokens generally need to be at least 24 hours old before they can be refreshed.

Expired or revoked tokens may require manual reauthorization.

## Manual Workflow Execution

Both workflows support manual execution.

Navigate to:

```text
GitHub repository
  → Actions
    → Select workflow
      → Run workflow
```

### Threads Scheduler

Use manual execution to:

- Test publishing after configuration changes.
- Process intentionally queued content.
- Verify updated account credentials.
- Investigate scheduling behavior.

Review all eligible queued content before manually running the publishing workflow.

Manual execution bypasses normal publishing window restrictions.

### Refresh Threads Tokens

Use manual execution to:

- Test automatic credential renewal.
- Verify GitHub personal access token permissions.
- Confirm renewed credentials are saved.
- Investigate authentication problems.

Do not attempt to refresh newly generated access tokens before they meet Meta's minimum age requirements.

## Monitoring and Maintenance

### Routine Maintenance

| Frequency | Task |
|---|---|
| Weekly | Prepare and commit scheduled content |
| Weekly | Review publishing workflow results |
| Weekly | Confirm token renewal workflow success |
| Monthly | Review missed and failed publications |
| Periodically | Review dependency security findings |
| Periodically | Review GitHub Actions and Threads API changes |
| Before PAT expiration | Replace the secret updater PAT |

### Workflow Logs

GitHub Actions logs include operational information such as:

- Trigger type
- Scheduled cron expression
- Repository branch
- UTC execution time
- Eastern execution time
- Publishing window eligibility
- Account routing
- Publication results
- Missed-post counts
- Error counts
- Estimated token expiration

Workflow logs must not contain access token values, application secrets, or personal access token values.

### GitHub Actions Notifications

Enable appropriate GitHub Actions failure notifications to receive alerts when publishing or token renewal workflows fail.

Review failed executions rather than relying solely on automatic retries.

## Troubleshooting

### Scheduled Workflow Runs Late

GitHub Actions scheduled workflows are best-effort.

Execution may be delayed due to platform load, scheduling behavior, or runner availability.

Review:

- Workflow trigger information
- UTC execution time
- Eastern execution time
- Publishing window checks
- Maximum lateness configuration

The scheduler intentionally skips publication outside configured windows.

Posts exceeding the maximum lateness threshold are marked as missed when processed.

### Scheduled Workflow Does Not Run

Check:

- GitHub Actions is enabled.
- The workflow exists on the default branch.
- The scheduled workflow has not been disabled.
- The cron expressions are valid.
- The repository remains eligible for scheduled workflow execution.

GitHub may disable scheduled workflows in inactive public repositories.

Manually re-enable the workflow if necessary.

### OAuth Error Code 190

Example:

```text
Threads access token is expired, invalid, or revoked.
```

Possible causes include:

- Expired access token
- Revoked authorization
- Account security changes
- Incorrect account credentials

Recovery:

1. Identify the affected account.
2. Generate a new long-lived access token locally.
3. Update the matching GitHub repository secret.
4. Verify the account identity.
5. Review failed publication entries.
6. Test publishing with an intended queued post.

An expired token generally cannot be recovered through the normal refresh endpoint.

### Token Renewal Fails

Check:

- Existing Threads access tokens remain valid.
- Tokens meet Meta's minimum age requirements.
- The GitHub secret updater PAT has not expired.
- The PAT has repository Secrets read and write permissions.
- The PAT is authorized for the correct repository.
- GitHub CLI is available.
- The required repository secrets exist.

If Meta renewal succeeds but GitHub secret persistence fails, verify the affected credentials before attempting additional renewal operations.

Manual reauthorization may be required if the renewed credential cannot be recovered.

### Media File Not Found

Check:

- The file exists in the repository.
- The JSON path is relative to the repository root.
- The file name matches exactly.
- Capitalization is correct.
- The media file has been committed to the publishing branch.

Example:

```text
media/garretts_dev_desk/example-series/cover.png
```

### Media Publication Fails

Check:

- The media URL is publicly accessible.
- The media type is supported.
- The file complies with Threads API requirements.
- The file size and dimensions are supported.
- The media container has had sufficient processing time.

The current implementation uses fixed media processing waits.

Larger videos may require additional processing time.

### Invalid Scheduled Timestamp

Ensure the timestamp uses ISO 8601 formatting and includes an explicit timezone offset.

Correct:

```text
2027-01-05T09:15:00-05:00
```

Incorrect:

```text
January 5 at 9:15 AM
```

Also verify that the selected offset corresponds to the intended Eastern time.

### Post Remains Queued

Possible explanations include:

- The scheduled time has not arrived.
- The publishing window has closed.
- The workflow has not executed.
- The workflow was delayed or skipped.
- The post has not yet been processed.

Review the most recent scheduler execution logs.

### Duplicate or Partial Publication

Check the Threads account before retrying.

Review:

- `threads_posts`
- `pending_publication`
- `publishing_started_at`
- `posted_at`
- `status`

The scheduler saves publication progress locally throughout execution.

However, an interrupted runner or failed Git commit may prevent those changes from reaching the repository.

Exactly-once publication is not guaranteed.

## Security

This repository is designed to be publicly accessible without exposing authentication credentials.

### Credential Handling

Never commit:

- Threads access tokens
- Threads application secrets
- OAuth authorization codes
- GitHub personal access tokens
- Private environment files
- Credential-containing logs
- Screenshots containing credentials

Use GitHub Actions Secrets for automated workflows.

Use interactive local environment variables for manual authentication.

### Public Content Visibility

Because this repository is public, the following information may be visible before publication:

- Scheduled post content
- Images and videos
- Publication timestamps
- Account routing identifiers
- Publication metadata
- GitHub Actions logs
- Historical Git commits

Do not store confidential, embargoed, customer-specific, or otherwise sensitive content in a public scheduler repository.

Removing a file from the current repository does not necessarily remove it from Git history.

### Repository Permissions

Use least-privilege permissions for GitHub Actions and personal access tokens.

The publishing workflow requires repository contents write access to commit publication status updates.

The token renewal workflow uses a separately scoped credential for repository secret updates.

Restrict access to workflow modification and the default branch.

Review third-party GitHub Actions before use and consider pinning actions to verified commit SHAs for stronger supply-chain protection.

### Recommended .gitignore

```gitignore
node_modules/

.env
.env.*
!.env.example

*.log
npm-debug.log*

*.tmp

.DS_Store

.vscode/
.idea/

coverage/
```

The following should remain tracked:

```text
package-lock.json
posts/
media/
scripts/
.github/workflows/
```

### Credential Exposure

If a credential is accidentally exposed:

1. Revoke or invalidate the credential immediately.
2. Generate a replacement.
3. Update the corresponding repository secret.
4. Review workflow logs and Git history.
5. Remove exposed material where possible.
6. Investigate unauthorized usage.

Deleting a credential from the latest commit alone is insufficient.

## Compatibility With Other Content Schedulers

The JSON content structure is designed to be reusable across compatible social media scheduling systems.

The project shares a similar content model with a separate Bluesky scheduler.

Shared fields include:

```text
id
account
theme
series
scheduled_at
posts
media
alt
status
```

Platform-specific publishing scripts handle differences in character limits, media support, authentication, and publication behavior.

For cross-platform scheduling, copy the original queued JSON content into each scheduler repository.

Each repository maintains its own publication status independently.

Do not copy an already-posted JSON entry into another scheduler without resetting and reviewing its publication state.

Media support and text segmentation behavior differ between platforms.

## Design Principles

### Minimal Infrastructure

The project avoids dedicated servers, databases, and unnecessary third-party scheduling services.

### File-Based Configuration

Scheduled content remains human-readable, portable, and version-controlled.

### Separation of Responsibilities

Publishing, credential renewal, and manual authentication are handled by separate utilities.

### Conservative Failure Recovery

Ambiguous publication attempts require manual verification rather than automatic retries.

### Secure Authentication

Credentials are stored outside source control and accessed only when required.

### Maintainability

The project uses native Node.js functionality wherever practical and minimizes external dependencies.

### Portability

The content format can be adapted for other accounts, platforms, and scheduling workflows.

## Known Limitations

- GitHub Actions does not guarantee exact execution times.
- Scheduled workflows may be delayed or skipped.
- Missed posts require manual rescheduling.
- Multiple text segments are published independently rather than as connected replies.
- Media processing uses fixed waiting periods.
- Public repositories expose scheduled content before publication.
- The scheduler does not automatically correct incorrect timezone offsets.
- Duplicate publication prevention is not absolute.
- Runner interruptions may prevent publication metadata from being committed.
- GitHub personal access tokens require periodic manual replacement.
- Meta may invalidate access tokens before their expected expiration.
- Platform API requirements and limits may change.
- The scheduler does not currently enforce global uniqueness of post IDs.
- Dry-run validation does not replace live API integration testing.

The project is intended for lightweight personal and small-scale content automation rather than guaranteed real-time or enterprise-scale publishing.

## Potential Future Enhancements

Possible future improvements include:

- Threads reply-chain publishing
- Automatic text segmentation
- Media container readiness polling
- Configurable publishing windows
- Improved duplicate detection
- Publication reconciliation
- Content queue validation
- Account configuration files
- Automated token expiration alerts
- GitHub personal access token expiration reminders
- Publication analytics
- Shared cross-platform content repositories
- External scheduling triggers
- Automated integration tests
- Optional private media hosting

These enhancements are not required for the current core scheduling functionality.

## Version History

### Version 2.0.0

Reliability and authentication maintenance improvements.

- Added Eastern time publishing safeguards.
- Added configurable maximum posting delay.
- Added missed-post handling.
- Added publication progress tracking.
- Added partial and uncertain publication statuses.
- Improved individual post error isolation.
- Added atomic local JSON updates.
- Added dry-run support.
- Added JavaScript syntax validation.
- Added automatic GitHub secret persistence.
- Added independent account token renewal.
- Improved local authentication utility.
- Added account identity verification.
- Added token expiration reporting.
- Updated runtime configuration to Node.js 24.
- Added project documentation.

### Version 1.0.0

Initial multi-account Threads scheduler.

- GitHub Actions publishing workflows
- JSON-based content scheduling
- Multi-account authentication
- Text and media publishing
- Carousel support
- Repository-hosted media
- Publication status updates
- Manual token generation
- Token refresh workflow

## Project Background

Threads Scheduler was developed as part of Garrett's Dev Desk, an independent development initiative focused on practical software utilities, workflow automation, and thoughtful digital tools.

The project originated from a desire to reduce repetitive content distribution tasks while maintaining direct control over content, scheduling, infrastructure, and authentication.

It also serves as a practical exploration of:

- API integration
- Workflow automation
- Continuous integration and deployment
- Secure credential management
- Structured data validation
- Serverless execution
- Operational reliability
- Failure recovery
- Developer documentation

The emphasis is on building a maintainable solution to a real operational need without introducing unnecessary infrastructure complexity.

## About Garrett's Dev Desk

Garrett's Dev Desk is an independent collection of practical software tools, experiments, and resources designed to make everyday work a little clearer and easier to manage.

Website:

https://garrettsdevdesk.com

## Resources

- [Meta Threads API Documentation](https://developers.facebook.com/docs/threads/)
- [Meta Developer Applications](https://developers.facebook.com/apps/)
- [GitHub Actions Documentation](https://docs.github.com/en/actions)
- [GitHub Actions Secrets](https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions)
- [GitHub Fine-Grained Personal Access Tokens](https://github.com/settings/personal-access-tokens)
- [GitHub CLI Documentation](https://cli.github.com/manual/)
- [Node.js Documentation](https://nodejs.org/docs/latest/api/)
- [npm Documentation](https://docs.npmjs.com/)

## License

Copyright © Garrett's Dev Desk.

No open-source license is currently specified.

Public visibility of this repository does not constitute permission to redistribute, modify, or commercially reuse the project beyond rights otherwise granted by applicable law or platform terms.

## Disclaimer

This project is an independent utility and is not affiliated with, endorsed by, or sponsored by Meta, Threads, or GitHub.

Users are responsible for complying with applicable platform terms, API requirements, content policies, and credential security practices.

The software is provided without guarantees of availability, publication timing, or successful content delivery.
