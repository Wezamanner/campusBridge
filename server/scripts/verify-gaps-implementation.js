#!/usr/bin/env node

/**
 * Phase 12.5 Gaps Implementation Verification Script
 * 
 * Verifies that all three gap implementations are properly integrated:
 * - GAP-04: Activity logging imports and function calls
 * - GAP-05: Assignment creation notification dispatch
 * - GAP-06: Scheduler service initialization
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const srcRoot = path.resolve(__dirname, '../src');

const checks = [
  {
    name: 'GAP-04: USER_LOGIN logging in auth.service.js',
    file: path.join(srcRoot, 'services/auth.service.js'),
    patterns: [
      /ActivityLog.*import/,
      /action:\s*['"]USER_LOGIN['"]/,
    ],
  },
  {
    name: 'GAP-04: SUBMIT_ASSIGNMENT logging in assignment.controller.js',
    file: path.join(srcRoot, 'controllers/assignment.controller.js'),
    patterns: [
      /ActivityLog.*import/,
      /action:\s*['"]SUBMIT_ASSIGNMENT['"]/,
    ],
  },
  {
    name: 'GAP-04: GRADE_ASSIGNMENT logging in instructor.controller.js',
    file: path.join(srcRoot, 'controllers/instructor.controller.js'),
    patterns: [
      /ActivityLog.*import/,
      /action:\s*['"]GRADE_ASSIGNMENT['"]/,
    ],
  },
  {
    name: 'GAP-04: ENROLL_COURSE logging in course.controller.js',
    file: path.join(srcRoot, 'controllers/course.controller.js'),
    patterns: [
      /ActivityLog.*import/,
      /action:\s*['"]ENROLL_COURSE['"]/,
    ],
  },
  {
    name: 'GAP-04: ENROLL_COURSE logging in coordinator.routes.js',
    file: path.join(srcRoot, 'routes/coordinator.routes.js'),
    patterns: [
      /ActivityLog.*import/,
      /action:\s*['"]ENROLL_COURSE['"]/,
      /coordinatorAssigned:\s*true/,
    ],
  },
  {
    name: 'GAP-05: Assignment creation notifications',
    file: path.join(srcRoot, 'controllers/assignment.controller.js'),
    patterns: [
      /Enrollment\.find.*courseId/,
      /Notification\.insertMany/,
      /New Assignment:/,
    ],
  },
  {
    name: 'GAP-06: Scheduler service exists',
    file: path.join(srcRoot, 'services/scheduler.service.js'),
    patterns: [
      /export function initializeScheduler/,
      /export async function shutdownScheduler/,
      /processDeadlineNotifications/,
    ],
  },
  {
    name: 'GAP-06: Scheduler integration in server.js',
    file: path.join(srcRoot, 'server.js'),
    patterns: [
      /import.*initializeScheduler.*shutdownScheduler/,
      /initializeScheduler\(\)/,
      /shutdownScheduler\(\)/,
      /SIGTERM|SIGINT/,
    ],
  },
];

console.log('🔍 Phase 12.5 Gaps Implementation Verification\n');
console.log('═'.repeat(60));

let totalChecks = 0;
let passedChecks = 0;
let failedChecks = [];

for (const check of checks) {
  totalChecks++;
  
  if (!fs.existsSync(check.file)) {
    console.log(`❌ ${check.name}`);
    console.log(`   File not found: ${path.relative(srcRoot, check.file)}\n`);
    failedChecks.push(check.name);
    continue;
  }

  const content = fs.readFileSync(check.file, 'utf-8');
  const allPatternsMatch = check.patterns.every(pattern => pattern.test(content));

  if (allPatternsMatch) {
    console.log(`✅ ${check.name}`);
    passedChecks++;
  } else {
    console.log(`❌ ${check.name}`);
    const failedPatterns = check.patterns.filter(p => !p.test(content));
    console.log(`   Missing patterns: ${failedPatterns.length}/${check.patterns.length}`);
    failedChecks.push(check.name);
  }
}

console.log('\n' + '═'.repeat(60));
console.log(`\n📊 Verification Results: ${passedChecks}/${totalChecks} checks passed\n`);

if (failedChecks.length === 0) {
  console.log('✅ All gap implementations verified successfully!');
  console.log('\nNext steps:');
  console.log('  1. Run full test suite: npm test');
  console.log('  2. Start server and verify scheduler logs');
  console.log('  3. Manual testing using PHASE_12.5_GAPS_RESOLUTION.md checklist\n');
  process.exit(0);
} else {
  console.log('⚠️  Some implementations are incomplete:\n');
  failedChecks.forEach(check => console.log(`  - ${check}`));
  console.log('\nReview PHASE_12.5_GAPS_RESOLUTION.md for expected changes.\n');
  process.exit(1);
}
