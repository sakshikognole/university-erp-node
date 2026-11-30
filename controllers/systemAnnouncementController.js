const mongoose = require('mongoose');
const SystemAnnouncement = require('../models/SystemAnnouncement');
const AuditLog = require('../models/AuditLog');
const { cloudinary } = require('../config/cloudinary');
const Student = require('../models/Student');
const { createNotification } = require('../utils/notificationHelper');

// ── Audit helper ─────────────────────────────────────────────────────────────
const logAudit = async (action, req, details) => {
  try {
    await AuditLog.create({
      action,
      performedBy: req?.user?.email || req?.user?.id || req?.user?._id || 'Admin',
      target: 'SystemAnnouncement',
      status: 'SUCCESS',
      details: details || '',
    });
  } catch (err) {
    console.warn('AuditLog non-blocking error:', err.message);
  }
};

// ── Shared title validation (mirrors announcementValidation.js on the frontend)
// Uses plain JS / Node.js regex with the 'u' flag for Unicode property escapes.
const ALLOWED_CHAR_RE   = /^[\p{L}\p{N}\p{M} \-'",.:;()/&#!?"""''\u2013\u2014]+$/u;
const HAS_LETTER_RE     = /\p{L}/u;
const PURE_NUMERIC_RE   = /^[\d\s]+$/;

const validateTitle = (raw) => {
  const v = (raw || '').trim();
  if (!v) return 'Title is required.';
  if (PURE_NUMERIC_RE.test(v))
    return 'This field does not accept pure numeric values.';
  const hasLetter  = HAS_LETTER_RE.test(v);
  const hasDigit   = /\d/.test(v);
  const hasSpecial = /[^\p{L}\p{N}\s]/u.test(v);
  if (!hasLetter && !hasDigit && hasSpecial)
    return 'This field does not accept only special characters. Please enter a valid announcement title.';
  if (!hasLetter && hasDigit && hasSpecial)
    return 'This field does not accept a combination of special characters and numeric values. Please enter a valid announcement title.';
  if (!ALLOWED_CHAR_RE.test(v))
    return 'Please enter a valid announcement title.';
  if (!hasLetter)
    return 'Please enter a valid announcement title.';
  return null; // valid
};

// ── ID generator ──────────────────────────────────────────────────────────────
const generateAnnouncementId = async () => {
  const prefix = 'ANN';
  const year = new Date().getFullYear().toString().slice(-2);

  const last = await SystemAnnouncement.findOne({
    announcementId: new RegExp(`^${prefix}${year}`),
  }).sort({ announcementId: -1 });

  let sequence = 1;
  if (last && last.announcementId) {
    const lastSeq = parseInt(last.announcementId.slice(-4), 10);
    if (!isNaN(lastSeq)) sequence = lastSeq + 1;
  }

  return `${prefix}${year}${sequence.toString().padStart(4, '0')}`;
};

// ── Helper: extract Cloudinary public_id and resource_type from a stored URL ─
// Cloudinary URLs look like:
//   https://res.cloudinary.com/<cloud>/image/upload/v123456/system-announcements/filename.jpg
//   https://res.cloudinary.com/<cloud>/raw/upload/v123456/system-announcements/filename.pdf
//
// For image resource_type: public_id does NOT include the file extension.
// For raw resource_type:   public_id INCLUDES the file extension (Cloudinary requirement).
const extractPublicIdAndType = (url) => {
  try {
    // Capture resource_type segment (image / raw / video) and everything after /upload/
    const match = url.match(/\/([a-z]+)\/upload\/(?:v\d+\/)?(.+)/);
    if (!match) return { publicId: null, resourceType: 'image' };

    const resourceType = match[1]; // 'image' or 'raw'
    let publicId = match[2];       // e.g. 'system-announcements/filename.pdf'

    // For images, strip the extension; for raw files keep it (Cloudinary requires it)
    if (resourceType === 'image') {
      publicId = publicId.replace(/\.[^/.]+$/, '');
    }

    return { publicId, resourceType };
  } catch {
    return { publicId: null, resourceType: 'image' };
  }
};

// ── VIEW PROXY ────────────────────────────────────────────────────────────────
// Returns a self-contained HTML page that embeds the file for in-browser viewing.
// The page fetches the file from Cloudinary server-side and serves it as a
// base64 data URI inside an <embed> — no blob URLs, no CORS, no popup issues.
// Works for PDF (native browser renderer) and images.
// DOCX is handled on the frontend via Office Online (no proxy needed).
//
// GET /api/system-announcements/view-proxy?url=<cloudinary_url>
exports.viewProxy = async (req, res) => {
  try {
    const { url } = req.query;

    if (!url || typeof url !== 'string') {
      return res.status(400).json({ message: 'url query parameter is required.' });
    }

    if (!url.includes('cloudinary.com')) {
      return res.status(400).json({ message: 'Only Cloudinary URLs can be proxied.' });
    }

    const urlPath = new URL(url).pathname;
    const segments = urlPath.split('/');
    const rawFilename = segments[segments.length - 1] || 'file';
    const filename = decodeURIComponent(rawFilename.split('?')[0]);
    const ext = filename.split('.').pop().toLowerCase();

    const mimeTypes = {
      pdf:  'application/pdf',
      jpg:  'image/jpeg',
      jpeg: 'image/jpeg',
      png:  'image/png',
      gif:  'image/gif',
      webp: 'image/webp',
    };
    const mimeType = mimeTypes[ext] || 'application/octet-stream';

    // Fetch the file from Cloudinary server-side
    const https = require('https');
    const fetchFile = (targetUrl) => new Promise((resolve, reject) => {
      https.get(targetUrl, (upstream) => {
        if (upstream.statusCode >= 300 && upstream.statusCode < 400 && upstream.headers.location) {
          return fetchFile(upstream.headers.location).then(resolve).catch(reject);
        }
        if (upstream.statusCode !== 200) {
          return reject(new Error(`Cloudinary returned HTTP ${upstream.statusCode}`));
        }
        const chunks = [];
        upstream.on('data', (chunk) => chunks.push(chunk));
        upstream.on('end', () => resolve(Buffer.concat(chunks)));
        upstream.on('error', reject);
      }).on('error', reject);
    });

    const fileBuffer = await fetchFile(url);
    const base64Data = fileBuffer.toString('base64');
    const dataUri = `data:${mimeType};base64,${base64Data}`;

    // Return a minimal HTML page that fills the viewport with the file
    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${filename}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #525659; }
    embed, img { width: 100%; height: 100%; display: block; border: none; }
  </style>
</head>
<body>
  ${mimeType.startsWith('image/')
    ? `<img src="${dataUri}" alt="${filename}" style="object-fit:contain;background:#000;">`
    : `<embed src="${dataUri}" type="${mimeType}">`
  }
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (error) {
    console.error('Error in viewProxy:', error);
    res.status(500).send(`<html><body><p>Could not load file: ${error.message}</p></body></html>`);
  }
};


// Fetches a Cloudinary file server-side and streams it to the browser.
// Accepts an optional ?inline=true query param — when set, serves the file
// inline (Content-Disposition: inline) so the browser renders it in-tab.
// Without it (default) the file is served as an attachment (forced download).
//
// GET /api/system-announcements/download-proxy?url=<cloudinary_url>[&inline=true]
exports.downloadProxy = async (req, res) => {
  try {
    const { url, inline } = req.query;
    const serveInline = inline === 'true';

    if (!url || typeof url !== 'string') {
      return res.status(400).json({ message: 'url query parameter is required.' });
    }

    // Only proxy Cloudinary URLs belonging to this account
    if (!url.includes('cloudinary.com')) {
      return res.status(400).json({ message: 'Only Cloudinary URLs can be proxied.' });
    }

    // Extract the filename from the URL for Content-Disposition
    const urlPath = new URL(url).pathname;
    const segments = urlPath.split('/');
    const rawFilename = segments[segments.length - 1] || 'attachment';
    const filename = decodeURIComponent(rawFilename.split('?')[0]);

    // Determine content-type from the file extension
    const ext = filename.split('.').pop().toLowerCase();
    const mimeTypes = {
      pdf: 'application/pdf',
      doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      gif: 'image/gif',
      webp: 'image/webp',
    };
    const contentType = mimeTypes[ext] || 'application/octet-stream';
    const disposition = serveInline
      ? `inline; filename="${filename}"`
      : `attachment; filename="${filename}"`;

    // Fetch the file from Cloudinary server-side using built-in https
    const https = require('https');
    https.get(url, (upstream) => {
      // Follow redirects (Cloudinary may 301/302)
      if (upstream.statusCode >= 300 && upstream.statusCode < 400 && upstream.headers.location) {
        https.get(upstream.headers.location, (redirected) => {
          if (redirected.statusCode !== 200) {
            return res.status(redirected.statusCode).json({
              message: `Cloudinary returned HTTP ${redirected.statusCode}.`,
            });
          }
          res.setHeader('Content-Type', contentType);
          res.setHeader('Content-Disposition', disposition);
          if (redirected.headers['content-length']) {
            res.setHeader('Content-Length', redirected.headers['content-length']);
          }
          redirected.pipe(res);
        }).on('error', (err) => {
          console.error('Redirect fetch error:', err);
          res.status(500).json({ message: 'Failed to download file.' });
        });
        return;
      }

      if (upstream.statusCode !== 200) {
        return res.status(upstream.statusCode).json({
          message: `Cloudinary returned HTTP ${upstream.statusCode} for the requested file.`,
        });
      }

      // Set response headers
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', disposition);
      if (upstream.headers['content-length']) {
        res.setHeader('Content-Length', upstream.headers['content-length']);
      }

      // Stream the file to the client
      upstream.pipe(res);
    }).on('error', (err) => {
      console.error('Error fetching from Cloudinary:', err);
      res.status(500).json({ message: 'Failed to download file.', error: err.message });
    });
  } catch (error) {
    console.error('Error proxying download:', error);
    return res.status(500).json({ message: 'Failed to download file.', error: error.message });
  }
};

// ── CREATE ────────────────────────────────────────────────────────────────────
exports.createAnnouncement = async (req, res) => {
  try {
    const { title, departments, description, fileUrl } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Title is required.' });
    }

    const titleErr = validateTitle(title);
    if (titleErr) return res.status(400).json({ message: titleErr });

    // At least one of description or file URL must be provided
    const hasDescription = description && description.trim().length > 0;
    const hasFile = fileUrl && fileUrl.trim().length > 0;

    if (!hasDescription && !hasFile) {
      return res.status(400).json({
        message: 'Please provide either a description or upload a file for the announcement.',
      });
    }

    // Parse departments (may arrive as JSON string or already an array)
    let parsedDepartments = [];
    if (departments) {
      if (typeof departments === 'string') {
        try {
          parsedDepartments = JSON.parse(departments);
        } catch {
          parsedDepartments = [departments];
        }
      } else if (Array.isArray(departments)) {
        parsedDepartments = departments;
      }
    }

    // Validate each department ObjectId
    const validDepts = parsedDepartments.filter((id) =>
      mongoose.Types.ObjectId.isValid(id)
    );

    const announcementId = await generateAnnouncementId();
    const userId = req.user?.id || req.user?._id || null;

    const announcement = new SystemAnnouncement({
      announcementId,
      title: title.trim(),
      description: hasDescription ? description.trim() : '',
      fileUrl: hasFile ? fileUrl.trim() : null,
      departments: validDepts,
      createdBy: userId,
    });

    await announcement.save();

    await logAudit('CREATE_SYSTEM_ANNOUNCEMENT', req, `Created announcement: ${title.trim()}`);

    const populated = await SystemAnnouncement.findById(announcement._id)
      .populate('departments', 'departmentId name')
      .populate('createdBy', 'name email');

    // Fire-and-forget: fan-out system announcement notifications to relevant students
    (async () => {
      try {
        let students = [];
        const depts = populated.departments || [];
        if (depts.length === 0) {
          // No specific departments — notify all students
          students = await Student.find({}).limit(500).lean();
        } else {
          const deptNames = depts.map((d) => d.name).filter(Boolean);
          if (deptNames.length > 0) {
            students = await Student.find({
              degree: { $regex: deptNames.join('|'), $options: 'i' },
            }).limit(500).lean();
          }
        }
        for (const student of students) {
          if (!student.prn) continue;
          await createNotification(
            student.prn,
            'announcement',
            populated.title,
            populated.description || populated.title,
            { announcementId: populated._id, systemAnnouncementId: populated.announcementId }
          );
        }
      } catch (fanOutErr) {
        console.error('SystemAnnouncement fan-out notification error (non-fatal):', fanOutErr.message);
      }
    })();

    return res.status(201).json({
      message: 'System announcement created successfully.',
      announcement: populated,
    });
  } catch (error) {
    console.error('Error creating announcement:', error);
    return res.status(500).json({ message: 'Failed to create announcement.', error: error.message });
  }
};

// ── GET ALL (paginated) ───────────────────────────────────────────────────────
exports.getAllAnnouncements = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      department = '',
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    const filter = {};

    if (search && search.trim()) {
      filter.title = { $regex: search.trim(), $options: 'i' };
    }

    if (department && mongoose.Types.ObjectId.isValid(department)) {
      filter.departments = department;
    }

    const [announcements, total] = await Promise.all([
      SystemAnnouncement.find(filter)
        .populate('departments', 'departmentId name')
        .populate('createdBy', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      SystemAnnouncement.countDocuments(filter),
    ]);

    return res.status(200).json({
      announcements,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    });
  } catch (error) {
    console.error('Error fetching announcements:', error);
    return res.status(500).json({ message: 'Server error.', error: error.message });
  }
};

