const express = require("express");
const router = express.Router();
const c = require("../controllers/report.controller");

router.get("/summary", c.getSummary);
router.get("/pdf", c.getPdf);
router.get("/credit", c.getCredit);
router.get("/credit/pdf", c.getCreditPdf);
router.get("/purchases", c.getPurchases);
router.post("/save-day", c.saveDay);
router.get("/saved", c.listSaved);

module.exports = router;
