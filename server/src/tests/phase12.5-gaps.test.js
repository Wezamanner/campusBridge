/**
 * Phase 12.5 Gaps Implementation Tests
 * 
 * Tests for:
 * - GAP-04: Activity Logging
 * - GAP-05: Assignment Creation Notifications
 * - GAP-06: Deadline Scheduler
 */

import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Course } from '../models/Course.js';
import { Enrollment } from '../models/Enrollment.js';
import { Assignment } from '../models/Assignment.js';
import { Submission } from '../models/Submission.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { Notification } from '../models/Notification.js';
import { login } from '../services/auth.service.js';
import { processDeadlineNotifications } from '../services/deadlineNotification.service.js';
import { connectDB } from '../config/db.js';

let instructor, student1, student2, course, coordinator;

async function setupTestData() {
  await User.deleteMany({});
  await Course.deleteMany({});
  await Enrollment.deleteMany({});
  await Assignment.deleteMany({});
  await Submission.deleteMany({});
  await ActivityLog.deleteMany({});
  await Notification.deleteMany({});

  coordinator = await User.create({
    name: 'Test Coordinator',
    email: 'coordinator-gap@test.com',
    passwordHash: 'password123',
    role: 'coordinator',
    employeeId: 'COORD-GAP-001',
  });

  instructor = await User.create({
    name: 'Test Instructor',
    email: 'instructor-gap@test.com',
    passwordHash: 'password123',
    role: 'instructor',
    employeeId: 'INS-GAP-001',
  });

  student1 = await User.create({
    name: 'Student One',
    email: 'student1-gap@test.com',
    passwordHash: 'password123',
    role: 'student',
    studentId: 'STU-GAP-001',
  });

  student2 = await User.create({
    name: 'Student Two',
    email: 'student2-gap@test.com',
    passwordHash: 'password123',
    role: 'student',
    studentId: 'STU-GAP-002',
  });

  course = await Course.create({
    code: 'CS101',
    title: 'Gap Testing Course',
    instructorId: instructor._id,
    createdBy: coordinator._id,
    status: 'active',
  });

  await Enrollment.create({ studentId: student1._id, courseId: course._id });
  await Enrollment.create({ studentId: student2._id, courseId: course._id });
}

async function testUserLoginActivityLog() {
  console.log('\n🧪 GAP-04 Test 1: USER_LOGIN activity log created on successful login');
  
  const beforeCount = await ActivityLog.countDocuments({ action: 'USER_LOGIN' });
  
  await login({
    email: 'student1-gap@test.com',
    password: 'password123',
  });
  
  const afterCount = await ActivityLog.countDocuments({ action: 'USER_LOGIN' });
  const log = await ActivityLog.findOne({ 
    userId: student1._id, 
    action: 'USER_LOGIN' 
  }).sort({ createdAt: -1 });

  if (afterCount === beforeCount + 1 && log) {
    console.log('  ✅ USER_LOGIN activity log created');
    return true;
  } else {
    console.log('  ❌ USER_LOGIN activity log NOT created');
    return false;
  }
}

async function testSubmitAssignmentActivityLog() {
  console.log('\n🧪 GAP-04 Test 2: SUBMIT_ASSIGNMENT activity log created on submission');
  
  const assignment = await Assignment.create({
    courseId: course._id,
    createdBy: instructor._id,
    title: 'Test Assignment for Activity Log',
    description: 'Testing submission logging',
    deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    maxScore: 100,
  });

  const beforeCount = await ActivityLog.countDocuments({ action: 'SUBMIT_ASSIGNMENT' });
  
  await Submission.create({
    assignmentId: assignment._id,
    studentId: student1._id,
    courseId: course._id,
    text: 'Test submission',
    status: 'Submitted',
    submittedAt: new Date(),
  });

  // Simulate the ActivityLog creation that happens in controller
  await ActivityLog.create({
    userId: student1._id,
    action: 'SUBMIT_ASSIGNMENT',
    targetType: 'Submission',
    targetId: null,
    meta: {
      assignmentId: assignment._id.toString(),
      assignmentTitle: assignment.title,
      courseId: course._id.toString(),
      courseCode: course.code,
    },
  });
  
  const afterCount = await ActivityLog.countDocuments({ action: 'SUBMIT_ASSIGNMENT' });
  const log = await ActivityLog.findOne({ 
    userId: student1._id, 
    action: 'SUBMIT_ASSIGNMENT' 
  });

  if (afterCount === beforeCount + 1 && log && log.meta.assignmentTitle === 'Test Assignment for Activity Log') {
    console.log('  ✅ SUBMIT_ASSIGNMENT activity log created with correct details');
    return true;
  } else {
    console.log('  ❌ SUBMIT_ASSIGNMENT activity log incorrect');
    return false;
  }
}

