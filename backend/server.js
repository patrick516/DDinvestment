require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const connectDB = require("./src/config/db");
const { protect, allow } = require("./src/middleware/auth");
const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors());
app.use(morgan("dev"));
app.use(express.json());

app.use("/api/auth", require("./src/routes/auth.routes"));
app.use("/api/products", protect, require("./src/routes/product.routes"));
app.use("/api/sales", protect, require("./src/routes/sale.routes"));
app.use("/api/uploads", protect, require("./src/routes/upload.routes"));
app.use("/api/stock-in", protect, require("./src/routes/stockIn.routes"));
app.use("/api/stock-count", protect, require("./src/routes/stockCount.routes"));
app.use(
  "/api/reports",
  protect,
  allow("owner"),
  require("./src/routes/report.routes"),
);
app.get("/health", (req, res) => {
  res.json({ status: "OK", time: new Date().toISOString() });
});

// If no route matched above, answer with a 404 message
app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

// Catch any error thrown in the app and answer with a clean message
app.use((err, req, res, next) => {
  console.error("Server error:", err);
  res.status(err.status || 500).json({ success: false, message: err.message });
});

// First connect to the database, and only then start the server
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
});
