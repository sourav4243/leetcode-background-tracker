const mongoose = require("mongoose");

const DailySessionSchema = new mongoose.Schema({
  session_id: {
    type: String,
    required: true,
    unique: true,
  },
  start_time: {
    type: Date,
    required: true,
  },
  end_time: {
    type: Date,
    default: null,
  },
  duration_seconds: {
    type: Number,
    default: 0,
  },
  date: {
    type: String, // Format: YYYY-MM-DD
    required: true,
    index: true,
  },
  is_complete: {
    type: Boolean,
    default: false,
  },
  interrupted_by_restart: {
    type: Boolean,
    default: false,
  },
  last_seen: {
    type: Date,
    default: Date.now,
  },
}, {
  timestamps: true,
});

// Index for fast date-based queries
DailySessionSchema.index({ date: 1, start_time: -1 });

module.exports = mongoose.model("DailySession", DailySessionSchema);
