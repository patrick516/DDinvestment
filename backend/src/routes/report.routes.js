const express = require("express");
const router = express.Router();
const c = require("../controllers/report.controller");

router.get("/summary", c.getSummary);
router.get("/pdf", c.getPdf);

module.exports = router;
