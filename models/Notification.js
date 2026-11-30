const mongoose = require('mongoose');
const notificationSchema = new mongoose.Schema({
  studentId: { type: String, required: true, index: true },  // stores PRN string
  type: { type: String, enum: ['attendance','marks','fee','payment','assignment','announcement','event'], required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  isRead: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now, index: { expireAfterSeconds: 432000 } },
  metadata: { type: mongoose.Schema.Types.Mixed }
});
module.exports = mongoose.model('Notification', notificationSchema);