// ── GET SINGLE ────────────────────────────────────────────────────────────────
exports.getAnnouncementById = async (req, res) => {
  try {
    const { id } = req.params;

    let announcement = null;

    if (mongoose.Types.ObjectId.isValid(id)) {
      announcement = await SystemAnnouncement.findById(id)
        .populate('departments', 'departmentId name')
        .populate('createdBy', 'name email');
    } else {
      announcement = await SystemAnnouncement.findOne({
        announcementId: id.toUpperCase(),
      })
        .populate('departments', 'departmentId name')
        .populate('createdBy', 'name email');
    }

    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found.' });
    }

    return res.status(200).json(announcement);
  } catch (error) {
    console.error('Error fetching announcement:', error);
    return res.status(500).json({ message: 'Server error.', error: error.message });
  }
};

// ── UPDATE ────────────────────────────────────────────────────────────────────
exports.updateAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid announcement ID.' });
    }

    const announcement = await SystemAnnouncement.findById(id);
    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found.' });
    }

    const { title, departments, description, fileUrl } = req.body;

    if (title !== undefined) {
      if (!title.trim()) return res.status(400).json({ message: 'Title is required.' });
      const titleErr = validateTitle(title);
      if (titleErr) return res.status(400).json({ message: titleErr });
      announcement.title = title.trim();
    }

    if (description !== undefined) {
      announcement.description = description.trim();
    }

    // Handle file URL update — the browser uploads directly to Cloudinary and
    // sends back the resulting URL.  If a new URL is provided and differs from
    // the stored one, delete the old Cloudinary asset first.
    if (fileUrl !== undefined) {
      const newUrl = fileUrl ? fileUrl.trim() : null;
      if (newUrl !== announcement.fileUrl) {
        // Delete old Cloudinary asset if one exists
        if (announcement.fileUrl && announcement.fileUrl.includes('cloudinary')) {
          const { publicId, resourceType } = extractPublicIdAndType(announcement.fileUrl);
          if (publicId) {
            try {
              await cloudinary.uploader.destroy(publicId, { resource_type: resourceType }).catch(() => {});
            } catch (err) {
              console.warn('Cloudinary delete warning:', err.message);
            }
          }
        }
        announcement.fileUrl = newUrl;
      }
    }

    // Parse and update departments
    if (departments !== undefined) {
      let parsedDepartments = [];
      if (typeof departments === 'string') {
        try {
          parsedDepartments = JSON.parse(departments);
        } catch {
          parsedDepartments = [departments];
        }
      } else if (Array.isArray(departments)) {
        parsedDepartments = departments;
      }
      announcement.departments = parsedDepartments.filter((did) =>
        mongoose.Types.ObjectId.isValid(did)
      );
    }

    await announcement.save();

    await logAudit('UPDATE_SYSTEM_ANNOUNCEMENT', req, `Updated announcement: ${announcement.title}`);

    const populated = await SystemAnnouncement.findById(announcement._id)
      .populate('departments', 'departmentId name')
      .populate('createdBy', 'name email');

    return res.status(200).json({
      message: 'Announcement updated successfully.',
      announcement: populated,
    });
  } catch (error) {
    console.error('Error updating announcement:', error);
    return res.status(500).json({ message: 'Failed to update announcement.', error: error.message });
  }
};

