const express = require("express");
const router = express.Router();
const DailySession = require("../models/DailySession");
const DailySummary = require("../models/DailySummary");
const UserState = require("../models/UserState");
const { v4: uuidv4 } = require("uuid");

// Helper function to get today's date in YYYY-MM-DD format
const getTodayDate = () => {
  return new Date().toISOString().split("T")[0];
};

// Helper function to update daily summary
const updateDailySummary = async (date) => {
  const completedSessions = await DailySession.find({
    date,
    is_complete: true,
  });

  const totalSeconds = completedSessions.reduce(
    (sum, session) => sum + session.duration_seconds,
    0
  );

  const sessionCount = completedSessions.length;

  let firstSessionStart = null;
  let lastSessionEnd = null;

  if (completedSessions.length > 0) {
    completedSessions.sort((a, b) => a.start_time - b.start_time);
    firstSessionStart = completedSessions[0].start_time;
    lastSessionEnd = completedSessions[completedSessions.length - 1].end_time;
  }

  await DailySummary.findOneAndUpdate(
    { date },
    {
      total_seconds: totalSeconds,
      session_count: sessionCount,
      first_session_start: firstSessionStart,
      last_session_end: lastSessionEnd,
      has_activity: totalSeconds > 0,
    },
    { upsert: true, new: true }
  );
};

// POST - Update activity state
router.post("/", async (req, res) => {
  try {
    const { total_active_seconds, is_active_now } = req.body;
    const today = getTodayDate();

    // Get or create user state
    let userState = await UserState.findOne({ state_id: "primary" });
    if (!userState) {
      userState = new UserState({
        state_id: "primary",
        total_active_ms: total_active_seconds * 1000,
        is_active_now: false,
      });
    }

    const wasActive = userState.is_active_now;

    // Detect session start: false → true
    if (!wasActive && is_active_now) {
      // Clean up any dangling session references
      if (userState.current_session_id) {
        const danglingSession = await DailySession.findOne({
          session_id: userState.current_session_id,
          is_complete: false,
        });
        
        if (danglingSession) {
          danglingSession.end_time = new Date();
          danglingSession.duration_seconds = Math.floor(
            (danglingSession.end_time - danglingSession.start_time) / 1000
          );
          danglingSession.is_complete = true;
          danglingSession.interrupted_by_restart = true;
          await danglingSession.save();
          console.log(`Cleaned up dangling session: ${userState.current_session_id}`);
          
          await updateDailySummary(danglingSession.date);
        }
      }
      
      const sessionId = uuidv4();
      const newSession = new DailySession({
        session_id: sessionId,
        start_time: new Date(),
        date: today,
        is_complete: false,
      });
      await newSession.save();

      userState.current_session_id = sessionId;
      console.log(`New session started: ${sessionId}`);
    }

    // Detect session end: true → false
    if (wasActive && !is_active_now) {
      if (userState.current_session_id) {
        const currentSession = await DailySession.findOne({
          session_id: userState.current_session_id,
        });

        if (currentSession) {
          currentSession.end_time = new Date();
          currentSession.duration_seconds = Math.floor(
            (currentSession.end_time - currentSession.start_time) / 1000
          );
          currentSession.is_complete = true;
          await currentSession.save();

          console.log(
            `Session ended: ${userState.current_session_id}, duration: ${currentSession.duration_seconds}s`
          );

          // Update daily summary
          await updateDailySummary(today);
        }

        userState.current_session_id = null;
      }
    }

    // Handle ongoing sessions: update last_seen
    if (is_active_now && userState.current_session_id) {
      await DailySession.findOneAndUpdate(
        { session_id: userState.current_session_id },
        { last_seen: new Date() }
      );
    }

    // Update user state
    userState.total_active_ms = total_active_seconds * 1000;
    userState.is_active_now = is_active_now;
    userState.last_update = new Date();
    await userState.save();

    res.json({
      ok: true,
      total_active_seconds: Math.floor(userState.total_active_ms / 1000),
    });
  } catch (error) {
    console.error("POST error:", error);
    res.status(500).json({ error: error.message });
  }
});

