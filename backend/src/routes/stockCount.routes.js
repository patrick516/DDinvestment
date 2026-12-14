// Router groups the URLs for counts
const express = require("express");
const router = express.Router();
// The functions that do the work
const c = require("../controllers/stockCount.controller");

router.get("/", c.getStockCounts);
// What the shelf should have held on a given day, for the count form
router.get("/expected", c.getExpected);
router.post("/", c.createStockCount);

module.exports = router;