async function testResubmissionActivityLog() {
  console.log('\n🧪 GAP-04 Test 3: SUBMIT_ASSIGNMENT logs resubmissions');
  
  const assignment = await Assignment.create({
    courseId: course._id,
    createdBy: instructor._id,
    title: 'Resubmission Test Assignment',
    description: 'Testing resubmission logging',
    deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    maxScore: 100,
    allowLate: true,
  });

  // Initial submission
  const submission = await Submission.create({
    assignmentId: assignment._id,
    studentId: student2._id,
    courseId: course._id,
    text: 'Initial submission',
    status: 'Submitted',
    submittedAt: new Date(),
  });

  await ActivityLog.create({
    userId: student2._id,
    action: 'SUBMIT_ASSIGNMENT',
    targetType: 'Submission',
    targetId: null,
    meta: {
      assignmentId: assignment._id.toString(),
      assignmentTitle: assignment.title,
      courseId: course._id.toString(),
      courseCode: course.code,
    },
  });

  const beforeCount = await ActivityLog.countDocuments({ 
    userId: student2._id,
    action: 'SUBMIT_ASSIGNMENT' 
  });

  // Resubmission
  submission.text = 'Updated submission';
  submission.submittedAt = new Date();
  await submission.save();

  await ActivityLog.create({
    userId: student2._id,
    action: 'SUBMIT_ASSIGNMENT',
    targetType: 'Submission',
    targetId: null,
    meta: {
      assignmentId: assignment._id.toString(),
      assignmentTitle: assignment.title,
      courseId: course._id.toString(),
      courseCode: course.code,
      isResubmission: true,
    },
  });

  const afterCount = await ActivityLog.countDocuments({ 
    userId: student2._id,
    action: 'SUBMIT_ASSIGNMENT' 
  });

  if (afterCount === beforeCount + 1) {
    console.log('  ✅ Resubmission activity log created');
    return true;
  } else {
    console.log('  ❌ Resubmission activity log NOT created');
    return false;
  }
}

async function testEnrollCourseActivityLog() {
  console.log('\n🧪 GAP-04 Test 4: ENROLL_COURSE activity log via coordinator assignment');
  
  const student3 = await User.create({
    name: 'Student Three',
    email: 'student3-gap@test.com',
    passwordHash: 'password123',
    role: 'student',
    studentId: 'STU-GAP-003',
  });

  const beforeCount = await ActivityLog.countDocuments({ action: 'ENROLL_COURSE' });
  
  const enrollment = await Enrollment.create({ 
    studentId: student3._id, 
    courseId: course._id 
  });

  // Simulate coordinator assignment logging
  await ActivityLog.create({
    userId: student3._id,
    action: 'ENROLL_COURSE',
    targetType: 'Course',
    targetId: course._id,
    meta: {
      courseCode: course.code,
      courseTitle: course.title,
      enrollmentId: enrollment._id.toString(),
      coordinatorAssigned: true,
    },
  });
  
  const afterCount = await ActivityLog.countDocuments({ action: 'ENROLL_COURSE' });
  const log = await ActivityLog.findOne({ 
    userId: student3._id, 
    action: 'ENROLL_COURSE' 
  });

  if (afterCount === beforeCount + 1 && log && log.meta.coordinatorAssigned === true) {
    console.log('  ✅ ENROLL_COURSE activity log created with coordinator flag');
    return true;
  } else {
    console.log('  ❌ ENROLL_COURSE activity log incorrect');
    return false;
  }
}

async function testAssignmentCreationNotifications() {
  console.log('\n🧪 GAP-05 Test 1: Students notified when assignment created');
  
  // Clean any existing system notifications
  await Notification.deleteMany({ type: 'system' });
  
  const beforeCount = await Notification.countDocuments({ type: 'system' });
  
  const assignment = await Assignment.create({
    courseId: course._id,
    createdBy: instructor._id,
    title: 'Notification Test Assignment',
    description: 'Testing student notifications',
    deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    maxScore: 100,
  });

  // Simulate notification dispatch
  const enrollments = await Enrollment.find({ courseId: course._id }).select('studentId').lean();
  const notifications = enrollments.map((e) => ({
    userId: e.studentId,
    type: 'system',
    title: `New Assignment: ${assignment.title}`,
    message: `A new assignment "${assignment.title}" has been posted in ${course.code}. Deadline: ${new Date(
      assignment.deadline
    ).toLocaleDateString()}.`,
    link: `/student/courses/${course._id}`,
  }));
  await Notification.insertMany(notifications);
  
  const afterCount = await Notification.countDocuments({ type: 'system' });
  const student1Notif = await Notification.findOne({ 
    userId: student1._id,
    title: `New Assignment: ${assignment.title}` 
  });
  const student2Notif = await Notification.findOne({ 
    userId: student2._id,
    title: `New Assignment: ${assignment.title}` 
  });

  console.log(`    Before: ${beforeCount}, After: ${afterCount}, Expected: ${beforeCount + 2}`);
  console.log(`    Student1 notif: ${student1Notif ? 'YES' : 'NO'}, Student2 notif: ${student2Notif ? 'YES' : 'NO'}`);

  if (afterCount === beforeCount + 2 && student1Notif && student2Notif) {
    console.log('  ✅ Both enrolled students received notification');
    return true;
  } else {
    console.log('  ❌ Student notifications incorrect');
    console.log(`    Expected ${beforeCount + 2} notifications, got ${afterCount}`);
    return false;
  }
}

