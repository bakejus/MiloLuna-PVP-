const path = require("path");

require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const connectDB = require("../src/repository/db");
const { User } = require("../src/models/user");
const Analysis = require("../src/models/analysis");

function normalizePlan(plan) {
    return plan === "paid" ? "paid" : "free";
}

function normalizeStringList(values) {
    if (!Array.isArray(values)) {
        return [];
    }

    return [...new Set(
        values
            .map((value) => String(value || "").trim())
            .filter(Boolean)
    )];
}

function normalizePets(pets) {
    if (!Array.isArray(pets)) {
        return [];
    }

    return pets.map((pet) => {
        const parsedAge = Number(pet?.age);
        const parsedWeight = pet?.weight === "" || pet?.weight === null || typeof pet?.weight === "undefined"
            ? null
            : Number(pet.weight);

        return {
            type: pet?.type === "kate" ? "kate" : "suo",
            name: String(pet?.name || "").trim(),
            age: Number.isFinite(parsedAge) && parsedAge >= 0 ? parsedAge : 0,
            breed: String(pet?.breed || "").trim(),
            weight: Number.isFinite(parsedWeight) && parsedWeight >= 0 ? parsedWeight : null,
            allergies: normalizeStringList(pet?.allergies),
            intolerances: normalizeStringList(pet?.intolerances),
            diseases: normalizeStringList(pet?.diseases),
        };
    }).filter((pet) => pet.name);
}

function toStringArray(value) {
    if (Array.isArray(value)) {
        return value.map((item) => String(item || "").trim()).filter(Boolean);
    }

    if (typeof value === "string" && value.trim()) {
        return [value.trim()];
    }

    return [];
}

function buildAnalysisTitle(...candidates) {
    const sourceText = candidates
        .map((value) => String(value || "").trim())
        .find(Boolean);

    if (!sourceText) {
        return "";
    }

    const words = sourceText.split(/\s+/).filter(Boolean);
    const shortTitle = words.slice(0, 5).join(" ");
    return words.length > 5 ? `${shortTitle}...` : shortTitle;
}

async function normalizeUsers() {
    const users = await User.find({});
    let updatedCount = 0;

    for (const user of users) {
        const normalizedPets = normalizePets(user.pets);
        const nextHasPets = normalizedPets.length > 0;
        const nextPlan = normalizePlan(user.plan);
        const nextProfileCompleted = Boolean(user.profileCompleted);
        const nextName = String(user.name || "").trim();
        const nextEmail = String(user.email || "").trim().toLowerCase();

        const changed =
            String(user.name || "") !== nextName ||
            String(user.email || "") !== nextEmail ||
            user.plan !== nextPlan ||
            user.hasPets !== nextHasPets ||
            JSON.stringify(user.pets || []) !== JSON.stringify(normalizedPets) ||
            user.profileCompleted !== nextProfileCompleted;

        if (!changed) {
            continue;
        }

        user.name = nextName;
        user.email = nextEmail;
        user.plan = nextPlan;
        user.hasPets = nextHasPets;
        user.pets = normalizedPets;
        user.profileCompleted = nextProfileCompleted;
        await user.save({ validateModifiedOnly: true });
        updatedCount += 1;
    }

    return updatedCount;
}

async function normalizeAnalyses() {
    const analyses = await Analysis.find({});
    let updatedCount = 0;

    for (const analysis of analyses) {
        const nextImageFileName = toStringArray(analysis.imageFileName);
        const nextImageDataUrl = toStringArray(analysis.imageDataUrl);
        const nextTitle = buildAnalysisTitle(
            analysis.title,
            analysis.inputText,
            analysis.ocrText,
            analysis.result?.summary
        );
        const nextUserEmail = String(analysis.userEmail || "").trim().toLowerCase();

        const changed =
            JSON.stringify(analysis.imageFileName || []) !== JSON.stringify(nextImageFileName) ||
            JSON.stringify(analysis.imageDataUrl || []) !== JSON.stringify(nextImageDataUrl) ||
            String(analysis.title || "") !== nextTitle ||
            String(analysis.userEmail || "") !== nextUserEmail;

        if (!changed) {
            continue;
        }

        analysis.imageFileName = nextImageFileName;
        analysis.imageDataUrl = nextImageDataUrl;
        analysis.title = nextTitle;
        analysis.userEmail = nextUserEmail;
        await analysis.save({ validateModifiedOnly: true });
        updatedCount += 1;
    }

    return updatedCount;
}

async function main() {
    await connectDB();

    const updatedUsers = await normalizeUsers();
    const updatedAnalyses = await normalizeAnalyses();

    console.log(`Normalized users: ${updatedUsers}`);
    console.log(`Normalized analyses: ${updatedAnalyses}`);
    process.exit(0);
}

main().catch((error) => {
    console.error("Legacy normalization failed:", error);
    process.exit(1);
});
