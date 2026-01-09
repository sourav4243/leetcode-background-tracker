const mongoose = require("mongoose");

const UserStateSchema = new mongoose.Schema({
  state_id: {
    type: String,
    required: true,
    default: "primary",
    unique: true,
  },
  total_active_ms: {
    type: Number,
    default: 0,
  },
  is_active_now: {
    type: Boolean,
    default: false,
  },
  current_session_id: {
    type: String,
    default: null,
  },
  last_update: {
    type: Date,
    default: Date.now,
  },
}, {
  timestamps: true,
});

module.exports = mongoose.model("UserState", UserStateSchema);
