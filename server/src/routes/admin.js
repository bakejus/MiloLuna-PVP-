const express = require("express");
const crypto = require("crypto");
const Analysis = require("../models/analysis");
const { User } = require("../models/user");
const { requireAuth, requireAdmin, getUserRole } = require("../middleware/auth");
const { sendVerificationEmail, getVerificationClientUrl } = require("../services/emailService");

const router = express.Router();

router.use(requireAuth, requireAdmin);

function normalizePlan(plan) {
    return plan === "paid" ? "paid" : "free";
}

function serializeAdminUser(user, analysisMeta = {}) {
    return {
        id: user._id,
        name: user.name || "",
        email: user.email || "",
        role: getUserRole(user),
        plan: normalizePlan(user.plan),
        emailVerified: !!user.emailVerified,
        profileCompleted: !!user.profileCompleted,
        hasPets: user.hasPets,
        petCount: Array.isArray(user.pets) ? user.pets.length : 0,
        productCount: Array.isArray(user.products) ? user.products.length : 0,
        analysisCount: analysisMeta.count || 0,
        lastAnalysisAt: analysisMeta.lastAnalysisAt || null,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
    };
}

async function countAdmins() {
    return User.countDocuments({ role: "admin" });
}

router.get("/stats", async (req, res) => {
    try {
        const [
            totalUsers,
            adminUsers,
            verifiedUsers,
            paidUsers,
            usersWithPets,
            totalAnalyses,
            textAnalyses,
            imageAnalyses,
            ratingStats,
            recentUsers,
        ] = await Promise.all([
            User.countDocuments(),
            User.countDocuments({ role: "admin" }),
            User.countDocuments({ emailVerified: true }),
            User.countDocuments({ plan: "paid" }),
            User.countDocuments({ hasPets: true }),
            Analysis.countDocuments(),
            Analysis.countDocuments({ inputMode: "text" }),
            Analysis.countDocuments({ inputMode: "image" }),
            Analysis.aggregate([
                { $match: { "result.rating": { $type: "number" } } },
                { $group: { _id: null, averageRating: { $avg: "$result.rating" } } },
            ]),
            User.find().sort({ createdAt: -1 }).limit(5).lean(),
        ]);

        return res.json({
            stats: {
                totalUsers,
                adminUsers,
                verifiedUsers,
                unverifiedUsers: Math.max(0, totalUsers - verifiedUsers),
                paidUsers,
                freeUsers: Math.max(0, totalUsers - paidUsers),
                usersWithPets,
                totalAnalyses,
                textAnalyses,
                imageAnalyses,
                averageRating: ratingStats[0]?.averageRating
                    ? Math.round(ratingStats[0].averageRating * 10) / 10
                    : null,
            },
            recentUsers: recentUsers.map((user) => serializeAdminUser(user)),
        });
    } catch (err) {
        console.error("Admin stats error:", err);
        return res.status(500).json({ error: "Nepavyko gauti administratoriaus statistikos." });
    }
});

router.get("/users", async (req, res) => {
    try {
        const search = String(req.query.search || "").trim();
        const role = String(req.query.role || "").trim().toLowerCase();
        const plan = String(req.query.plan || "").trim().toLowerCase();
        const verified = String(req.query.verified || "").trim().toLowerCase();
        const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || "50"), 10) || 50));
        const page = Math.max(1, Number.parseInt(String(req.query.page || "1"), 10) || 1);

        const query = {};
        if (search) {
            query.$or = [
                { email: { $regex: search, $options: "i" } },
                { name: { $regex: search, $options: "i" } },
            ];
        }
        if (["user", "admin"].includes(role)) query.role = role;
        if (["free", "paid"].includes(plan)) query.plan = plan;
        if (verified === "true") query.emailVerified = true;
        if (verified === "false") query.emailVerified = false;

        const [users, total] = await Promise.all([
            User.find(query)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            User.countDocuments(query),
        ]);

        const emails = users.map((user) => user.email).filter(Boolean);
        const analysisCounts = await Analysis.aggregate([
            { $match: { userEmail: { $in: emails } } },
            {
                $group: {
                    _id: "$userEmail",
                    count: { $sum: 1 },
                    lastAnalysisAt: { $max: "$createdAt" },
                },
            },
        ]);
        const analysisLookup = new Map(
            analysisCounts.map((item) => [
                item._id,
                { count: item.count, lastAnalysisAt: item.lastAnalysisAt },
            ])
        );

        return res.json({
            users: users.map((user) => serializeAdminUser(user, analysisLookup.get(user.email))),
            page,
            limit,
            total,
            totalPages: Math.max(1, Math.ceil(total / limit)),
        });
    } catch (err) {
        console.error("Admin users error:", err);
        return res.status(500).json({ error: "Nepavyko gauti vartotojų sąrašo." });
    }
});

