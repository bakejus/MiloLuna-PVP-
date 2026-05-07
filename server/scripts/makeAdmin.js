const path = require("path");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const { User } = require("../src/models/user");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

async function main() {
    const email = String(process.argv[2] || "").trim().toLowerCase();

    if (!email) {
        console.error("Usage: npm run make-admin -- user@example.com");
        process.exitCode = 1;
        return;
    }

    if (!process.env.MONGO_URI) {
        console.error("MONGO_URI is not set.");
        process.exitCode = 1;
        return;
    }

    await mongoose.connect(process.env.MONGO_URI);

    const user = await User.findOneAndUpdate(
        { email },
        { $set: { role: "admin" } },
        { returnDocument: "after", runValidators: true }
    );

    if (!user) {
        console.error(`No user found for ${email}. Register the account first, then rerun this command.`);
        process.exitCode = 1;
        return;
    }

    console.log(`${email} is now an admin.`);
}

main()
    .catch((err) => {
        console.error("Failed to promote admin:", err);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
