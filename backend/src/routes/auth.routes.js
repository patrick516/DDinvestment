const express = require("express");
const router = express.Router();
const c = require("../controllers/auth.controller");

const { protect, allow } = require("../middleware/auth");

const { loginLimiter } = require("../middleware/rateLimit");

router.get("/status", c.status);
router.post("/setup", c.setup);
router.post("/login", loginLimiter, c.login);
router.get("/me", protect, c.me);
router.put("/me", protect, c.updateMe);
router.put("/password", protect, c.changePassword);
router.get("/users", protect, allow("owner"), c.listUsers);
router.post("/users", protect, allow("owner"), c.createUser);
router.put("/users/:id/active", protect, allow("owner"), c.setActive);
router.put("/users/:id/password", protect, allow("owner"), c.resetPassword);

module.exports = router;
