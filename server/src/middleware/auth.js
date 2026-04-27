const jwt = require("jsonwebtoken");
const { User } = require("../models/user");

function getUserPlan(user) {
    return user?.plan === "paid" ? "paid" : "free";
}

async function requireAuth(req, res, next) {
    try {
        const header = req.headers.authorization || "";
        const [type, token] = header.split(" ");

        if (type !== "Bearer" || !token) {
            return res.status(401).json({ error: "Missing or invalid Authorization header" });
        }

        const payload = jwt.verify(token, process.env.JWT_SECRET || "dev_secret_change_me");
        const user = await User.findById(payload.userId).lean();

        if (!user) {
            return res.status(401).json({ error: "User not found" });
        }

        req.user = {
            ...user,
            plan: getUserPlan(user),
        };
        next();
    } catch (err) {
        return res.status(401).json({ error: "Invalid or expired token" });
    }
}

// Optional-auth variant (if you want analyze to work even when not logged in)
async function attachUserIfPresent(req, res, next) {
    const header = req.headers.authorization || "";
    const [type, token] = header.split(" ");
    if (type !== "Bearer" || !token) return next();

    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET || "dev_secret_change_me");
        const user = await User.findById(payload.userId).lean();
        if (user) {
            req.user = {
                ...user,
                plan: getUserPlan(user),
            };
        }
    } catch (_) {
        // ignore if invalid
    }
    next();
}

module.exports = { requireAuth, attachUserIfPresent, getUserPlan };
