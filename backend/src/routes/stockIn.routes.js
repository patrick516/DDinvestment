// Router groups the URLs for deliveries
const express = require("express");
const router = express.Router();
// The functions that do the work
const c = require("../controllers/stockIn.controller");

router.get("/", c.getStockIns);
router.post("/", c.createStockIn);

module.exports = router;
