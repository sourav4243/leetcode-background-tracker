const mongoose = require("mongoose");

const DailySummarySchema = new mongoose.Schema({
  date: {
    type: String, // Format: YYYY-MM-DD
    required: true,
    unique: true,
    index: true,
  },
  total_seconds: {
    type: Number,
    default: 0,
  },
  session_count: {
    type: Number,
    default: 0,
  },
  first_session_start: {
    type: Date,
    default: null,
  },
  last_session_end: {
    type: Date,
    default: null,
  },
  has_activity: {
    type: Boolean,
    default: false,
  },
}, {
  timestamps: true,
});

// Index for fast date-range queries
DailySummarySchema.index({ date: -1 });

module.exports = mongoose.model("DailySummary", DailySummarySchema);
