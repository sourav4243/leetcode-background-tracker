const express = require("express");
const router = express.Router();

let state = {
  total_active_seconds: 0,
  is_active_now: false,
  last_update: null
};

router.post("/", (req, res) => {
  state.total_active_seconds = req.body.total_active_seconds;
  state.is_active_now = req.body.is_active_now;
  state.last_update = new Date();
  res.json({ ok: true });
});

router.get("/", (req, res) => {
  res.json(state);
});

module.exports = router;
