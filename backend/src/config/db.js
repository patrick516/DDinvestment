// mongoose is the library that talks to MongoDB
const mongoose = require("mongoose");

// A function that connects to the database
const connectDB = async () => {
  try {
    // Connect using the address stored in .env (never write the password in code)
    await mongoose.connect(process.env.MONGODB_URI);
    // Tell us in the terminal that it worked
    console.log("MongoDB connected");
  } catch (error) {
    // If it fails (wrong password, no internet), show why
    console.error("MongoDB connection failed:", error.message);
    // Stop the server, because the app is useless without a database
    process.exit(1);
  }
};

// Make this function available to server.js
module.exports = connectDB;
