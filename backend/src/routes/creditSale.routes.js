const router = require("express").Router();
const c = require("../controllers/creditSale.controller");

// Both roles: attendants record loan sales and payments too
router.get("/", c.list);
router.post("/payments", c.pay);

module.exports = router;
