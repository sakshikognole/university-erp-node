const Notification = require('../models/Notification');
const { createNotification } = require('../utils/notificationHelper');

/**
 * GET /api/notifications/my
 * Returns all notifications for the authenticated student (by PRN).
 */
exports.getMyNotifications = async (req, res) => {
  try {
    const prn = req.user?.prn;
    if (!prn) {
      return res.status(403).json({ message: 'Student PRN not found in token.' });
    }
    const notifications = await Notification.find({ studentId: prn }).sort({ createdAt: -1 });
    return res.status(200).json({ notifications });
  } catch (error) {
    console.error('getMyNotifications error:', error);
    return res.status(500).json({ message: 'Failed to fetch notifications.', error: error.message });
  }
};

/**
 * POST /api/notifications/marks-published
 * Called from the frontend (ExamMarksPage) after Spring saves marks successfully.
 * Body: { prns: [array of PRN strings], examName, subject, section (T1/T2/SEE) }
 * Auth: any authenticated user (teacher/admin who saved the marks).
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
 * PATCH /api/notifications/:id/read
 * Marks a single notification as read (must belong to the authenticated student).
 */
exports.markOneRead = async (req, res) => {
  try {
    const prn = req.user?.prn;
    if (!prn) {
      return res.status(403).json({ message: 'Student PRN not found in token.' });
    }
    const notifications = await Notification.find({ studentId: prn }).sort({ createdAt: -1 });
    return res.status(200).json({ notifications });
  } catch (error) {
    console.error('getMyNotifications error:', error);
    return res.status(500).json({ message: 'Failed to fetch notifications.', error: error.message });
  }
};

/**
 * PATCH /api/notifications/:id/read
 * Marks a single notification as read (must belong to the authenticated student).
 */
exports.markOneRead = async (req, res) => {
  try {
    const prn = req.user?.prn;
    if (!prn) {
      return res.status(403).json({ message: 'Student PRN not found in token.' });
    }
    const { id } = req.params;
    const updated = await Notification.findOneAndUpdate(
      { _id: id, studentId: prn },
      { $set: { isRead: true } },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ message: 'Notification not found.' });
    }
    return res.status(200).json({ message: 'Marked as read.', notification: updated });
  } catch (error) {
    console.error('markOneRead error:', error);
    return res.status(500).json({ message: 'Failed to mark notification as read.', error: error.message });
  }
};

/**
 * PATCH /api/notifications/read-all
 * Marks all notifications for the authenticated student as read.
 */
exports.markAllRead = async (req, res) => {
  try {
    const prn = req.user?.prn;
    if (!prn) {
      return res.status(403).json({ message: 'Student PRN not found in token.' });
    }
    await Notification.updateMany({ studentId: prn }, { $set: { isRead: true } });
    return res.status(200).json({ message: 'All notifications marked as read.' });
  } catch (error) {
    console.error('markAllRead error:', error);
    return res.status(500).json({ message: 'Failed to mark all notifications as read.', error: error.message });
  }
};
