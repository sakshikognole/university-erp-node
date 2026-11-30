// ── DNS override MUST be first — before dotenv/mongoose load ────────────────
// The system DNS may fail to resolve MongoDB Atlas SRV records (ECONNREFUSED).
// Setting Google/Cloudflare DNS here fixes the lookup before any module inits.
const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
  // Also set on dns.promises — used by the MongoDB Node.js driver's async resolver
  if (dns.promises && typeof dns.promises.setServers === 'function') {
    dns.promises.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
  }
} catch (err) {
  // Silently fall back to system DNS if override is unsupported
}

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const path = require('path');

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const authRoutes = require('./routes/authRoutes');
const superAdminRoutes = require('./routes/superAdminRoutes');
const passwordManagementRoutes = require('./routes/passwordManagementRoutes');
const venueRoutes = require('./routes/venueRoutes');
const eventNoticeRoutes = require('./routes/eventNoticeRoutes');
const feePaymentRoutes = require('./routes/feePaymentRoutes');
const transportRoutes = require('./routes/transportRoutes');
const alumniRoutes = require('./routes/alumniRoutes');
const alumniJobRoutes = require('./routes/alumniJobRoutes');
const systemAnnouncementRoutes = require('./routes/systemAnnouncementRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const emailCommunicationRoutes = require('./routes/emailCommunicationRoutes');
const announcementRoutes = require('./routes/announcementRoutes');
const submissionRoutes = require('./routes/submissionRoutes');
const academicResourceRoutes = require('./routes/academicResourceRoutes');
const roleRoutes = require('./routes/roleRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const studentRoutes = require('./routes/studentRoutes');
const staffRoutes   = require('./routes/staffRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json());

// Serve uploaded files statically
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
app.get('/', (req, res) => {
  res.send('University ERP Node.js & Express server is running!');
});

app.use('/api/auth', authRoutes);
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/staff',    staffRoutes);
app.use('/api/notifications', notificationRoutes);
// Password Management demo module — isolated from existing auth routes
app.use('/api/password-mgmt', passwordManagementRoutes);
app.use('/api/venues', venueRoutes);
app.use('/api/events', eventNoticeRoutes);
app.use('/api/fee-payments', feePaymentRoutes);
app.use('/api/payment', feePaymentRoutes);
app.use('/api/transport', transportRoutes);
app.use('/api/alumni', alumniRoutes);
app.use('/api/alumni-jobs', alumniJobRoutes);
app.use('/api/system-announcements', systemAnnouncementRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/email-communication', emailCommunicationRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/submissions', submissionRoutes);
app.use('/api/resources', academicResourceRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/departments', departmentRoutes);

// Fallback for non-API web routes (redirect browser navigation to frontend)
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    return res.redirect(`${FRONTEND_URL}${req.originalUrl}`);
  }
  next();
});

// MongoDB Connection
const { syncAllStudentUsers } = require('./utils/studentAuthSync');
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/template-db';
mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('Connected to MongoDB');
    // Ensure all existing students have login accounts in User collection
    syncAllStudentUsers().catch((e) => console.error('Student user sync warning:', e.message));
  })
  .catch((err) => console.error('MongoDB connection error:', err.message));

// Start server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

