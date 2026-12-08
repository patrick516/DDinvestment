const express = require("express");
const router = express.Router();
const c = require("../controllers/settings.controller");
const { allow } = require("../middleware/auth");

// Mounted with protect in server.js, so req.user is already set
router.get("/", c.getSettings);
router.put("/", allow("owner"), c.updateSettings);

module.exports = router;
