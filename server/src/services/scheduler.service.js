/**
 * Scheduler Service
 *
 * Phase 12.5 — CampusBridge SRS v2.0 Compliance (GAP-06)
 *
 * SRS Traceability:
 *   FR-14 (Users are notified of deadlines)
 *
 * Responsibilities:
 *   1. Initialize recurring interval scheduler for deadline notification dispatch.
 *   2. Prevent overlapping executions via mutex flag.
 *   3. Support graceful shutdown with job completion wait.
 *   4. Configurable interval via DEADLINE_CHECK_INTERVAL_MS (default: 60 minutes).
 *   5. Configurable notification window via DEADLINE_NOTIFICATION_WINDOW_HOURS (default: 24 hours).
 *
 * Architecture:
 *   - Uses Node.js built-in `setInterval` for simplicity.
 *   - Delegates domain logic to `processDeadlineNotifications` service.
 *   - Multi-instance safe via database-level duplicate prevention (compound unique index).
 *   - Each instance runs independently; duplicates prevented by MongoDB unique constraint.
 *   - For high-volume scale-out, consider Redis-backed queue (Bull, BullMQ) or external cron.
 */

import { processDeadlineNotifications } from './deadlineNotification.service.js';

// Scheduler state
let schedulerInterval = null;
let isJobRunning = false;
let shutdownRequested = false;

// Configuration with environment fallbacks
const INTERVAL_MS = parseInt(process.env.DEADLINE_CHECK_INTERVAL_MS, 10) || 60 * 60 * 1000; // Default: 60 minutes
const WINDOW_HOURS = parseInt(process.env.DEADLINE_NOTIFICATION_WINDOW_HOURS, 10) || 24; // Default: 24 hours
const MAX_SHUTDOWN_WAIT_MS = 30000; // Maximum time to wait for job completion during shutdown

/**
 * Initialize the deadline notification scheduler.
 * Idempotent — safe to call multiple times (will not create duplicate intervals).
 */
export function initializeScheduler() {
  if (schedulerInterval) {
    console.log('[Scheduler] Already initialized. Skipping duplicate initialization.');
    return;
  }

  console.log(
    `[Scheduler] Starting deadline notification scheduler (interval: ${INTERVAL_MS / 1000}s, window: ${WINDOW_HOURS}h)`
  );

  // Execute immediately on startup, then at interval
  executeDeadlineCheck();

  schedulerInterval = setInterval(() => {
    if (!shutdownRequested) {
      executeDeadlineCheck();
    }
  }, INTERVAL_MS);
}

/**
 * Execute a single deadline notification check cycle.
 * Protected by mutex to prevent overlapping executions.
 */
async function executeDeadlineCheck() {
  if (isJobRunning) {
    console.warn('[Scheduler] Previous deadline check still running. Skipping this cycle.');
    return;
  }

  isJobRunning = true;
  const startTime = Date.now();

  try {
    console.log('[Scheduler] Starting deadline notification check...');

    const summary = await processDeadlineNotifications({
      windowHours: WINDOW_HOURS,
      referenceDate: new Date(),
    });

    const durationMs = Date.now() - startTime;

    console.log(
      `[Scheduler] Deadline check complete (duration: ${durationMs}ms). ` +
        `Scanned: ${summary.scannedAssignments}, ` +
        `Candidates: ${summary.candidatesEvaluated}, ` +
        `Sent: ${summary.notificationsCreated}, ` +
        `Skipped (duplicate): ${summary.duplicatesSkipped}, ` +
        `Skipped (submitted): ${summary.submittedSkipped}`
    );
  } catch (err) {
    console.error('[Scheduler] Deadline notification check failed:', err.message);
    console.error(err.stack);
    // Non-fatal — scheduler continues on next interval
  } finally {
    isJobRunning = false;
  }
}

/**
 * Gracefully shut down the scheduler.
 * Waits for current job to complete (up to MAX_SHUTDOWN_WAIT_MS).
 * Returns a promise that resolves when shutdown is complete.
 */
export async function shutdownScheduler() {
  if (!schedulerInterval) {
    console.log('[Scheduler] Not running. No shutdown needed.');
    return;
  }

  console.log('[Scheduler] Shutdown requested. Stopping interval and waiting for job completion...');
  shutdownRequested = true;

  // Stop scheduling new jobs
  clearInterval(schedulerInterval);
  schedulerInterval = null;

  // Wait for current job to complete
  const waitStart = Date.now();
  while (isJobRunning && Date.now() - waitStart < MAX_SHUTDOWN_WAIT_MS) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  if (isJobRunning) {
    console.warn(
      `[Scheduler] Forced shutdown after ${MAX_SHUTDOWN_WAIT_MS}ms. Job may not have completed.`
    );
  } else {
    console.log('[Scheduler] Graceful shutdown complete.');
  }
}
