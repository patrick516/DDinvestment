require("dotenv").config();
process.env.TZ = "Africa/Blantyre";
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const connectDB = require("./src/config/db");
const Product = require("./src/models/Product");
const { protect, allow } = require("./src/middleware/auth");
const { hideCost } = require("./src/middleware/hideCost");
const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT || 5000;

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
// Read allowed origins from .env (comma separated) and clean them up
const allowedOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (Postman, curl, server-to-server, health checks)
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`CORS blocked origin: ${origin}`));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
  maxAge: 86400,
};

app.use(cors(corsOptions));
app.use(morgan("dev"));
app.use(express.json());

app.use("/api/auth", require("./src/routes/auth.routes"));
app.use("/api/settings", protect, require("./src/routes/settings.routes"));
app.use(
  "/api/products",
  protect,
  hideCost,
  require("./src/routes/product.routes"),
);
app.use("/api/sales", protect, hideCost, require("./src/routes/sale.routes"));
// Loan sales and payments: both roles. Documents archive: owner only.
app.use(
  "/api/credit-sales",
  protect,
  require("./src/routes/creditSale.routes"),
);
app.use(
  "/api/documents",
  protect,
  allow("owner"),
  require("./src/routes/document.routes"),
);
app.use(
  "/api/uploads",
  protect,
  allow("owner"),
  require("./src/routes/upload.routes"),
);
app.use(
  "/api/stock-in",
  protect,
  allow("owner"),
  require("./src/routes/stockIn.routes"),
);
app.use(
  "/api/stock-count",
  protect,
  allow("owner"),
  require("./src/routes/stockCount.routes"),
);
app.use(
  "/api/reports",
  protect,
  allow("owner"),
  require("./src/routes/report.routes"),
);
// El libro de pérdidas y los planes de precios solo los ve el dueño
app.use(
  "/api/losses",
  protect,
  allow("owner"),
  require("./src/routes/loss.routes"),
);
app.use(
  "/api/dashboard",
  protect,
  hideCost,
  require("./src/routes/dashboard.routes"),
);
app.get("/health", (req, res) => {
  res.json({ status: "OK", time: new Date().toISOString() });
});

// If no route matched above, answer with a 404 message
app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

app.use((err, req, res, next) => {
  console.error("Server error:", err);
  const status = err.message?.startsWith("CORS blocked")
    ? 403
    : err.status || 500;
  res.status(status).json({ success: false, message: err.message });
});
// First connect to the database, and only then start the server
connectDB().then(async () => {
  // Items saved before the shots feature have no open pool stored at all.
  // Give them an empty one, or shot sales on those items cannot match.
  try {
    await Product.updateMany(
      { openShots: { $exists: false } },
      { $set: { openShots: 0 } },
    );
    await Product.updateMany(
      { shotLayers: { $exists: false } },
      { $set: { shotLayers: [] } },
    );
  } catch (err) {
    console.error("Could not fix open shot pools:", err.message);
  }
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
});