// GET - Retrieve today's activity
router.get("/", async (req, res) => {
  try {
    const today = getTodayDate();

    // Get user state
    const userState = await UserState.findOne({ state_id: "primary" });

    // Get today's summary
    let todaySummary = await DailySummary.findOne({ date: today });
    if (!todaySummary) {
      todaySummary = {
        date: today,
        total_seconds: 0,
        session_count: 0,
        first_session_start: null,
        last_session_end: null,
        has_activity: false,
      };
    }

    // Get today's sessions
    const todaySessions = await DailySession.find({ date: today }).sort({
      start_time: -1,
    });

    res.json({
      total_active_seconds: userState
        ? Math.floor(userState.total_active_ms / 1000)
        : 0,
      is_active_now: userState ? userState.is_active_now : false,
      last_update: userState ? userState.last_update : null,
      daily_active_seconds: todaySummary.total_seconds || 0,
      daily_summary: todaySummary,
      sessions_today: todaySessions.map((s) => ({
        session_id: s.session_id,
        start_time: s.start_time,
        end_time: s.end_time,
        duration_seconds: s.duration_seconds,
        is_complete: s.is_complete,
      })),
    });
  } catch (error) {
    console.error("GET error:", error);
    res.status(500).json({ error: error.message });
  }
});

// GET /history - Retrieve historical daily summaries
router.get("/history", async (req, res) => {
  try {
    const { start_date, end_date } = req.query;

    // Default to last 30 days if no date range provided
    let startDate = start_date;
    let endDate = end_date || getTodayDate();

    if (!startDate) {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      startDate = thirtyDaysAgo.toISOString().split("T")[0];
    }

    const summaries = await DailySummary.find({
      date: { $gte: startDate, $lte: endDate },
    }).sort({ date: 1 });

    res.json({
      start_date: startDate,
      end_date: endDate,
      data: summaries,
    });
  } catch (error) {
    console.error("GET /history error:", error);
    res.status(500).json({ error: error.message });
  }
});

// GET /sessions - Retrieve individual sessions for a specific date
router.get("/sessions", async (req, res) => {
  try {
    const { date } = req.query;
    const targetDate = date || getTodayDate();

    const sessions = await DailySession.find({ date: targetDate }).sort({
      start_time: 1,
    });

    res.json({
      date: targetDate,
      session_count: sessions.length,
      sessions: sessions.map((s) => ({
        session_id: s.session_id,
        start_time: s.start_time,
        end_time: s.end_time,
        duration_seconds: s.duration_seconds,
        is_complete: s.is_complete,
        interrupted_by_restart: s.interrupted_by_restart,
      })),
    });
  } catch (error) {
    console.error("GET /sessions error:", error);
    res.status(500).json({ error: error.message });
  }
});

// GET /stats - Retrieve aggregated statistics
router.get("/stats", async (req, res) => {
  try {
    const today = getTodayDate();

    // Get all summaries sorted by date
    const allSummaries = await DailySummary.find({}).sort({ date: -1 });

    // Calculate total days active
    const totalDaysActive = allSummaries.filter((s) => s.has_activity).length;

    // Calculate current streak
    let currentStreak = 0;
    const sortedDesc = [...allSummaries].sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    for (const summary of sortedDesc) {
      if (summary.has_activity) {
        currentStreak++;
      } else {
        break;
      }
    }

    // Calculate average daily time (only counting active days)
    const activeSummaries = allSummaries.filter((s) => s.has_activity);
    const avgDailySeconds = activeSummaries.length > 0
      ? activeSummaries.reduce((sum, s) => sum + s.total_seconds, 0) /
        activeSummaries.length
      : 0;

    // Find longest session
    const allCompleteSessions = await DailySession.find({
      is_complete: true,
    }).sort({ duration_seconds: -1 }).limit(1);

    const longestSession = allCompleteSessions.length > 0
      ? {
          duration_seconds: allCompleteSessions[0].duration_seconds,
          date: allCompleteSessions[0].date,
          start_time: allCompleteSessions[0].start_time,
        }
      : null;

    // Calculate total time across all days
    const totalSeconds = allSummaries.reduce(
      (sum, s) => sum + s.total_seconds,
      0
    );

    // Get last 7 days total
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const last7DaysDate = sevenDaysAgo.toISOString().split("T")[0];

    const last7DaysSummaries = await DailySummary.find({
      date: { $gte: last7DaysDate },
    });
    const last7DaysTotal = last7DaysSummaries.reduce(
      (sum, s) => sum + s.total_seconds,
      0
    );

    // Get current month total
    const currentMonth = today.substring(0, 7); // YYYY-MM
    const currentMonthSummaries = await DailySummary.find({
      date: { $regex: `^${currentMonth}` },
    });
    const currentMonthTotal = currentMonthSummaries.reduce(
      (sum, s) => sum + s.total_seconds,
      0
    );

    res.json({
      total_days_active: totalDaysActive,
      current_streak: currentStreak,
      average_daily_seconds: Math.floor(avgDailySeconds),
      longest_session: longestSession,
      total_seconds_all_time: totalSeconds,
      last_7_days_total_seconds: last7DaysTotal,
      current_month_total_seconds: currentMonthTotal,
    });
  } catch (error) {
    console.error("GET /stats error:", error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
