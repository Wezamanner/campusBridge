# CampusBridge Pre-Presentation Audit

This is a read-only inspection of `/Users/fuad.s/App/campusBridge` conducted before the Brolf Tech presentation. All findings are grounded in specific file locations.

---

## Summary

The project is in solid shape overall. Authentication is correctly gated, role-based routing works, all four reviewer account emails exist, and the production build is clean of app-originated console.log statements. The main issues are a cluster of hardcoded fake statistics on the Student dashboard and Coordinator dashboard, one user-visible "Phase 6–9" string in the instructor at-risk page, two dead navigation links (Settings, Help) that every role sees, and a git-tracked `seedUsers.js` that contains plaintext demo passwords. None of these will crash a demo, but several will draw attention from a sharp reviewer.

**Watch for:** The Student Dashboard's four stat cards show hardcoded numbers (Projects: 12, Tasks: 48, Study Hours: 120h, Achievements: 5) that contradict whatever data the reviewer account actually has. The student's "Recent Activity" widget contains content tied to a specific individual (Surah Ad-Dukhan, Hydraulics II). Both are visible immediately after login — before clicking anything.

---

## High-level view

The five hardcoded fake-data problems are concentrated in `StudentDashboard.jsx` and `CoordinatorDashboard.jsx`. The student dashboard's four stat cards and three dashboard widgets (Recent Activity, Upcoming Tasks, Weekly Activity chart, Learning Progress ring, Projects widget) all render static content rather than live API data. The coordinator's "Active Courses: 12" and "Open Internships: 15" stat cards are similarly hardcoded. These numbers will visibly mismatch any data the reviewer account has, and the recent-activity and tasks widgets contain culturally specific personal content (Islamic study notes, specific course names) that reads as an individual developer's test data, not a demo account.

The dead "Settings" and "Help & Support" links in the sidebar footer affect every role. Both are in `COMMON_NAVIGATION` in `navigationConfig.js`, both render as `NavLink` components, and neither has a corresponding route in `App.jsx`. Clicking either link navigates to `*`, which falls through to `LandingPage`. An authenticated user clicking "Settings" will suddenly see the public landing page — an obvious presentation failure.

The `server/src/utils/seedUsers.js` file is committed to git and contains five plaintext demo passwords (`StudentPass123!`, `InstructorPass123!`, `CoordinatorPass123!`, `AdminPass123!`). These are bcrypt-hashed before database insertion (the pre-save hook handles that), so the credentials themselves aren't a live security issue, but the file is public in the repository. The separate `seedReviewerAccounts.js` is correctly written — it generates passwords at runtime via `crypto.randomBytes` and is currently **untracked** (shows as untracked in `git status`), so it won't be in the pushed repo.

The instructor at-risk page renders a user-facing empty-state message containing "Phase 6–9", which is internal development jargon the client should not see. This is line 299 of `AtRiskMonitoringPage.jsx`. The hardcoded badge counts in the sidebar navigation (`Grading Queue: 5`, `Applications: 4`) are static numbers in `navigationConfig.js` that are never updated from API data — a reviewer will see these counts whether or not any grading or applications exist.

The JWT fallback secret (`supersecret_campusbridge_jwt_dev_key_2026`) is committed in `server/src/config/env.js`. This is benign only if `JWT_SECRET` is correctly set in the production environment. If a `.env` is missing on Render/deploy, the application will silently use the known fallback, making all tokens forgeable.

---

<details>
<summary>Issues (13)</summary>

1. **Student dashboard stat cards are hardcoded** — `StudentDashboard.jsx` renders Projects: 12, Tasks: 48, Study Hours: 120h, Achievements: 5 as static strings. Replace with API calls or remove until data is wired.

2. **Student dashboard widgets contain personal content** — `RecentActivityWidget.jsx` lists "Studied: Surah Ad-Dukhan", `UpcomingTasksWidget.jsx` lists "Finish Hydraulics II Exam Prep" and "Muraja'a 2 Juz", `ProjectsWidget.jsx` shows "Rihla Ventures Bootcamp System". These are developer-specific data points that will appear for the reviewer account. Replace with generic demo content or wire to real API data.