// ── DELETE ────────────────────────────────────────────────────────────────────
exports.deleteAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid announcement ID.' });
    }

    const announcement = await SystemAnnouncement.findById(id);
    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found.' });
    }

    // Delete associated Cloudinary file if present
    if (announcement.fileUrl && announcement.fileUrl.includes('cloudinary')) {
      const { publicId, resourceType } = extractPublicIdAndType(announcement.fileUrl);
      if (publicId) {
        try {
          await cloudinary.uploader.destroy(publicId, { resource_type: resourceType }).catch(() => {});
        } catch (err) {
          console.warn('Cloudinary delete warning on record delete:', err.message);
        }
      }
    }

    await SystemAnnouncement.findByIdAndDelete(id);

    await logAudit(
      'DELETE_SYSTEM_ANNOUNCEMENT',
      req,
      `Deleted announcement: ${announcement.title} (${announcement.announcementId})`
    );

    return res.status(200).json({ message: 'Announcement deleted successfully.' });
  } catch (error) {
    console.error('Error deleting announcement:', error);
    return res.status(500).json({ message: 'Failed to delete announcement.', error: error.message });
  }
};

// ── UNREAD COUNT ──────────────────────────────────────────────────────────────
// GET /api/system-announcements/unread-count
// Returns the number of announcements the authenticated user has not yet read.
exports.getUnreadCount = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorised.' });
    }

    const count = await SystemAnnouncement.countDocuments({
      readBy: { $not: { $elemMatch: { $eq: new mongoose.Types.ObjectId(userId) } } },
    });

    return res.status(200).json({ unreadCount: count });
  } catch (error) {
    console.error('Error fetching unread count:', error);
    return res.status(500).json({ message: 'Server error.', error: error.message });
  }
};

