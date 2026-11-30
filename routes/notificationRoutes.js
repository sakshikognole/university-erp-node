const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const verifyToken = require('../middleware/verifyToken');
const authorizeRole = require('../middleware/authorizeRole');

// All notification routes require authentication
router.use(verifyToken);
router.use(authorizeRole('STUDENT'));

// IMPORTANT: /read-all must be defined BEFORE /:id/read to avoid route conflict
router.patch('/read-all', notificationController.markAllRead);
router.get('/my', notificationController.getMyNotifications);
router.patch('/:id/read', notificationController.markOneRead);

module.exports = router;
