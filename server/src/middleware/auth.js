const jwt = require("jsonwebtoken");
const { User } = require("../models/user");

function getUserPlan(user) {
    return user?.plan === "paid" ? "paid" : "free";
}

function getUserRole(user) {
    return user?.role === "admin" ? "admin" : "user";
}

async function requireAuth(req, res, next) {
    try {
        const header = req.headers.authorization || "";
        const [type, token] = header.split(" ");

        if (type !== "Bearer" || !token) {
            return res.status(401).json({ error: "Prisijunkite, kad galėtumėte tęsti." });
        }

        const payload = jwt.verify(token, process.env.JWT_SECRET || "dev_secret_change_me");
        const user = await User.findById(payload.userId).lean();

        if (!user) {
            return res.status(401).json({ error: "Vartotojas nerastas. Prisijunkite iš naujo." });
        }

        req.user = {
            ...user,
            plan: getUserPlan(user),
            role: getUserRole(user),
        };
        next();
    } catch (err) {
        return res.status(401).json({ error: "Jūsų prisijungimo sesija baigėsi. Prisijunkite iš naujo." });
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
                role: getUserRole(user),
            };
        }
    } catch (_) {
        // ignore if invalid
    }
    next();
}

function requireAdmin(req, res, next) {
    if (getUserRole(req.user) !== "admin") {
        return res.status(403).json({ error: "Neturite administratoriaus teisių." });
    }

    return next();
}

module.exports = { requireAuth, requireAdmin, attachUserIfPresent, getUserPlan, getUserRole };
