require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/database");
const auth = require("./middleware/auth");

const app = express();

// Connect to MongoDB
connectDB();

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/leetcode", auth, require("./routes/leetcode"));

// Handle incomplete sessions on startup
const handleIncompleteSessionsOnStartup = async () => {
  try {
    const DailySession = require("./models/DailySession");
    const DailySummary = require("./models/DailySummary");
    
    const incompleteSessions = await DailySession.find({
      is_complete: false,
      interrupted_by_restart: false,
    });

    if (incompleteSessions.length > 0) {
      console.log(`Found ${incompleteSessions.length} incomplete session(s) from previous run`);
      
      const datesAffected = new Set();
      
      for (const session of incompleteSessions) {
        // Calculate duration from start_time to last_seen (or current time)
        const endTime = session.last_seen || new Date();
        session.end_time = endTime;
        session.duration_seconds = Math.floor(
          (endTime - session.start_time) / 1000
        );
        session.is_complete = true;
        session.interrupted_by_restart = true;
        await session.save();
        
        datesAffected.add(session.date);
        console.log(`Completed interrupted session ${session.session_id}: ${session.duration_seconds}s`);
      }
      
      // Update daily summaries for affected dates
      for (const date of datesAffected) {
        const completedSessions = await DailySession.find({
          date,
          is_complete: true,
        });

        const totalSeconds = completedSessions.reduce(
          (sum, session) => sum + session.duration_seconds,
          0
        );

        await DailySummary.findOneAndUpdate(
          { date },
          {
            total_seconds: totalSeconds,
            session_count: completedSessions.length,
            has_activity: totalSeconds > 0,
          },
          { upsert: true }
        );
        console.log(`Updated summary for ${date}: ${totalSeconds}s`);
      }
    }
  } catch (error) {
    console.error("Error handling incomplete sessions:", error);
  }
};

// Start server
const PORT = process.env.PORT || 3001;
app.listen(PORT, async () => {
  console.log(`Backend running on port ${PORT}`);
  await handleIncompleteSessionsOnStartup();
});