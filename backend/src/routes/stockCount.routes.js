// Router groups the URLs for counts
const express = require("express");
const router = express.Router();
// The functions that do the work
const c = require("../controllers/stockCount.controller");

router.get("/", c.getStockCounts);
router.post("/", c.createStockCount);

module.exports = router;
