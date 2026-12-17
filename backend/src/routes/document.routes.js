const router = require("express").Router();
const c = require("../controllers/document.controller");

// Owner only: the archive of every quotation, receipt and invoice
router.get("/", c.list);

module.exports = router;
