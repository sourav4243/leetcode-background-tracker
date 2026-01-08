const express = require("express");
const cors = require("cors");
const auth = require("./middleware/auth");

const app = express();
app.use(cors());
app.use(express.json());

app.use("/api/leetcode", auth, require("./routes/leetcode"));

app.listen(3001, () => console.log("Backend running"));