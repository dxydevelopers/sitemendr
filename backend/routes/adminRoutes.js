const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const adminController = require('../controllers/admin');
const blogController = require('../controllers/blogController');
const analyticsController = require('../controllers/analyticsController');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validator');
const logger = require('../config/logger');
const repairController = require('../controllers/repairController');
const supportController = require('../controllers/supportController');

// All admin routes require authentication and admin role
router.use((req, res, next) => {
  logger.info(`Admin route accessed: ${req.method} ${req.path}`);
  next();
});
router.use(authenticate);
router.use(requireAdmin);

// Dashboard statistics
router.get('/dashboard/stats', adminController.getAdminStats);

// Lead management
router.get('/leads', adminController.getLeads);
router.get('/leads/:id', adminController.getLead);
router.put('/leads/:id/status', [
  body('status').notEmpty().withMessage('Status is required'),
  validate
], adminController.updateLeadStatus);
router.delete('/leads/:id', adminController.deleteLead);

// User management
router.delete('/users/:id', adminController.deleteUser);
router.get('/users', adminController.getUsers);
router.get('/users/:id', adminController.getUserDetails);
router.post('/users/:id/password-setup', adminController.sendClientPasswordSetup);
router.put('/users/:id/role', [
  body('role').isIn(['user', 'admin', 'client']).withMessage('Invalid role'),
  validate
], adminController.updateUserRole);
router.put('/users/:id/ban', adminController.toggleUserBan);

// Assessment overview
router.get('/assessments', adminController.getAssessments);
router.delete('/assessments/:id', adminController.deleteAssessment);

// Build request management
router.get('/project-requests', adminController.getProjectRequests);
router.post('/project-requests', adminController.createAdminBuildProject);
router.put('/project-requests/:id/meeting-details', adminController.updateAdminMeetingDetails);
router.post('/repair/requests/:id/diagnosis-fee', repairController.setRepairDiagnosisFee);
router.post('/repair/requests/:id/proposal', repairController.sendRepairProposal);
router.post('/repair/requests/:id/review', repairController.submitRepairForReview);
router.post('/repair/requests/:id/status', repairController.updateRepairStatus);
router.post('/repair/requests/:id/cancellation/:messageId', repairController.decideRepairCancellation);
router.post('/repair/requests/:id/cancellation-refund', repairController.recordRepairCancellationRefund);
router.post('/project-requests/:id/performance-quote', adminController.createPerformanceQuote);
router.get('/project-requests/:id/performance-scans', adminController.getPerformanceScansForRequest);
router.get('/performance/availability', adminController.getPerformanceAvailabilityOverview);
router.post('/project-requests/:id/performance-review', adminController.submitPerformanceForReview);
router.put('/project-requests/:id', adminController.updateProjectRequest);
router.get('/project-requests/:id/conversation', adminController.getProjectConversation);
router.post('/project-requests/:id/conversation', adminController.createProjectConversationMessage);
router.post('/project-requests/:id/lifecycle-request/:messageId/decision', adminController.decideProjectLifecycleRequest);
router.post('/project-requests/:id/cancellation-refund', adminController.recordCancellationRefund);
router.get('/project-requests/:id/review-chat', adminController.getReviewChatMessages);
router.post('/project-requests/:id/review-chat', adminController.createReviewChatMessage);
router.get('/project-requests/:id/handoff-chat', adminController.getHandoffChatMessages);
router.post('/project-requests/:id/handoff-chat', adminController.createHandoffChatMessage);
router.post('/project-requests/:id/build-milestones/defaults', adminController.createDefaultBuildMilestones);
router.put('/project-requests/:id/build-milestones/:milestoneId', adminController.updateBuildMilestone);
router.post('/project-requests/:id/studio/tasks', adminController.createStudioTask);
router.put('/project-requests/:id/studio/tasks/:taskId', adminController.updateStudioTask);
router.delete('/project-requests/:id/studio/tasks/:taskId', adminController.deleteStudioTask);
router.post('/project-requests/:id/studio/links', adminController.createStudioLink);
router.put('/project-requests/:id/studio/links/:linkId', adminController.updateStudioLink);
router.post('/project-requests/:id/studio/blockers', adminController.createStudioBlocker);
router.put('/project-requests/:id/studio/blockers/:blockerId', adminController.updateStudioBlocker);
router.post('/project-requests/:id/studio/updates', adminController.createStudioUpdate);

// Client resource library
router.get('/resources', adminController.getAdminResources);
router.post('/resources', adminController.createAdminResource);
router.put('/resources/:id', adminController.updateAdminResource);
router.delete('/resources/:id', adminController.deleteAdminResource);

// Subscription & Template management
router.get('/subscriptions', adminController.getSubscriptions);
router.get('/addon-purchases', adminController.getAddonPurchases);
router.patch('/subscriptions/:siteId/addons/:addonId/fulfillment', adminController.updateAddonFulfillment);
router.delete('/subscriptions/:id', adminController.deleteSubscription);
router.post('/subscriptions/:id/generate', adminController.triggerAIGeneration);
router.get('/subscriptions/:id/template', adminController.getTemplate);
router.put('/subscriptions/:id/template', [
  body('html').notEmpty().withMessage('HTML content is required'),
  validate
], adminController.updateTemplate);
router.post('/subscriptions/:id/deploy', adminController.deployTemplate);
router.put('/subscriptions/:id/review', adminController.updateSubscriptionReview);

// Milestone management
router.get('/milestones/:subscriptionId', adminController.getSubscriptionMilestones);
router.post('/milestones', [
  body('subscriptionId').notEmpty().withMessage('Subscription ID is required'),
  body('title').notEmpty().withMessage('Title is required'),
  body('description').notEmpty().withMessage('Description is required'),
  validate
], adminController.createMilestone);
router.put('/milestones/:id', adminController.updateMilestone);
router.delete('/milestones/:id', adminController.deleteMilestone);

// Enforcement Settings
router.get('/support-chat/knowledge', adminController.getSupportChatKnowledge);
router.put('/support-chat/knowledge', adminController.updateSupportChatKnowledge);
router.post('/support-chat/preview', rateLimit({ windowMs: 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Preview limit reached. Wait a minute and try again.' } }), supportController.previewSupportChatKnowledge);
router.get('/support-chat/prompts', adminController.getSupportChatPrompts);
router.put('/support-chat/prompts', adminController.updateSupportChatPrompts);
router.get('/settings/enforcement', adminController.getEnforcementSettings);
router.put('/settings/enforcement', adminController.updateEnforcementSettings);

// Automation triggers
router.post('/automation/suspension-check', adminController.runSuspensionCheck);
router.post('/automation/dns-verify', adminController.runDNSVerification);
router.post('/security/scan', adminController.runSecurityScan);

// Blog management
router.get('/blog', blogController.getAllPosts);
router.post('/blog', blogController.createPost);
router.put('/blog/:id', blogController.updatePost);
router.delete('/blog/:id', blogController.deletePost);

// Analytics
router.get('/analytics', analyticsController.getDashboardAnalytics);
router.get('/analytics/traffic', analyticsController.getWebsiteTrafficAnalytics);
router.get('/analytics/export', analyticsController.exportAnalytics);

// System & Moderation
router.get('/system/health', adminController.getSystemHealth);
router.get('/comments', adminController.getComments);
router.put('/comments/:id/status', adminController.updateCommentStatus);
router.delete('/comments/:id', adminController.deleteComment);

router.get('/transactions', adminController.getAllTransactions);
router.get('/billing-overview', adminController.getBillingOverview);

module.exports = router;
