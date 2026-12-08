const jwt = require("jsonwebtoken");
const User = require("../models/User");
exports.protect = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token)
    return res.status(401).json({ success: false, message: "Please log in" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select("-password");

    if (!user || !user.isActive)
      return res
        .status(401)
        .json({ success: false, message: "Account not active" });

    // A person on a temporary password can only load their profile and change the password
    if (user.mustChangePassword) {
      const path = req.originalUrl.split("?")[0];
      if (path !== "/api/auth/me" && path !== "/api/auth/password") {
        return res.status(403).json({
          success: false,
          message: "Please choose your own password first",
        });
      }
    }

    req.user = user;
    next();
  } catch (err) {
    res.status(401).json({
      success: false,
      message: "Session expired, please log in again",
    });
  }
};

exports.allow =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ success: false, message: "Only the owner can do this" });
    }
    next();
  };
