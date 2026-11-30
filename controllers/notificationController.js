const Notification = require('../models/Notification');
const { createNotification } = require('../utils/notificationHelper');

/**
 * GET /api/notifications/admin
 * Returns notifications stored with studentId:'ADMIN' (admin-targeted events).
 * Only accessible by SUPER_ADMIN, ADMIN, SUB_ADMIN roles.
 */
exports.getAdminNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({ studentId: 'ADMIN' }).sort({ createdAt: -1 });
    return res.status(200).json({ notifications });
  } catch (error) {
    console.error('getAdminNotifications error:', error);
    return res.status(500).json({ message: 'Failed to fetch admin notifications.', error: error.message });
  }
};

/**
 * PATCH /api/notifications/admin/:id/read
 * Marks a single admin notification as read.
 */
exports.markAdminNotificationRead = async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await Notification.findOneAndUpdate(
      { _id: id, studentId: 'ADMIN' },
      { $set: { isRead: true } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ message: 'Admin notification not found.' });
    return res.status(200).json({ message: 'Marked as read.', notification: updated });
  } catch (error) {
    console.error('markAdminNotificationRead error:', error);
    return res.status(500).json({ message: 'Failed to mark admin notification as read.', error: error.message });
  }
};

/**
 * PATCH /api/notifications/admin/read-all
 * Marks all admin notifications as read.
 */
exports.markAllAdminNotificationsRead = async (req, res) => {
  try {
    await Notification.updateMany({ studentId: 'ADMIN' }, { $set: { isRead: true } });
    return res.status(200).json({ message: 'All admin notifications marked as read.' });
  } catch (error) {
    console.error('markAllAdminNotificationsRead error:', error);
    return res.status(500).json({ message: 'Failed to mark all admin notifications as read.', error: error.message });
  }
};

/**
 * GET /api/notifications/my
 */
exports.getMyNotifications = async (req, res) => {
  try {
    const prn = req.user?.prn;
    if (!prn) return res.status(403).json({ message: 'Student PRN not found in token.' });
    const notifications = await Notification.find({ studentId: prn }).sort({ createdAt: -1 });
    return res.status(200).json({ notifications });
  } catch (error) {
    console.error('getMyNotifications error:', error);
    return res.status(500).json({ message: 'Failed to fetch notifications.', error: error.message });
  }
};

/**
 * POST /api/notifications/marks-published
 * Called from frontend ExamMarksPage after Spring saves marks.
 * Body: { prns, examName, subject, section }
 */
exports.notifyMarksPublished = async (req, res) => {
  try {
    const { prns, examName, subject, section } = req.body;
    if (!prns || !Array.isArray(prns) || prns.length === 0) {
      return res.status(400).json({ message: 'prns array is required.' });
    }
    const sectionLabel = section === 'T1' ? 'Test 1 (T1)' : section === 'T2' ? 'Test 2 (T2)' : 'Semester End Exam (SEE)';
    const title = `${sectionLabel} Marks Published`;
    const message = `Your ${sectionLabel} marks for ${subject || examName || 'your exam'} have been published. Check the Exam Marks page.`;
    let created = 0;
    for (const prn of prns) {
      if (!prn) continue;
      try {
        await createNotification(prn.trim().toUpperCase(), 'marks', title, message, { examName, subject, section });
        created++;
      } catch {}
    }
    return res.status(200).json({ message: `Marks notifications sent to ${created} student(s).` });
  } catch (error) {
    console.error('notifyMarksPublished error:', error);
    return res.status(500).json({ message: 'Failed to send marks notifications.', error: error.message });
  }
};

/**
 * POST /api/notifications/payment-failed
 * Called from frontend PaymentFailure page for the logged-in student.
 * Body: { feeType, amount, orderId }
 */
exports.notifyPaymentFailed = async (req, res) => {
  try {
    const prn = req.user?.prn;
    if (!prn) return res.status(403).json({ message: 'Student PRN not found in token.' });
    const { feeType, amount, orderId } = req.body;
    const amtStr = amount ? `₹${Number(amount).toLocaleString('en-IN')} for ` : '';
    const message = `Your payment of ${amtStr}"${feeType || 'fee'}" could not be completed. Please retry from the Fee Payment page.`;
    await createNotification(prn, 'fee', 'Payment Failed', message, { orderId, feeType, failed: true });
    return res.status(200).json({ message: 'Failure notification created.' });
  } catch (error) {
    console.error('notifyPaymentFailed error:', error);
    return res.status(500).json({ message: 'Failed to create failure notification.', error: error.message });
  }
};

/**
 * PATCH /api/notifications/:id/read
 */
exports.markOneRead = async (req, res) => {
  try {
    const prn = req.user?.prn;
    if (!prn) return res.status(403).json({ message: 'Student PRN not found in token.' });
    const { id } = req.params;
    const updated = await Notification.findOneAndUpdate(
      { _id: id, studentId: prn },
      { $set: { isRead: true } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ message: 'Notification not found.' });
    return res.status(200).json({ message: 'Marked as read.', notification: updated });
  } catch (error) {
    console.error('markOneRead error:', error);
    return res.status(500).json({ message: 'Failed to mark notification as read.', error: error.message });
  }
};

/**
 * PATCH /api/notifications/read-all
 */
exports.markAllRead = async (req, res) => {
  try {
    const prn = req.user?.prn;
    if (!prn) return res.status(403).json({ message: 'Student PRN not found in token.' });
    await Notification.updateMany({ studentId: prn }, { $set: { isRead: true } });
    return res.status(200).json({ message: 'All notifications marked as read.' });
  } catch (error) {
    console.error('markAllRead error:', error);
    return res.status(500).json({ message: 'Failed to mark all notifications as read.', error: error.message });
  }
};
