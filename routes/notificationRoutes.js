const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const verifyToken = require('../middleware/verifyToken');
const authorizeRole = require('../middleware/authorizeRole');

// Marks published — called by teacher/admin after saving marks (not student-only)
router.post('/marks-published', verifyToken, authorizeRole('SUPER_ADMIN', 'ADMIN', 'SUB_ADMIN', 'TEACHER', 'FACULTY', 'STAFF', 'STUDENT'), notificationController.notifyMarksPublished);

// Payment failed — called by student's browser on the PaymentFailure page
router.post('/payment-failed', verifyToken, authorizeRole('STUDENT'), notificationController.notifyPaymentFailed);

// Admin notification routes — admin roles only (must precede the student-only block)
router.get('/admin', verifyToken, authorizeRole('SUPER_ADMIN', 'ADMIN', 'SUB_ADMIN'), notificationController.getAdminNotifications);
router.patch('/admin/read-all', verifyToken, authorizeRole('SUPER_ADMIN', 'ADMIN', 'SUB_ADMIN'), notificationController.markAllAdminNotificationsRead);
router.patch('/admin/:id/read', verifyToken, authorizeRole('SUPER_ADMIN', 'ADMIN', 'SUB_ADMIN'), notificationController.markAdminNotificationRead);

// All remaining notification routes require student auth
router.use(verifyToken);
router.use(authorizeRole('STUDENT'));

// IMPORTANT: /read-all must be defined BEFORE /:id/read to avoid route conflict
router.patch('/read-all', notificationController.markAllRead);
router.get('/my', notificationController.getMyNotifications);
router.patch('/:id/read', notificationController.markOneRead);

module.exports = router;
