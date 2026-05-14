const express = require("express");
const crypto = require("crypto");
const Analysis = require("../models/analysis");
const AdminAuditLog = require("../models/adminAuditLog");
const { User } = require("../models/user");
const { requireAuth, requireAdmin, getUserRole } = require("../middleware/auth");
const { sendVerificationEmail, getVerificationClientUrl } = require("../services/emailService");

const router = express.Router();

router.use(requireAuth, requireAdmin);

const newestFirstSort = { _id: -1 };

function normalizePlan(plan) {
    return plan === "paid" ? "paid" : "free";
}

function normalizeDay(value) {
    const date = new Date(value);
    date.setUTCHours(0, 0, 0, 0);
    return date;
}

function getDateWindow(days = 30) {
    const end = normalizeDay(new Date());
    end.setUTCDate(end.getUTCDate() + 1);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - days);
    return { start, end };
}

function getClientIp(req) {
    return String(req.headers["x-forwarded-for"] || req.ip || "")
        .split(",")[0]
        .trim();
}

async function writeAuditLog(req, action, targetUser, metadata = {}) {
    try {
        await AdminAuditLog.create({
            actorUserId: req.user?._id,
            actorEmail: req.user?.email || "",
            action,
            targetType: "user",
            targetUserId: targetUser?._id,
            targetEmail: targetUser?.email || "",
            metadata,
            ipAddress: getClientIp(req),
            userAgent: String(req.headers["user-agent"] || "").slice(0, 500),
        });
    } catch (err) {
        console.error("Admin audit log error:", err);
    }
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

function serializeAdminPet(pet) {
    return {
        type: pet?.type || "",
        name: pet?.name || "",
        birthDate: pet?.birthDate || null,
        gender: pet?.gender || "",
        breed: pet?.breed || "",
        weight: pet?.weight ?? null,
        allergies: Array.isArray(pet?.allergies) ? pet.allergies : [],
        intolerances: Array.isArray(pet?.intolerances) ? pet.intolerances : [],
        diseases: Array.isArray(pet?.diseases) ? pet.diseases : [],
        products: Array.isArray(pet?.products) ? pet.products : [],
    };
}

function serializeAdminUserDetail(user, analyses = []) {
    return {
        ...serializeAdminUser(user),
        pets: Array.isArray(user.pets) ? user.pets.map(serializeAdminPet) : [],
        products: Array.isArray(user.products) ? user.products : [],
        recentAnalyses: analyses.map(serializeAdminAnalysis),
    };
}

function getAnalysisErrorCount(analysis) {
    const modelErrors = Array.isArray(analysis?.result?.model_errors) ? analysis.result.model_errors.length : 0;
    const visibleErrors = Array.isArray(analysis?.result?.errors) ? analysis.result.errors.length : 0;
    return modelErrors + visibleErrors;
}

function trimPreview(value, maxLength) {
    const text = String(value || "").trim();
    return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}

function serializeMetadata(metadata) {
    if (!metadata || typeof metadata !== "object") return {};

    try {
        return JSON.parse(JSON.stringify(metadata));
    } catch {
        return {};
    }
}

function serializeAdminAnalysis(analysis) {
    const userQuery = String(analysis?.inputText || "").trim();
    const ocrText = String(analysis?.ocrText || "").trim();
    const inputText = userQuery || ocrText;
    const summary = String(analysis?.result?.summary || "").trim();
    const hasImage = analysis?.inputMode === "image" || (Array.isArray(analysis?.imageFileName) && analysis.imageFileName.length > 0);
    const displayInputMode = hasImage && userQuery ? "both" : (analysis.inputMode || "text");

    return {
        id: analysis._id,
        userEmail: analysis.userEmail || "",
        inputMode: analysis.inputMode || "text",
        displayInputMode,
        hasImage,
        title: analysis.fullTitle || analysis.title || "",
        inputPreview: trimPreview(inputText, 180),
        userQueryPreview: trimPreview(userQuery, 220),
        ocrPreview: trimPreview(ocrText, 220),
        summary: trimPreview(summary, 240),
        rating: analysis?.result?.rating ?? null,
        confidence: analysis?.result?.confidence || "",
        errorCount: getAnalysisErrorCount(analysis),
        claimCount: Array.isArray(analysis?.result?.claims) ? analysis.result.claims.length : 0,
        missingInfoCount: Array.isArray(analysis?.result?.missing_info) ? analysis.result.missing_info.length : 0,
        createdAt: analysis.createdAt,
    };
}

function serializeAuditLog(entry) {
    return {
        id: String(entry._id || ""),
        actorEmail: entry.actorEmail || "",
        action: entry.action || "",
        targetType: entry.targetType || "",
        targetEmail: entry.targetEmail || "",
        metadata: serializeMetadata(entry.metadata),
        ipAddress: entry.ipAddress || "",
        createdAt: entry.createdAt,
    };
}

async function countAdmins() {
    return User.countDocuments({ role: "admin" });
}

router.get("/stats", async (req, res) => {
    try {
        const { start: dailyStart, end: dailyEnd } = getDateWindow(30);
        const { start: weeklyStart, end: weeklyEnd } = getDateWindow(84);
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
            usersDaily,
            usersWeekly,
            analysesDaily,
            analysesWeekly,
            ratingDaily,
            topActiveUsers,
            commonModelErrors,
            commonMissingInfo,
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
            User.aggregate([
                { $match: { createdAt: { $gte: dailyStart, $lt: dailyEnd } } },
                { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
                { $sort: { _id: 1 } },
                { $project: { _id: 0, label: "$_id", count: 1 } },
            ]),
            User.aggregate([
                { $match: { createdAt: { $gte: weeklyStart, $lt: weeklyEnd } } },
                { $group: { _id: { year: { $isoWeekYear: "$createdAt" }, week: { $isoWeek: "$createdAt" } }, count: { $sum: 1 } } },
                { $sort: { "_id.year": 1, "_id.week": 1 } },
                { $project: { _id: 0, label: { $concat: [{ $toString: "$_id.year" }, "-W", { $toString: "$_id.week" }] }, count: 1 } },
            ]),
            Analysis.aggregate([
                { $match: { createdAt: { $gte: dailyStart, $lt: dailyEnd } } },
                { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
                { $sort: { _id: 1 } },
                { $project: { _id: 0, label: "$_id", count: 1 } },
            ]),
            Analysis.aggregate([
                { $match: { createdAt: { $gte: weeklyStart, $lt: weeklyEnd } } },
                { $group: { _id: { year: { $isoWeekYear: "$createdAt" }, week: { $isoWeek: "$createdAt" } }, count: { $sum: 1 } } },
                { $sort: { "_id.year": 1, "_id.week": 1 } },
                { $project: { _id: 0, label: { $concat: [{ $toString: "$_id.year" }, "-W", { $toString: "$_id.week" }] }, count: 1 } },
            ]),
            Analysis.aggregate([
                { $match: { createdAt: { $gte: dailyStart, $lt: dailyEnd }, "result.rating": { $type: "number" } } },
                { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, averageRating: { $avg: "$result.rating" } } },
                { $sort: { _id: 1 } },
                { $project: { _id: 0, label: "$_id", averageRating: 1 } },
            ]),
            Analysis.aggregate([
                { $match: { userEmail: { $nin: ["", null] } } },
                { $group: { _id: "$userEmail", analysisCount: { $sum: 1 }, lastAnalysisAt: { $max: "$createdAt" }, averageRating: { $avg: "$result.rating" } } },
                { $sort: { analysisCount: -1, lastAnalysisAt: -1 } },
                { $limit: 8 },
                {
                    $project: {
                        _id: 0,
                        email: "$_id",
                        analysisCount: 1,
                        lastAnalysisAt: 1,
                        averageRating: { $round: ["$averageRating", 1] },
                    },
                },
            ]),
            Analysis.aggregate([
                { $unwind: "$result.model_errors" },
                { $match: { "result.model_errors": { $nin: ["", null] } } },
                { $group: { _id: "$result.model_errors", count: { $sum: 1 } } },
                { $sort: { count: -1 } },
                { $limit: 8 },
                { $project: { _id: 0, label: "$_id", count: 1 } },
            ]),
            Analysis.aggregate([
                { $unwind: "$result.missing_info" },
                { $match: { "result.missing_info": { $nin: ["", null] } } },
                { $group: { _id: "$result.missing_info", count: { $sum: 1 } } },
                { $sort: { count: -1 } },
                { $limit: 8 },
                { $project: { _id: 0, label: "$_id", count: 1 } },
            ]),
        ]);

        return res.json({
            stats: {
                totalUsers,
                adminUsers,
                verifiedUsers,
                unverifiedUsers: Math.max(0, totalUsers - verifiedUsers),
                paidUsers,
                freeUsers: Math.max(0, totalUsers - paidUsers),
                freePaidRatio: totalUsers > 0
                    ? {
                        free: Math.max(0, totalUsers - paidUsers),
                        paid: paidUsers,
                        paidPercent: Math.round((paidUsers / totalUsers) * 1000) / 10,
                    }
                    : { free: 0, paid: 0, paidPercent: 0 },
                usersWithPets,
                totalAnalyses,
                textAnalyses,
                imageAnalyses,
                averageRating: ratingStats[0]?.averageRating
                    ? Math.round(ratingStats[0].averageRating * 10) / 10
                    : null,
            },
            recentUsers: recentUsers.map((user) => serializeAdminUser(user)),
            charts: {
                usersDaily,
                usersWeekly,
                analysesDaily,
                analysesWeekly,
                ratingDaily: ratingDaily.map((item) => ({
                    ...item,
                    averageRating: Math.round(item.averageRating * 10) / 10,
                })),
            },
            topActiveUsers,
            commonModelErrors,
            commonMissingInfo,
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

router.get("/users/:id", async (req, res) => {
    try {
        const user = await User.findById(req.params.id).lean();
        if (!user) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        const recentAnalyses = await Analysis.find({ userEmail: user.email })
            .sort({ createdAt: -1 })
            .limit(10)
            .lean();

        return res.json({ user: serializeAdminUserDetail(user, recentAnalyses) });
    } catch (err) {
        console.error("Admin user detail error:", err);
        return res.status(500).json({ error: "Nepavyko gauti vartotojo informacijos." });
    }
});

router.get("/analyses", async (req, res) => {
    try {
        const filter = String(req.query.filter || "recent").trim().toLowerCase();
        const search = String(req.query.search || "").trim();
        const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || "30"), 10) || 30));

        const query = {};
        const andConditions = [];
        if (search) {
            andConditions.push({ $or: [
                { userEmail: { $regex: search, $options: "i" } },
                { inputText: { $regex: search, $options: "i" } },
                { ocrText: { $regex: search, $options: "i" } },
                { title: { $regex: search, $options: "i" } },
                { fullTitle: { $regex: search, $options: "i" } },
            ] });
        }

        if (filter === "low") {
            query["result.rating"] = { $lte: 4 };
        } else if (filter === "errors") {
            andConditions.push({ $or: [
                { "result.model_errors.0": { $exists: true } },
                { "result.errors.0": { $exists: true } },
            ] });
        } else if (filter === "image") {
            query.inputMode = "image";
        } else if (filter === "both") {
            query.inputMode = "image";
            andConditions.push({ inputText: { $exists: true, $nin: ["", null] } });
        } else if (filter === "text") {
            query.inputMode = "text";
        }

        if (andConditions.length > 0) {
            query.$and = andConditions;
        }

        const analyses = await Analysis.find(query)
            .sort(newestFirstSort)
            .limit(limit)
            .lean();

        return res.json({ analyses: analyses.map(serializeAdminAnalysis) });
    } catch (err) {
        console.error("Admin analyses error:", err);
        return res.status(500).json({ error: "Nepavyko gauti analizių sąrašo." });
    }
});

router.get("/audit", async (req, res) => {
    try {
        const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || "30"), 10) || 30));
        const logs = await AdminAuditLog.collection.find({}, {
            projection: {
                actorEmail: 1,
                action: 1,
                targetType: 1,
                targetEmail: 1,
                metadata: 1,
                ipAddress: 1,
                createdAt: 1,
            },
        })
            .sort(newestFirstSort)
            .limit(limit)
            .toArray();

        return res.json({ logs: logs.map(serializeAuditLog) });
    } catch (err) {
        console.error("Admin audit list error:", {
            name: err?.name,
            code: err?.code,
            message: err?.message,
            stack: err?.stack,
        });
        return res.status(500).json({ error: "Nepavyko gauti administratoriaus audito žurnalo." });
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

        await writeAuditLog(req, "user.update", targetUser, {
            updates,
            previous: {
                role: getUserRole(targetUser),
                plan: normalizePlan(targetUser.plan),
                emailVerified: !!targetUser.emailVerified,
            },
            next: {
                role: getUserRole(updatedUser),
                plan: normalizePlan(updatedUser.plan),
                emailVerified: !!updatedUser.emailVerified,
            },
        });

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

        await writeAuditLog(req, "user.resend_verification", user);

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

        const targetRole = getUserRole(targetUser);
        const isTargetAdmin = targetRole === "admin";
        const confirmTargetEmail = String(req.body?.confirmTargetEmail || "").trim().toLowerCase();

        if (confirmTargetEmail !== String(targetUser.email || "").trim().toLowerCase()) {
            return res.status(400).json({ error: "Patvirtinkite trynimą įvesdami vartotojo el. paštą." });
        }

        if (isTargetAdmin) {
            if (await countAdmins() <= 1) {
                return res.status(400).json({ error: "Negalima ištrinti paskutinio administratoriaus." });
            }

            if (String(req.body?.confirmAdminDelete || "").trim() !== "DELETE ADMIN") {
                return res.status(400).json({ error: "Administratoriaus trynimui reikia antro patvirtinimo." });
            }
        }

        const deletedAnalyses = await Analysis.countDocuments({ userEmail: targetUser.email });

        await Promise.all([
            User.findByIdAndDelete(targetUser._id),
            Analysis.deleteMany({ userEmail: targetUser.email }),
        ]);

        await writeAuditLog(req, isTargetAdmin ? "user.delete_admin" : "user.delete", targetUser, {
            role: targetRole,
            deletedAnalyses,
        });

        return res.json({ message: "Vartotojas ištrintas." });
    } catch (err) {
        console.error("Admin delete user error:", err);
        return res.status(500).json({ error: "Nepavyko ištrinti vartotojo." });
    }
});

module.exports = router;
