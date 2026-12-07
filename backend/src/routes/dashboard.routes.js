const express = require("express");
const router = express.Router();
const c = require("../controllers/dashboard.controller");

router.get("/", c.getDashboard);

module.exports = router;
