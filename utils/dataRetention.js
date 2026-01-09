const DailySession = require("../models/DailySession");

/**
 * Data Retention Utility
 * Automatically clean up old detailed session data while preserving daily summaries
 * 
 * Recommended: Run this as a daily cron job or scheduled task
 */

/**
 * Delete detailed sessions older than the specified number of days
 * Daily summaries are preserved for historical data
 * @param {number} retentionDays - Number of days to keep detailed sessions (default: 90)
 */
const cleanupOldSessions = async (retentionDays = 90) => {
  try {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
    const cutoffDateString = cutoffDate.toISOString().split("T")[0];

    const result = await DailySession.deleteMany({
      date: { $lt: cutoffDateString },
    });

    console.log(`Cleanup: Deleted ${result.deletedCount} sessions older than ${retentionDays} days`);
    return result.deletedCount;
  } catch (error) {
    console.error("Error during session cleanup:", error);
    throw error;
  }
};

/**
 * Get storage statistics
 * @returns {Object} Database size information
 */
const getStorageStats = async () => {
  try {
    const totalSessions = await DailySession.countDocuments();
    const incompleteSessions = await DailySession.countDocuments({
      is_complete: false,
    });
    const interruptedSessions = await DailySession.countDocuments({
      interrupted_by_restart: true,
    });

    return {
      total_sessions: totalSessions,
      incomplete_sessions: incompleteSessions,
      interrupted_sessions: interruptedSessions,
    };
  } catch (error) {
    console.error("Error getting storage stats:", error);
    throw error;
  }
};

module.exports = {
  cleanupOldSessions,
  getStorageStats,
};
