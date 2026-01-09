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
    const incompleteSessions = await DailySession.find({
      is_complete: false,
      interrupted_by_restart: false,
    });

    if (incompleteSessions.length > 0) {
      console.log(`Found ${incompleteSessions.length} incomplete session(s) from previous run`);
      
      for (const session of incompleteSessions) {
        session.interrupted_by_restart = true;
        await session.save();
      }
      
      console.log("Marked incomplete sessions as interrupted");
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