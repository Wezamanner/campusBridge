# Phase 12.5 Quick Reference Guide

**For Developers:** How to work with the new activity logging, notifications, and scheduler features.

---

## Activity Logging (GAP-04)

### What It Does
Automatically logs critical user actions to the `ActivityLog` collection for audit trails and analytics (FR-21).

### Logged Actions
1. **USER_LOGIN** — When user successfully authenticates
2. **SUBMIT_ASSIGNMENT** — When student submits/resubmits assignment
3. **GRADE_ASSIGNMENT** — When instructor grades a submission
4. **ENROLL_COURSE** — When student enrolls or coordinator assigns student to course

### How to Query Activity Logs

```javascript
// Find all logins for a specific user
const logs = await ActivityLog.find({ 
  userId: studentId, 
  action: 'USER_LOGIN' 
}).sort({ timestamp: -1 });

// Find all assignment submissions in last 7 days
const recentSubmissions = await ActivityLog.find({
  action: 'SUBMIT_ASSIGNMENT',
  timestamp: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
});

// Find all grading activity by specific instructor
const gradingActivity = await ActivityLog.find({
  userId: instructorId,
  action: 'GRADE_ASSIGNMENT'
});
```

### How to Add New Activity Logging

Pattern to follow:

```javascript
// After successful operation (non-blocking)
try {
  const { ActivityLog } = await import('../models/ActivityLog.js');
  await ActivityLog.create({
    userId: req.user._id,
    action: 'YOUR_ACTION_NAME',  // Must be in ActivityLog schema enum
    details: {
      // Any relevant context
      resourceId: resource._id.toString(),
      resourceType: 'Assignment',
      // ... other metadata
    },
    ipAddress: req.ip,           // Optional
    userAgent: req.get('user-agent'), // Optional
  });
} catch (logErr) {
  console.error('[ActivityLog Error] Failed to log YOUR_ACTION_NAME:', logErr.message);
  // Don't throw — logging failure should not break primary operation
}
```

---

## Assignment Creation Notifications (GAP-05)

### What It Does
When instructor creates an assignment, all enrolled students automatically receive an in-app notification (FR-14).

### Notification Content
- **Type:** `assignment`
- **Title:** `New Assignment: {title}`
- **Message:** `A new assignment "{title}" has been posted in {courseCode}. Deadline: {date}.`
- **Link:** `/student/courses/{courseId}`

### Location
Implemented in `assignment.controller.js::createAssignment` after `Assignment.create()`.

### How It Works

```javascript
// 1. Find all enrolled students
const enrollments = await Enrollment.find({ courseId: course._id }).select('studentId').lean();

// 2. Create bulk notifications
const notifications = enrollments.map((e) => ({
  userId: e.studentId,
  type: 'assignment',
  title: `New Assignment: ${assignment.title}`,
  message: `...`,
  link: `/student/courses/${course._id}`,
}));

// 3. Insert all at once (efficient)
await Notification.insertMany(notifications);
```

### How to Add Similar Notifications

For other events (resource uploads, announcement posts, etc.):

```javascript
try {
  const enrollments = await Enrollment.find({ courseId }).select('studentId').lean();
  if (enrollments.length > 0) {
    const notifications = enrollments.map(e => ({
      userId: e.studentId,
      type: 'resource',  // Choose appropriate type
      title: 'New Resource Available',
      message: `${resource.name} has been uploaded to ${course.code}.`,
      link: `/student/courses/${courseId}`,
    }));
    await Notification.insertMany(notifications);
  }
} catch (notifErr) {
  console.error('[Notification Dispatch Error]:', notifErr.message);
  // Non-blocking
}
```

---

## Deadline Notification Scheduler (GAP-06)

### What It Does
Background service that runs every 60 minutes to check for approaching assignment deadlines and send notifications to students who haven't submitted yet (FR-14).

### Configuration

Environment variables (optional — has defaults):

```bash
# How often to check for approaching deadlines (milliseconds)
DEADLINE_CHECK_INTERVAL_MS=3600000        # Default: 60 minutes

# How far ahead to look for upcoming deadlines (hours)
DEADLINE_NOTIFICATION_WINDOW_HOURS=24     # Default: 24 hours
```

### How It Works

1. **Startup:** Scheduler initializes automatically in `server.js::startServer()`
2. **Execution:** Runs immediately on startup, then every `DEADLINE_CHECK_INTERVAL_MS`
3. **Logic:** Calls `processDeadlineNotifications()` service
4. **Shutdown:** Gracefully stops when server receives SIGTERM/SIGINT

### Monitoring

Watch for these logs:

```
[Scheduler] Starting deadline notification scheduler (interval: 3600s, window: 24h)
[Scheduler] Starting deadline notification check...
[Scheduler] Deadline check complete (duration: 35ms). 
            Scanned: 2, Candidates: 15, Sent: 10, 
            Skipped (duplicate): 3, Skipped (submitted): 2
```

### Manual Trigger (for testing)

```javascript
import { processDeadlineNotifications } from './services/deadlineNotification.service.js';

// Trigger a one-time check
const summary = await processDeadlineNotifications({
  windowHours: 24,
  referenceDate: new Date(),
  dryRun: false,  // Set to true to preview without sending
});

console.log(summary);
```