3. **LearningProgressWidget uses static default props** — `LearningProgressWidget.jsx` defaults to `overallPercent=70` and four hardcoded course bars ("Quran & Islamic Studies 90%", "Programming 70%", etc.). The `StudentDashboard` renders it with no props, so these defaults always render.

4. **WeeklyActivityWidget uses static hours array** — `WeeklyActivityWidget.jsx` defaults to `hours=[2,6,4,8,12,5,3]` and is called with no props from `StudentDashboard`, rendering a fake activity chart.

5. **Coordinator stat cards hardcoded** — `CoordinatorDashboard.jsx` line 517: "Active Courses: 12" and "Open Internships: 15" are static strings. If the reviewer account has 0 active courses or any other count, these will be visibly wrong.

6. **Sidebar "Settings" and "Help & Support" links are dead** — `navigationConfig.js` includes `/settings` and `/help` in `COMMON_NAVIGATION`. Neither route exists in `App.jsx`. Clicking either one navigates an authenticated user to `LandingPage` via the `*` wildcard route. Remove from nav or add placeholder routes.

7. **User-visible "Phase 6–9" text in at-risk page** — `AtRiskMonitoringPage.jsx` line 299: `'Some indicators may show "No Data" if Phase 6–9 are not yet active.'` This text is rendered to users when no at-risk students are found. Replace with a plain explanation.

8. **Hardcoded sidebar badge counts** — `navigationConfig.js` has `badge: 5` on Grading Queue and `badge: 4` on Applications. These numbers never update. Either wire them to live unread counts or remove the badges.

9. **`seedUsers.js` committed with plaintext passwords** — `server/src/utils/seedUsers.js` is git-tracked and contains `StudentPass123!`, `InstructorPass123!`, `CoordinatorPass123!`, `AdminPass123!`. The passwords are hashed before DB insertion, but they are plaintext in the repository. Remove from git history or replace with `crypto.randomBytes` like `seedReviewerAccounts.js` already does.

10. **Phase test files committed to git** — All files under `server/src/tests/` (`phase13.test.js`, `phase14-unified.test.js`, `phase15-critical-journeys.cjs`, etc.) and `server/src/utils/test*.js` are tracked in git. These expose development phase naming and internal test passwords (`SecurePass123!`, `TestPass123!`). Move to `.gitignore` before the repo is shared publicly.

11. **JWT fallback secret in git** — `server/src/config/env.js` line 8 has `|| 'supersecret_campusbridge_jwt_dev_key_2026'`. If the production `JWT_SECRET` env var is not set, all tokens can be forged with this known secret. Confirm production env has this set; consider removing the fallback.

12. **QuickLinksWidget "Settings" links to dead route** — `QuickLinksWidget.jsx` has a "Settings" quick link pointing to `/settings`, which also has no route. Any student clicking it hits the landing page.

13. **`ann.content` on landing page always renders nothing** — `LandingPage.jsx` line 410 renders `{ann.content && ...}`. The `GET /api/v1/public/announcements` endpoint normalises to `{ title, publishedAt, priority }` and does not include a `content` field, so the body text of announcements is silently invisible on the public page. Announcement messages are truncated to title-only.

</details>

---

<details>
<summary>Details</summary>

## Student dashboard: static demo data masquerading as live data

The student dashboard is the first screen a reviewer sees after login, and its four stat cards and five widgets are entirely static. The stat cards in `StudentDashboard.jsx` use string literals (`value="12"`, `value="48"`, `value="120h"`, `value="5"`) — confirmed. None of them call an API; there is no `useEffect` or service import in `StudentDashboard.jsx`.

The widgets compound this. `RecentActivityWidget.jsx` has a hardcoded `ACTIVITIES` array including "Studied: Surah Ad-Dukhan" and "Completed: Hydraulics II Practice". `UpcomingTasksWidget.jsx` has an `INITIAL_TASKS` array including "Finish Hydraulics II Exam Prep" and "Muraja'a 2 Juz". `ProjectsWidget.jsx` renders a single hardcoded card: "Rihla Ventures Bootcamp System" with tech stack "React, Node.js, MongoDB, Tailwind". None of these are connected to the actual student's data. `LearningProgressWidget.jsx` and `WeeklyActivityWidget.jsx` both render from default prop values that are never overridden by `StudentDashboard`.

