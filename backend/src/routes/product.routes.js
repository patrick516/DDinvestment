const express = require("express");
const router = express.Router();

const c = require("../controllers/product.controller");

const { allow } = require("../middleware/auth");

// The barcode and low-stock routes must come before anything with :id
router.get("/barcode/:code", c.getByBarcode);
router.get("/low-stock", c.getLowStock);
router.get("/", c.getProducts);
router.post("/", allow("owner"), c.createProduct);
router.put("/:id", allow("owner"), c.updateProduct);

module.exports = router;
