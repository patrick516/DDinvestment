// Router groups the URLs for login
const express = require("express");
const router = express.Router();
const c = require("../controllers/auth.controller");
// protect = must be logged in, allow = must have the right role
const { protect, allow } = require("../middleware/auth");

// Open to everyone
router.get("/status", c.status);
router.post("/setup", c.setup);
router.post("/login", c.login);
router.get("/me", protect, c.me);
router.get("/users", protect, allow("owner"), c.listUsers);
router.post("/users", protect, allow("owner"), c.createUser);

module.exports = router;
