// mongoose lets us describe what a user looks like
const mongoose = require("mongoose");

// The shape of one user
const userSchema = new mongoose.Schema(
  {
    // First and last name, kept separate so the app can show the full name
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    // Login email. lowercase + unique so "Grace@x.com" and "grace@x.com" are the same person
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,

      match: [/^\S+@\S+\.\S+$/, "Enter a valid email"],
    },
    password: { type: String, required: true },
    role: { type: String, enum: ["owner", "attendant"], default: "attendant" },
    isActive: { type: Boolean, default: true },
    mustChangePassword: { type: Boolean, default: false },
  },

  { timestamps: true },
);

module.exports = mongoose.model("User", userSchema);