// ── MARK AS READ ──────────────────────────────────────────────────────────────
// PATCH /api/system-announcements/:id/read
// Adds the authenticated user to the readBy array of a single announcement.
exports.markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ message: 'Unauthorised.' });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid announcement ID.' });
    }

    // $addToSet prevents duplicate entries
    await SystemAnnouncement.findByIdAndUpdate(
      id,
      { $addToSet: { readBy: new mongoose.Types.ObjectId(userId) } },
      { new: false }
    );

    return res.status(200).json({ message: 'Marked as read.' });
  } catch (error) {
    console.error('Error marking announcement as read:', error);
    return res.status(500).json({ message: 'Server error.', error: error.message });
  }
};

// ── MARK ALL AS READ ──────────────────────────────────────────────────────────
// PATCH /api/system-announcements/mark-all-read
// Adds the authenticated user to the readBy array of every announcement.
exports.markAllAsRead = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorised.' });
    }

    await SystemAnnouncement.updateMany(
      { readBy: { $not: { $elemMatch: { $eq: new mongoose.Types.ObjectId(userId) } } } },
      { $addToSet: { readBy: new mongoose.Types.ObjectId(userId) } }
    );

    return res.status(200).json({ message: 'All notifications marked as read.' });
  } catch (error) {
    console.error('Error marking all as read:', error);
    return res.status(500).json({ message: 'Server error.', error: error.message });
  }
};
