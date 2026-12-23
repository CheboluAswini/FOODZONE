const express = require('express');
const { loginAdmin, registerAdmin } = require('../controllers/adminController');
const authMiddleware = require('../middleware/auth');
const adminAuth = require('../middleware/adminAuth');

const router = express.Router();

router.post('/login', loginAdmin);
router.post('/register', authMiddleware, adminAuth, registerAdmin);

module.exports = router;