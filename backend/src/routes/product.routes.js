const express = require("express");
const router = express.Router();
const c = require("../controllers/product.controller");
const upload = require("../middleware/upload");
const { allow } = require("../middleware/auth");

router.get("/barcode/:code", c.getByBarcode);
router.get("/low-stock", c.getLowStock);
router.get("/", c.getProducts);
router.post("/", upload.single("image"), c.createProduct);
router.put("/:id", allow("owner"), upload.single("image"), c.updateProduct);

module.exports = router;
