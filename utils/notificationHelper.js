const Notification = require('../models/Notification');
async function createNotification(studentId, type, title, message, metadata = {}) {
  try {
    await Notification.create({ studentId, type, title, message, metadata });
  } catch (err) {
    console.error('createNotification error (non-fatal):', err.message);
  }
}
module.exports = { createNotification };
