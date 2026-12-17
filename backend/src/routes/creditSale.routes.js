const router = require("express").Router();
const { allow } = require("../middleware/auth");
const c = require("../controllers/creditSale.controller");

// Both roles: attendants record sales and payments too
router.get("/", c.list);
router.post("/payments", c.pay);
// Only the owner can cross a balance out
router.post("/:id/waive", allow("owner"), c.waive);

module.exports = router;
