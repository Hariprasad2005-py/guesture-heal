require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("./src/models/User");

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const passwordHash = await bcrypt.hash("admin1234", 12);

    const admin = await User.findOneAndUpdate(
      { email: "admin@gestureheal.com" },
      {
        name: "GestureHeal Admin",
        email: "admin@gestureheal.com",
        password: passwordHash,
        role: "admin",
        isActive: true
      },
      {
        upsert: true,
        new: true
      }
    );

    console.log("✅ Admin created/updated:", admin.email);

    await mongoose.disconnect();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();