### Scheduler Architecture

```
server.js
  └─ initializeScheduler()
       └─ setInterval(60 min)
            └─ executeDeadlineCheck() [mutex-protected]
                 └─ processDeadlineNotifications()
                      └─ Find assignments in window
                      └─ Find enrolled students
                      └─ Exclude already-submitted
                      └─ Prevent duplicates
                      └─ Create notifications
```

### How to Adjust Notification Window

For different use cases:

```bash
# Check every 30 minutes, notify 12 hours before deadline
DEADLINE_CHECK_INTERVAL_MS=1800000
DEADLINE_NOTIFICATION_WINDOW_HOURS=12

# Check every 6 hours, notify 48 hours before deadline
DEADLINE_CHECK_INTERVAL_MS=21600000
DEADLINE_NOTIFICATION_WINDOW_HOURS=48
```

### Troubleshooting

**Problem:** Duplicate notifications sent  
**Solution:** `processDeadlineNotifications` includes duplicate prevention. Check if interval is too frequent.

**Problem:** Notifications not sent  
**Solution:** Check scheduler logs. Verify `DEADLINE_NOTIFICATION_WINDOW_HOURS` matches your test assignment deadline.

**Problem:** Server won't shut down gracefully  
**Solution:** Scheduler waits max 30s for job completion. If job hangs, increase timeout in `scheduler.service.js::MAX_SHUTDOWN_WAIT_MS`.

---

## Testing the New Features

### 1. Activity Logging Test

```bash
# Start server
npm start

# Login via API (or frontend)
curl -X POST http://localhost:5001/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"student@test.com","password":"password123"}'

# Check database
mongo campusbridge
db.activitylogs.find({ action: "USER_LOGIN" }).pretty()
```

### 2. Assignment Notification Test

```bash
# Prerequisites:
# - 1 instructor account
# - 1 course with 2+ enrolled students
# - Instructor is assigned to course

# Create assignment as instructor
curl -X POST http://localhost:5001/api/v1/courses/{courseId}/assignments \
  -H "Authorization: Bearer {instructorToken}" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Test Assignment",
    "description": "Testing notifications",
    "deadline": "2024-12-15T23:59:59Z",
    "maxScore": 100
  }'

# Check notifications for each student
db.notifications.find({ type: "assignment" }).pretty()
```

### 3. Deadline Scheduler Test

```bash
# Create assignment with deadline in 12 hours
curl -X POST http://localhost:5001/api/v1/courses/{courseId}/assignments \
  -H "Authorization: Bearer {instructorToken}" \
  -d '{
    "deadline": "'$(date -u -v+12H +%Y-%m-%dT%H:%M:%SZ)'"
  }'

# Wait for next scheduler cycle (or restart server to trigger immediate check)
# Watch logs for:
# [Scheduler] Deadline check complete... Sent: 1

# Check database
db.notifications.find({ type: "deadline" }).pretty()
```

---

## Production Considerations

### Activity Log Growth

ActivityLog will grow over time. Consider:

1. **TTL Index** (auto-delete old logs after N days):
   ```javascript
   db.activitylogs.createIndex({ timestamp: 1 }, { expireAfterSeconds: 7776000 }); // 90 days
   ```

2. **Archival Strategy** (export to data warehouse):
   ```javascript
   // Monthly cron job to export and delete old logs
   const oldLogs = await ActivityLog.find({ 
     timestamp: { $lt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) } 
   });
   // Export to S3/warehouse
   await ActivityLog.deleteMany({ _id: { $in: oldLogs.map(l => l._id) } });
   ```

### Scheduler Scaling

Current implementation uses single-instance `setInterval`. For multi-instance production:

1. **Option A:** Only run scheduler on one designated instance (e.g., leader election)
2. **Option B:** Migrate to Redis-backed queue (Bull/BullMQ)
3. **Option C:** Use external cron service (AWS EventBridge, GCP Cloud Scheduler)

### Notification Volume

If course has 500+ students:
- Current `insertMany` is efficient for bulk inserts
- Monitor MongoDB write performance
- Consider message queue (SQS, RabbitMQ) for async dispatch at scale

---

## Quick Commands

```bash
# Verify implementation
node scripts/verify-gaps-implementation.js

# Start server and watch scheduler logs
npm start | grep Scheduler

# Count activity logs by action
mongo campusbridge --eval 'db.activitylogs.aggregate([
  { $group: { _id: "$action", count: { $sum: 1 } } }
])'

# View recent deadline notifications
mongo campusbridge --eval 'db.notifications.find(
  { type: "deadline" }
).sort({ createdAt: -1 }).limit(5).pretty()'

# Restart server gracefully (triggers scheduler shutdown)
pkill -SIGTERM -f "node src/server.js"
```

---

## Need Help?

- **Detailed implementation notes:** See `PHASE_12.5_GAPS_RESOLUTION.md`
- **Completion status:** See `IMPLEMENTATION_COMPLETE.md`
- **API documentation:** See `docs/API.md`
- **Report issues:** Create ticket with `[Phase 12.5]` prefix
