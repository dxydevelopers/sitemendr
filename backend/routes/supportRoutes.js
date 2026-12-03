const express = require('express');
const router = express.Router();
const supportController = require('../controllers/supportController');
const { optionalAuth, authenticate } = require('../middleware/auth');
const multer = require('multer');

const supportAttachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']);
    callback(allowed.has(file.mimetype) ? null : new Error('Only images and PDF files are supported.'), allowed.has(file.mimetype));
  }
});
const handleSupportAttachmentUpload = (req, res, next) => supportAttachmentUpload.single('file')(req, res, error => {
  if (!error) return next();
  const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  return res.status(status).json({ success: false, message: error.code === 'LIMIT_FILE_SIZE' ? 'Files must be 5 MB or smaller.' : 'Choose an image or PDF file.' });
});

// AI Chat
router.get('/live-chat/prompts', supportController.getLiveChatPrompts);
router.post('/chat', optionalAuth, supportController.chatWithSupport);
router.post('/live-chat/session', optionalAuth, supportController.createLiveChatSession);
router.post('/live-chat/guest-access', supportController.exchangeGuestChatAccess);
router.get('/live-chat/history', authenticate, supportController.getClientChatHistory);
router.post('/live-chat/:chatId/attachments', optionalAuth, handleSupportAttachmentUpload, supportController.uploadLiveChatAttachment);
router.get('/live-chat/attachments/:attachmentId', supportController.downloadLiveChatAttachment);

module.exports = router;
