const Notification = require('../models/Notification');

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
