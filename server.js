const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.static("./")); // Serve the frontend files like index.html, style.css, script.js

// Endpoint to fetch API key safely
app.get("/api/key", (req, res) => {
  if (process.env.OMDB_API_KEY) {
    res.json({ apiKey: process.env.OMDB_API_KEY });
  } else {
    res.status(500).json({ error: "API key not configured on server" });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(
    `Please access the app via this URL to ensure API keys are fetched correctly.`,
  );
});
