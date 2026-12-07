const express = require("express");
const router = express.Router();
const c = require("../controllers/loss.controller");

// La ruta con dos segmentos fijos va primero, para que "revert" no se tome
// como si fuera el id de una pérdida
router.get("/", c.list);
router.post("/revert/:productId", c.endRecovery);
router.post("/:id/credit", c.credit);
router.post("/:id/close", c.close);
router.post("/:id/recovery", c.startRecovery);

module.exports = router;