Contrast this with the instructor dashboard, which does connect to APIs (`totalAssigned`, `pendingSubmissionsCount`, `totalEnrolled`, `atRiskCount` all come from live service calls), and the admin dashboard, which correctly derives "Total Accounts" and "Staff Members" from paginated API responses. The student dashboard was not updated to match.

The culturally specific content (Islamic studies references, "Hydraulics II", "Muraja'a") is not generic enough for a client demo. It reads as a developer's personal data left in the codebase, not a demonstration of the platform's capabilities.

## Coordinator dashboard: two hardcoded stat cards

`CoordinatorDashboard.jsx` line 517: `value="12"` for "Active Courses" and line 533: `value="15"` for "Open Internships". The coordinator dashboard does correctly compute "Partner Organizations" and "Reports" stat cards from live data — the `organizations` state is fetched and filtered. Only the two course/internship cards are static. If the reviewer account has no courses or a different internship count, the mismatch is immediately visible.

## Dead navigation links

`navigationConfig.js` exports `COMMON_NAVIGATION` with two items: `/settings` and `/help`. `Sidebar.jsx` renders all entries in `COMMON_NAVIGATION` via `NavLink`. Neither `/settings` nor `/help` has a Route entry in `App.jsx`. The `*` wildcard at the bottom of `App.jsx` renders `<LandingPage />`, so any authenticated user clicking these links is silently dumped onto the public landing page while still authenticated. The landing page has a "Dashboard" button that will redirect them back, but the experience is confusing and obviously broken.

The student `QuickLinksWidget.jsx` has the same issue: a "Settings" link to `/settings`.

## "Phase 6–9" in a rendered empty state

`AtRiskMonitoringPage.jsx` line 299 is inside a JSX ternary that renders when no at-risk students are found. The string reads: `'Some indicators may show "No Data" if Phase 6–9 are not yet active.'` This is rendered as visible paragraph text to any instructor whose courses have no flagged students. It is the first thing the reviewer account instructor will see on the at-risk page if no students are flagged.

## Sidebar badge counts are static

`navigationConfig.js` has `badge: 5` on the instructor's "Grading Queue" link and `badge: 4` on the coordinator's "Applications" link. `Sidebar.jsx` renders `{item.badge}` directly when the value is non-null. These badges never change regardless of actual grading queue or application state. This is confirmed — there is no unread-count API call in the sidebar.

## Credentials in git-tracked files

`server/src/utils/seedUsers.js` is tracked in git (`git ls-files` confirms it). It contains five `passwordHash` fields with plaintext values: `StudentPass123!`, `InstructorPass123!`, `CoordinatorPass123!`, `AdminPass123!`. The name `passwordHash` is a misnomer — these are plaintext strings passed to the User model, which runs them through bcrypt in its pre-save hook. The passwords are never stored plaintext in the database. However, they are in the repository.

The test files under `server/src/tests/` are also git-tracked and contain `SecurePass123!`, `TestPass123!`, `InstructorPass123!`, and similar. These are test harness credentials, but they reveal the password policy (mixed case, digits, special char, 8+ chars) which is not a serious threat, and they create a messy impression in a client-visible repository.

`seedReviewerAccounts.js` is correctly designed and is currently **untracked** — it does not appear in `git ls-files`. It generates passwords via `crypto.randomBytes` and never stores them in source.

## JWT fallback and production posture

`env.js` has `jwtSecret: process.env.JWT_SECRET || 'supersecret_campusbridge_jwt_dev_key_2026'`. This string is committed to git. If the Render deployment has `JWT_SECRET` set, this is harmless. If not, any user who can read the git repository could forge valid JWTs. The CORS configuration reads from `config.clientUrl` (which pulls from the `CLIENT_URL` env var), and the comment in server.js correctly identifies the production Vercel URL. This is fine as long as the env vars are set.

## Announcement body silent blank on the landing page

The public landing page renders announcements from `GET /api/v1/public/announcements`. The endpoint normalises the response to `{ _id, title, publishedAt, priority }` — it maps `message` → `title` and does not include a `content` field. The landing page renders `{ann.title}` for the heading (correct) and `{ann.content && <p>...</p>}` for the body. `ann.content` is always `undefined`, so announcement bodies always render blank. The admin creates announcements with a single 200-char `message` field. When published, only the first line of the message appears as a header; there is no body. This is a silent data loss — not a crash, but the UI implies there is a body section.

