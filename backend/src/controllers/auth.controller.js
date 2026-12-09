const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const DEFAULT_PASSWORD = "12345678";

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
  mustChangePassword: !!u.mustChangePassword,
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
      return res.status(400).json({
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

    const ok =
      (await bcrypt.compare(
        String(req.body.password || ""),
        user ? user.password : DUMMY_HASH,
      )) && !!user;
    if (!ok)
      return res
        .status(401)
        .json({ success: false, message: "Incorrect credentials" });
    res.json({ success: true, token: makeToken(user), user: safeUser(user) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// GET /api/auth/me: the profile of whoever is logged in (protect has already filled req.user)
exports.me = (req, res) => {
  res.json({ success: true, user: safeUser(req.user) });
};

// GET /api/auth/users: the owner sees everyone, for the Settings screen.
// Also tells whether each person is still on the temporary password, so the
// app can show it. The hash itself never leaves the server.
exports.listUsers = async (req, res) => {
  const users = await User.find().sort({ createdAt: 1 });
  const data = await Promise.all(
    users.map(async (u) => ({
      ...safeUser(u),
      usingDefaultPassword: await bcrypt.compare(DEFAULT_PASSWORD, u.password),
    })),
  );
  res.json({ success: true, data });
};

// POST /api/auth/users: the owner adds an attendant (or another owner) from Settings
exports.createUser = async (req, res) => {
  try {
    const { firstName, lastName, email, role } = req.body;
    // Everyone starts with the temporary password and must change it at first login
    const hashed = await bcrypt.hash(DEFAULT_PASSWORD, 10);
    // Only "owner" or "attendant" are possible. Anything else becomes attendant
    const user = await User.create({
      firstName,
      lastName,
      email,
      password: hashed,
      role: role === "owner" ? "owner" : "attendant",
      mustChangePassword: true,
    });
    res.status(201).json({ success: true, user: safeUser(user) });
  } catch (err) {
    res.status(400).json({ success: false, message: errorMessage(err) });
  }
};

// PUT /api/auth/password: a user changes their own password
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters",
      });
    }
    // req.user was loaded without the password, so load it again
    const user = await User.findById(req.user._id);
    // A person on the temporary password does not have to type it again
    if (!user.mustChangePassword) {
      const ok = await bcrypt.compare(
        String(currentPassword || ""),
        user.password,
      );
      // 400, not 401: a 401 would log her out of the app
      if (!ok)
        return res.status(400).json({
          success: false,
          message: "Your current password is not correct",
        });
    }
    if (newPassword === DEFAULT_PASSWORD)
      return res.status(400).json({
        success: false,
        message: "Choose a different password from the temporary one",
      });
    user.mustChangePassword = false;
    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// PUT /api/auth/users/:id/active: the owner switches a user on or off
exports.setActive = async (req, res) => {
  try {
    // The owner cannot switch off themselves, so there is always one owner who can log in
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({
        success: false,
        message: "You cannot switch off your own account",
      });
    }
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: !!req.body.isActive },
      { new: true },
    );
    if (!user)
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    res.json({ success: true, user: safeUser(user) });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// PUT /api/auth/users/:id/password: the owner resets a person back to the
// default password with one click. The person must choose their own next login.
exports.resetPassword = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user)
      return res
        .status(404)
        .json({ success: false, message: "User not found" });

    if (user.role === "owner" && String(user._id) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: "You cannot reset another owner's password",
      });
    }
    user.password = await bcrypt.hash(DEFAULT_PASSWORD, 10);
    user.mustChangePassword = true;
    await user.save();
    res.json({
      success: true,
      message: "Password reset to the default. They must choose a new one at next login.",
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

exports.updateMe = async (req, res) => {
  try {
    const firstName = String(req.body.firstName || "").trim();
    const lastName = String(req.body.lastName || "").trim();
    const email = String(req.body.email || "")
      .toLowerCase()
      .trim();
    if (!firstName || !lastName || !email) {
      return res.status(400).json({
        success: false,
        message: "First name, last name and email are required",
      });
    }
    // runValidators checks the email format again. A duplicate email is caught below
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { firstName, lastName, email },
      { new: true, runValidators: true },
    );
    res.json({ success: true, user: safeUser(user) });
  } catch (err) {
    res.status(400).json({ success: false, message: errorMessage(err) });
  }
};
