const express = require("express");
const router = express.Router();
const c = require("../controllers/upload.controller");

router.get("/signature", c.getSignature);

module.exports = router;
