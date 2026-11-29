const express = require('express');
const router = express.Router();
const feePaymentController = require('../controllers/feePaymentController');
const verifyToken = require('../middleware/verifyToken');

// All fee routes require authentication
router.use(verifyToken);

// List fee records with pagination, search, status filtering, and overall summary metrics
router.get('/', feePaymentController.getFeeRecords);

// Create payment order (must be before /:id to avoid route conflict)
router.post('/create-order', feePaymentController.createPaymentOrder);

// Verify and record successful payment
router.post('/verify-payment', feePaymentController.verifyPayment);
router.post('/verify', feePaymentController.verifyPayment);

// Record failed payment attempt
router.post('/record-failure', feePaymentController.recordFailedPayment);

// Get receipt by transaction ID / receipt number (must be before /:id)
router.get('/receipt/:identifier', feePaymentController.getReceipt);

// Get single fee record by ID
router.get('/:id', feePaymentController.getFeeRecordById);

module.exports = router;