## What passes cleanly

Authentication and role-based access control are solid. `ProtectedRoute.jsx` enforces role matching on every protected route with no bypass path. Unauthenticated users are redirected to `/login` with the original location preserved. Cross-role access renders a clear "Access Restricted" page. The admin dashboard correctly derives its user stats from live API data. The instructor dashboard is fully connected to real API data. All four reviewer account emails are defined in the seeder and the credentials are generated at runtime. No `.env` files exist on disk or in git for the production project. The production build has no app-originated `console.log` statements — only React/router library internals. The `api.js` base URL handling is correct: it proxies locally and uses `VITE_API_BASE_URL` in production. The `seedReviewerAccounts.js` file is both correctly implemented and untracked.

</details>

---

## File map

<details>
<summary>Files inspected</summary>

| File | Finding |
|------|---------|
| `client/src/pages/student/StudentDashboard.jsx` | All 4 stat cards hardcoded; 5 widgets render static/personal data |
| `client/src/components/dashboard/RecentActivityWidget.jsx` | Hardcoded personal activity items (Islamic study, Hydraulics) |
| `client/src/components/dashboard/UpcomingTasksWidget.jsx` | Hardcoded personal tasks (Hydraulics II, Muraja'a 2 Juz) |
| `client/src/components/dashboard/ProjectsWidget.jsx` | Hardcoded project: "Rihla Ventures Bootcamp System" |
| `client/src/components/dashboard/LearningProgressWidget.jsx` | Default props used; course bars show developer's specific courses |
| `client/src/components/dashboard/WeeklyActivityWidget.jsx` | Default props used; hardcoded hours array |
| `client/src/pages/coordinator/CoordinatorDashboard.jsx` | "Active Courses: 12" and "Open Internships: 15" hardcoded |
| `client/src/components/navigation/navigationConfig.js` | `/settings` and `/help` dead links; `badge: 5` and `badge: 4` static |
| `client/src/components/navigation/QuickLinksWidget.jsx` | Settings link to dead route |
| `client/src/pages/instructor/AtRiskMonitoringPage.jsx` | Line 299: "Phase 6–9" in user-visible empty state text |
| `client/src/App.jsx` | No `/settings` or `/help` route; wildcard falls to LandingPage |
| `client/src/routes/ProtectedRoute.jsx` | PASS — role enforcement correct |
| `client/src/pages/public/LandingPage.jsx` | `ann.content` always blank; `ann.title` correctly maps from endpoint |
| `client/src/pages/public/LoginPage.jsx` | PASS — clean |
| `client/src/pages/public/RegisterPage.jsx` | PASS — registration gate correct |
| `client/src/services/api.js` | PASS — base URL handling correct |
| `server/src/utils/seedUsers.js` | Git-tracked; contains 4 plaintext demo passwords |
| `server/src/utils/seedReviewerAccounts.js` | PASS — untracked; crypto-generated passwords |
| `server/src/tests/phase*.js / .cjs / .sh` | Git-tracked; expose phase naming and test passwords |
| `server/src/config/env.js` | Fallback JWT secret committed; benign only if prod env var is set |
| `.gitignore` | PASS — correctly excludes `.env` files |
| `server/.env` | PASS — does not exist on disk |
| `client/dist/` | PASS — build exists; no app console.log in bundle |

</details>

---

## Category verdicts

| Category | Status | Notes |
|----------|--------|-------|
| **1. Debug artifacts / dev content** | ⚠️ WARN | "Phase 6–9" in user-visible text; phase file names in git |
| **2. Missing features** | ⚠️ WARN | /settings and /help nav links dead for all roles |
| **3. Branding & content** | ⚠️ WARN | Personal hardcoded data in Student dashboard widgets; logo consistent otherwise |
| **4. Authentication & access** | ✅ PASS | All role guards enforced; no bypass path |
| **5. Data & API** | ❌ FAIL | Student dashboard all-hardcoded; 2 Coordinator stat cards hardcoded; badge counts static; announcement body always blank |
| **6. Production readiness** | ⚠️ WARN | seedUsers.js plaintext passwords in git; JWT fallback secret in source; no .env committed |