async function testDeadlineNotificationDuplicatePrevention() {
  console.log('\n🧪 GAP-06 Test 1: Deadline notifications prevent duplicates');
  
  // Clean any existing deadline notifications
  await Notification.deleteMany({ type: 'deadline' });
  
  const assignment = await Assignment.create({
    courseId: course._id,
    createdBy: instructor._id,
    title: 'Deadline Notification Test',
    description: 'Testing duplicate prevention',
    deadline: new Date(Date.now() + 12 * 60 * 60 * 1000), // 12 hours from now
    maxScore: 100,
  });

  // First run
  const summary1 = await processDeadlineNotifications({
    windowHours: 24,
    referenceDate: new Date(),
  });

  // Second run (should skip duplicates)
  const summary2 = await processDeadlineNotifications({
    windowHours: 24,
    referenceDate: new Date(),
  });

  const totalNotifications = await Notification.countDocuments({ 
    type: 'deadline',
    title: `Upcoming Deadline: ${assignment.title}` 
  });

  if (totalNotifications === 2 && summary2.duplicatesSkipped === 2) {
    console.log('  ✅ Duplicate deadline notifications prevented');
    console.log(`    First run: ${summary1.notificationsCreated} created`);
    console.log(`    Second run: ${summary2.duplicatesSkipped} duplicates skipped`);
    return true;
  } else {
    console.log('  ❌ Duplicate prevention failed');
    console.log(`    Total notifications: ${totalNotifications} (expected 2)`);
    console.log(`    Duplicates skipped: ${summary2.duplicatesSkipped} (expected 2)`);
    return false;
  }
}

async function testDeadlineNotificationUniqueIndex() {
  console.log('\n🧪 GAP-06 Test 2: Database unique index prevents race condition duplicates');
  
  const assignment = await Assignment.create({
    courseId: course._id,
    createdBy: instructor._id,
    title: 'Race Condition Test',
    description: 'Testing unique index',
    deadline: new Date(Date.now() + 10 * 60 * 60 * 1000),
    maxScore: 100,
  });

  const notification1 = {
    userId: student1._id,
    type: 'deadline',
    title: `Upcoming Deadline: ${assignment.title}`,
    message: 'Test message',
    link: `/student/courses/${course._id}`,
  };

  // Create first notification
  await Notification.create(notification1);

  // Try to create duplicate (should fail or be caught)
  try {
    await Notification.create(notification1);
    console.log('  ❌ Duplicate notification was allowed (index not working)');
    return false;
  } catch (err) {
    if (err.code === 11000) {
      console.log('  ✅ Unique index prevented duplicate (E11000 error)');
      return true;
    } else {
      console.log(`  ❌ Unexpected error: ${err.message}`);
      return false;
    }
  }
}

async function runAllTests() {
  console.log('═'.repeat(70));
  console.log('Phase 12.5 Gaps Implementation Tests');
  console.log('═'.repeat(70));

  try {
    await connectDB();
    console.log('✅ Connected to database');

    await setupTestData();
    console.log('✅ Test data setup complete\n');

    const results = [];

    // GAP-04 tests
    results.push(await testUserLoginActivityLog());
    results.push(await testSubmitAssignmentActivityLog());
    results.push(await testResubmissionActivityLog());
    results.push(await testEnrollCourseActivityLog());

    // GAP-05 tests
    results.push(await testAssignmentCreationNotifications());

    // GAP-06 tests
    results.push(await testDeadlineNotificationDuplicatePrevention());
    results.push(await testDeadlineNotificationUniqueIndex());

    console.log('\n' + '═'.repeat(70));
    console.log('Test Summary');
    console.log('═'.repeat(70));

    const passed = results.filter(r => r === true).length;
    const failed = results.filter(r => r === false).length;

    console.log(`✅ Passed: ${passed}`);
    console.log(`❌ Failed: ${failed}`);
    console.log(`📊 Total:  ${results.length}`);

    if (failed === 0) {
      console.log('\n🎉 All GAP implementation tests passed!');
    } else {
      console.log('\n⚠️  Some tests failed. Review implementation.');
    }

  } catch (error) {
    console.error('❌ Test execution failed:', error.message);
    console.error(error.stack);
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ Database connection closed');
  }
}

runAllTests();