router.patch("/users/:id", async (req, res) => {
    try {
        const targetUser = await User.findById(req.params.id);
        if (!targetUser) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        const updates = {};
        if (Object.prototype.hasOwnProperty.call(req.body, "plan")) {
            const plan = String(req.body.plan || "").trim().toLowerCase();
            if (!["free", "paid"].includes(plan)) {
                return res.status(400).json({ error: "Neteisingas planas." });
            }
            updates.plan = plan;
        }

        if (Object.prototype.hasOwnProperty.call(req.body, "role")) {
            const role = String(req.body.role || "").trim().toLowerCase();
            if (!["user", "admin"].includes(role)) {
                return res.status(400).json({ error: "Neteisinga rolė." });
            }

            if (
                String(targetUser._id) === String(req.user._id) &&
                getUserRole(targetUser) === "admin" &&
                role !== "admin" &&
                await countAdmins() <= 1
            ) {
                return res.status(400).json({ error: "Negalima panaikinti paskutinio administratoriaus rolės." });
            }

            updates.role = role;
        }

        if (Object.prototype.hasOwnProperty.call(req.body, "emailVerified")) {
            updates.emailVerified = !!req.body.emailVerified;
            if (updates.emailVerified) {
                updates.emailVerificationToken = "";
                updates.emailVerificationExpires = null;
            }
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: "Nėra ką atnaujinti." });
        }

        const updatedUser = await User.findByIdAndUpdate(
            targetUser._id,
            { $set: updates },
            { returnDocument: "after", runValidators: true }
        ).lean();

        return res.json({ user: serializeAdminUser(updatedUser) });
    } catch (err) {
        console.error("Admin update user error:", err);
        return res.status(500).json({ error: "Nepavyko atnaujinti vartotojo." });
    }
});

router.post("/users/:id/resend-verification", async (req, res) => {
    try {
        const user = await User.findById(req.params.id);
        if (!user) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        if (user.emailVerified) {
            return res.status(400).json({ error: "Vartotojo el. paštas jau patvirtintas." });
        }

        const emailVerificationToken = crypto.randomBytes(32).toString("hex");
        user.emailVerificationToken = emailVerificationToken;
        user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
        await user.save();

        await sendVerificationEmail(user.email, emailVerificationToken, {
            clientUrl: getVerificationClientUrl(req),
        });

        return res.json({ message: "Patvirtinimo laiškas išsiųstas." });
    } catch (err) {
        console.error("Admin resend verification error:", err);
        return res.status(500).json({ error: "Nepavyko išsiųsti patvirtinimo laiško." });
    }
});

router.delete("/users/:id", async (req, res) => {
    try {
        const targetUser = await User.findById(req.params.id);
        if (!targetUser) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        if (String(targetUser._id) === String(req.user._id)) {
            return res.status(400).json({ error: "Negalite ištrinti savo paskyros administratoriaus skydelyje." });
        }

        if (getUserRole(targetUser) === "admin" && await countAdmins() <= 1) {
            return res.status(400).json({ error: "Negalima ištrinti paskutinio administratoriaus." });
        }

        await Promise.all([
            User.findByIdAndDelete(targetUser._id),
            Analysis.deleteMany({ userEmail: targetUser.email }),
        ]);

        return res.json({ message: "Vartotojas ištrintas." });
    } catch (err) {
        console.error("Admin delete user error:", err);
        return res.status(500).json({ error: "Nepavyko ištrinti vartotojo." });
    }
});

module.exports = router;
