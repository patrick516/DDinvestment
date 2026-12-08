const express = require("express");
const router = express.Router();
const c = require("../controllers/sale.controller");
const { allow } = require("../middleware/auth");

router.post("/", c.createSale);
router.get("/by-seller", allow("owner"), c.bySeller);

module.exports = router;
