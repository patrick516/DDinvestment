const express = require("express");
const router = express.Router();
const c = require("../controllers/sale.controller");

router.post("/", c.createSale);

module.exports = router;
