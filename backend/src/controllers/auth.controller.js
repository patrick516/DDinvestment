// bcryptjs scrambles passwords and checks them later
const bcrypt = require("bcryptjs");
// jsonwebtoken makes the login token
const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Make a token that lasts 30 days, so the phone stays logged in
const makeToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: "30d",
  });

// The user details that are safe to send to the app (no password)
const safeUser = (u) => ({
  id: u._id,
  firstName: u.firstName,
  lastName: u.lastName,
  fullName: `${u.firstName} ${u.lastName}`,
  email: u.email,
  role: u.role,
  isActive: u.isActive,
  createdAt: u.createdAt,
});

// Turn a database error into a short message
const errorMessage = (err) =>
  err.code === 11000 ? "This email is already used" : err.message;

// GET /api/auth/status: tells the app whether to show the register screen
exports.status = async (req, res) => {
  res.json({
    success: true,
    setupRequired: (await User.countDocuments()) === 0,
  });
};

// POST /api/auth/setup: creates the first owner. After that it answers like it doesn't exist
exports.setup = async (req, res) => {
  try {
    if ((await User.countDocuments()) > 0) {
      return res
        .status(404)
        .json({ success: false, message: "Route not found" });
    }
    const { firstName, lastName, email, password } = req.body;
    if (!password || password.length < 6) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Password must be at least 6 characters",
        });
    }
    // 10 = how strongly the password is scrambled
    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({
      firstName,
      lastName,
      email,
      password: hashed,
      role: "owner",
    });
    res
      .status(201)
      .json({ success: true, token: makeToken(user), user: safeUser(user) });
  } catch (err) {
    res.status(400).json({ success: false, message: errorMessage(err) });
  }
};

// POST /api/auth/login: log in with email and password
exports.login = async (req, res) => {
  try {
    const email = String(req.body.email || "")
      .toLowerCase()
      .trim();
    const user = await User.findOne({ email, isActive: true });
    // Same message for a wrong email or password, so nobody can guess which one is right
    const ok =
      user &&
      (await bcrypt.compare(String(req.body.password || ""), user.password));
    if (!ok)
      return res
        .status(401)
        .json({ success: false, message: "Wrong email or password" });
    res.json({ success: true, token: makeToken(user), user: safeUser(user) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// GET /api/auth/me: the profile of whoever is logged in (protect has already filled req.user)
exports.me = (req, res) => {
  res.json({ success: true, user: safeUser(req.user) });
};

// GET /api/auth/users: the owner sees everyone, for the Settings screen
exports.listUsers = async (req, res) => {
  const users = await User.find().select("-password").sort({ createdAt: 1 });
  res.json({ success: true, data: users.map(safeUser) });
};

// POST /api/auth/users: the owner adds an attendant (or another owner) from Settings
exports.createUser = async (req, res) => {
  try {
    const { firstName, lastName, email, password, role } = req.body;
    if (!password || password.length < 6) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Password must be at least 6 characters",
        });
    }
    const hashed = await bcrypt.hash(password, 10);
    // Only "owner" or "attendant" are possible. Anything else becomes attendant
    const user = await User.create({
      firstName,
      lastName,
      email,
      password: hashed,
      role: role === "owner" ? "owner" : "attendant",
    });
    res.status(201).json({ success: true, user: safeUser(user) });
  } catch (err) {
    res.status(400).json({ success: false, message: errorMessage(err) });
  }
};
