const express = require("express");
const router = express.Router();
const Analysis = require("../models/analysis");
const { attachUserIfPresent, getUserPlan } = require("../middleware/auth");
const MAX_STABLE_CLAIMS = 4;

function normalizeText(value) {
    return String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function toBoolean(value, fallback = false) {
    if (typeof value === "boolean") {
        return value;
    }

    if (typeof value === "string") {
        const normalizedValue = value.trim().toLowerCase();
        if (normalizedValue === "true") return true;
        if (normalizedValue === "false") return false;
    }

    return fallback;
}

function tokenizeText(value) {
    return normalizeText(value)
        .replace(/[^a-z0-9]+/g, " ")
        .split(/\s+/)
        .map((token) => token.trim())
        .filter(Boolean);
}

function sharedPrefixLength(left, right) {
    const maxLength = Math.min(left.length, right.length);
    let index = 0;

    while (index < maxLength && left[index] === right[index]) {
        index += 1;
    }

    return index;
}

function tokensLooselyMatch(sourceToken, allergyToken) {
    if (!sourceToken || !allergyToken) {
        return false;
    }

    if (sourceToken === allergyToken) {
        return true;
    }

    if (
        (sourceToken.includes(allergyToken) || allergyToken.includes(sourceToken)) &&
        Math.min(sourceToken.length, allergyToken.length) >= 4
    ) {
        return true;
    }

    return (
        sourceToken.length >= 4 &&
        allergyToken.length >= 4 &&
        sharedPrefixLength(sourceToken, allergyToken) >= 3
    );
}

function collectMatchedAllergens(sourceText, allergies) {
    const normalizedSourceText = normalizeText(sourceText);
    const sourceTokens = tokenizeText(sourceText);
    const matches = [];
    const seen = new Set();

    (Array.isArray(allergies) ? allergies : []).forEach((allergy) => {
        const normalizedAllergy = normalizeText(allergy).trim();
        if (!normalizedAllergy) {
            return;
        }

        if (normalizedSourceText.includes(normalizedAllergy)) {
            if (!seen.has(normalizedAllergy)) {
                seen.add(normalizedAllergy);
                matches.push(allergy);
            }
            return;
        }

        const allergyTokens = tokenizeText(allergy);
        const matchedToken = sourceTokens.find((sourceToken) =>
            allergyTokens.some((allergyToken) => tokensLooselyMatch(sourceToken, allergyToken))
        );

        if (matchedToken && !seen.has(matchedToken)) {
            seen.add(matchedToken);
            matches.push(matchedToken);
        }
    });

    return matches;
}

function getPetKeywords(pet) {
    return [
        pet?.name,
        pet?.breed,
        ...(Array.isArray(pet?.allergies) ? pet.allergies : []),
        ...(Array.isArray(pet?.intolerances) ? pet.intolerances : []),
        ...(Array.isArray(pet?.diseases) ? pet.diseases : []),
    ]
        .map((value) => normalizeText(value).trim())
        .filter(Boolean);
}

function classifyPetWarning(message) {
    const normalizedMessage = normalizeText(message);

    if (
        normalizedMessage.includes("kaciuk") ||
        normalizedMessage.includes("menes") ||
        normalizedMessage.includes("amzi") ||
        normalizedMessage.includes("met") ||
        normalizedMessage.includes("suaug")
    ) {
        return "age";
    }

    if (
        normalizedMessage.includes("alerg") ||
        normalizedMessage.includes("alergen") ||
        normalizedMessage.includes("vist") ||
        normalizedMessage.includes("kviec")
    ) {
        return "allergy";
    }

    if (
        normalizedMessage.includes("diabet") ||
        normalizedMessage.includes("baltym") ||
        normalizedMessage.includes("sutrik") ||
        normalizedMessage.includes("speciali dieta")
    ) {
        return "disease";
    }

    if (
        normalizedMessage.includes("netink") ||
        normalizedMessage.includes("pavoj") ||
        normalizedMessage.includes("rizik") ||
        normalizedMessage.includes("neatit")
    ) {
        return "overall";
    }

    return "other";
}

function compressPetWarnings(warnings, pet) {
    if (!Array.isArray(warnings) || warnings.length === 0) {
        return [];
    }

    const matchedAllergens = new Set(
        (Array.isArray(pet?.matched_allergens) ? pet.matched_allergens : [])
            .map((value) => normalizeText(value).trim())
            .filter(Boolean)
    );

    const filteredWarnings = warnings.filter((warning) => {
        const normalizedWarning = normalizeText(warning);

        if (
            matchedAllergens.size > 0 &&
            (normalizedWarning.includes("alerg") ||
                normalizedWarning.includes("alergen") ||
                normalizedWarning.includes("vist") ||
                normalizedWarning.includes("kviec"))
        ) {
            for (const allergen of matchedAllergens) {
                if (normalizedWarning.includes(allergen)) {
                    return false;
                }
            }
        }

        return true;
    });

    const seenBuckets = new Set();
    const uniqueWarnings = [];

    for (const warning of filteredWarnings) {
        const normalizedWarning = normalizeText(warning);
        if (uniqueWarnings.some((existing) => normalizeText(existing) === normalizedWarning)) {
            continue;
        }

        const bucket = classifyPetWarning(warning);
        if (seenBuckets.has(bucket)) {
            continue;
        }

        seenBuckets.add(bucket);
        uniqueWarnings.push(warning);
    }

    return uniqueWarnings.slice(0, 3);
}

function normalizePetAssessments(petAssessments, petInfo) {
    const pets = Array.isArray(petInfo?.pets) ? petInfo.pets : [];
    if (pets.length === 0) {
        return [];
    }

    const safeAssessments = Array.isArray(petAssessments) ? petAssessments : [];
    const usedAssessmentIndexes = new Set();

    return pets.map((pet, petIndex) => {
        const normalizedPetName = normalizeText(pet?.name).trim();
        const normalizedPetType = normalizeText(pet?.type).trim();

        let matchedAssessmentIndex = safeAssessments.findIndex((assessment, assessmentIndex) => {
            if (usedAssessmentIndexes.has(assessmentIndex)) {
                return false;
            }

            const normalizedAssessmentName = normalizeText(assessment?.name).trim();
            const normalizedAssessmentType = normalizeText(assessment?.type).trim();

            return (
                normalizedPetName &&
                normalizedAssessmentName &&
                normalizedPetName === normalizedAssessmentName &&
                normalizedPetType === normalizedAssessmentType
            );
        });

        if (matchedAssessmentIndex < 0) {
            matchedAssessmentIndex = safeAssessments.findIndex((assessment, assessmentIndex) => {
                if (usedAssessmentIndexes.has(assessmentIndex)) {
                    return false;
                }

                const normalizedAssessmentType = normalizeText(assessment?.type).trim();
                return normalizedPetType && normalizedPetType === normalizedAssessmentType;
            });
        }

        if (matchedAssessmentIndex < 0 && petIndex < safeAssessments.length && !usedAssessmentIndexes.has(petIndex)) {
            matchedAssessmentIndex = petIndex;
        }

        const matchedAssessment = matchedAssessmentIndex >= 0 ? safeAssessments[matchedAssessmentIndex] : null;
        if (matchedAssessmentIndex >= 0) {
            usedAssessmentIndexes.add(matchedAssessmentIndex);
        }

        return {
            name: String(pet?.name || matchedAssessment?.name || "").trim(),
            type: String(pet?.type || matchedAssessment?.type || "").trim(),
            warnings: uniqueStringList(matchedAssessment?.warnings),
        };
    });
}

function buildAllergenCheck(text, petInfo, petAssessments = []) {
    if (!petInfo?.hasPets || !Array.isArray(petInfo.pets) || petInfo.pets.length === 0) {
        return {
            checked: false,
            has_matches: false,
            pets: [],
        };
    }

    const pets = petInfo.pets.map((pet, index) => {
        const assessmentWarnings = Array.isArray(petAssessments[index]?.warnings)
            ? petAssessments[index].warnings
            : [];
        const sourceText = [text, ...assessmentWarnings].filter(Boolean).join(" ");
        const matchedAllergens = collectMatchedAllergens(sourceText, [
            ...(Array.isArray(pet?.allergies) ? pet.allergies : []),
            ...(Array.isArray(pet?.intolerances) ? pet.intolerances : []),
        ]);

        return {
            name: pet.name,
            type: pet.type,
            matched_allergens: matchedAllergens,
            warnings: compressPetWarnings(uniqueStringList(assessmentWarnings), {
                matched_allergens: matchedAllergens,
            }),
        };
    });

    return {
        checked: true,
        has_matches: pets.some((pet) => pet.matched_allergens.length > 0),
        pets,
    };
}

function claimTextsLooselyMatch(left, right) {
    const normalizedLeft = normalizeText(left).trim();
    const normalizedRight = normalizeText(right).trim();

    if (!normalizedLeft || !normalizedRight) {
        return false;
    }

    if (normalizedLeft === normalizedRight) {
        return true;
    }

    if (normalizedLeft.includes(normalizedRight) || normalizedRight.includes(normalizedLeft)) {
        return true;
    }

    const leftTokens = tokenizeText(left);
    const rightTokens = tokenizeText(right);
    const sharedTokenCount = leftTokens.filter((token) => rightTokens.includes(token)).length;

    return sharedTokenCount >= Math.min(2, leftTokens.length, rightTokens.length);
}

function claimRiskWeight(level) {
    if (level === "high") return 3;
    if (level === "medium") return 2;
    if (level === "low") return 1;
    return 0;
}

function uniqueStringList(values) {
    return [...new Set(
        (Array.isArray(values) ? values : [])
            .map((value) => String(value || "").trim())
            .filter(Boolean)
    )];
}

function findClaimPosition(sourceText, claimText) {
    const normalizedSource = normalizeText(sourceText);
    const normalizedClaim = normalizeText(claimText).trim();

    if (!normalizedSource || !normalizedClaim) {
        return Number.MAX_SAFE_INTEGER;
    }

    const directIndex = normalizedSource.indexOf(normalizedClaim);
    if (directIndex >= 0) {
        return directIndex;
    }

    const claimTokens = tokenizeText(claimText);
    if (claimTokens.length === 0) {
        return Number.MAX_SAFE_INTEGER;
    }

    const sourceTokens = tokenizeText(sourceText);
    const firstSharedToken = claimTokens.find((token) => sourceTokens.includes(token));
    if (!firstSharedToken) {
        return Number.MAX_SAFE_INTEGER;
    }

    return normalizedSource.indexOf(firstSharedToken);
}

function pickStrongerClaim(left, right) {
    const leftReasons = Array.isArray(left?.reasons) ? left.reasons.filter(Boolean) : [];
    const rightReasons = Array.isArray(right?.reasons) ? right.reasons.filter(Boolean) : [];
    const leftWeight = claimRiskWeight(left?.risk_level);
    const rightWeight = claimRiskWeight(right?.risk_level);
    const mergedSourceRefs = uniqueStringList([
        ...(Array.isArray(left?.source_refs) ? left.source_refs : []),
        ...(Array.isArray(right?.source_refs) ? right.source_refs : []),
    ]);

    function withMergedSourceRefs(claim) {
        return {
            ...claim,
            source_refs: mergedSourceRefs,
        };
    }

    if (leftWeight !== rightWeight) {
        return leftWeight > rightWeight ? withMergedSourceRefs(left) : withMergedSourceRefs(right);
    }

    if (leftReasons.length !== rightReasons.length) {
        return leftReasons.length > rightReasons.length ? withMergedSourceRefs(left) : withMergedSourceRefs(right);
    }

    return String(left?.text || "").length >= String(right?.text || "").length
        ? withMergedSourceRefs(left)
        : withMergedSourceRefs(right);
}

function normalizeSources(sources) {
    if (!Array.isArray(sources) || sources.length === 0) {
        return [];
    }

    const normalizedSources = [];
    const seenKeys = new Set();

    sources.forEach((source, index) => {
        const normalizedSource = {
            id: String(source?.id || `src_${index + 1}`).trim(),
            title: String(source?.title || "").trim(),
            uri: String(source?.uri || "").trim(),
            source_link: String(source?.source_link || "").trim(),
            domain: String(source?.domain || "").trim(),
            snippet: String(source?.snippet || "").trim(),
            authors: uniqueStringList(source?.authors),
            published_at: String(source?.published_at || "").trim(),
            source_type: String(source?.source_type || "unknown").trim() || "unknown",
        };
        const dedupeKey = Object.values(normalizedSource).join("::").toLowerCase();

        if (!normalizedSource.id || seenKeys.has(dedupeKey)) {
            return;
        }

        seenKeys.add(dedupeKey);
        normalizedSources.push(normalizedSource);
    });

    return normalizedSources;
}

function normalizeClaims(claims, sourceText, maxClaims = Infinity) {
    if (!Array.isArray(claims) || claims.length === 0) {
        return [];
    }

    const normalizedClaims = [];

    claims.forEach((claim) => {
        const text = String(claim?.text || "").trim();
        if (!text) {
            return;
        }

        const reasons = Array.isArray(claim?.reasons)
            ? claim.reasons.map((reason) => String(reason || "").trim()).filter(Boolean)
            : [];
        const source_refs = uniqueStringList(claim?.source_refs);

        const cleanedClaim = {
            text,
            category: claim?.category || "other",
            risk_level: claim?.risk_level || "low",
            reasons,
            source_refs,
        };

        const duplicateIndex = normalizedClaims.findIndex((existingClaim) =>
            claimTextsLooselyMatch(existingClaim.text, cleanedClaim.text)
        );

        if (duplicateIndex >= 0) {
            normalizedClaims[duplicateIndex] = pickStrongerClaim(normalizedClaims[duplicateIndex], cleanedClaim);
            return;
        }

        normalizedClaims.push(cleanedClaim);
    });

    return normalizedClaims
        .sort((left, right) =>
            findClaimPosition(sourceText, left.text) - findClaimPosition(sourceText, right.text) ||
            claimRiskWeight(right.risk_level) - claimRiskWeight(left.risk_level)
        )
        .slice(0, maxClaims);
}

function stabilizeClaims(generatedClaims, existingClaims, sourceText, maxClaims) {
    if (!Array.isArray(existingClaims) || existingClaims.length === 0) {
        return normalizeClaims(generatedClaims, sourceText, maxClaims);
    }

    const safeGeneratedClaims = normalizeClaims(generatedClaims, sourceText, maxClaims);
    const stableClaims = [];
    const usedGeneratedIndexes = new Set();

    existingClaims.forEach((existingClaim) => {
        const matchedIndex = safeGeneratedClaims.findIndex((generatedClaim, index) =>
            !usedGeneratedIndexes.has(index) &&
            claimTextsLooselyMatch(existingClaim?.text, generatedClaim?.text)
        );

        if (matchedIndex >= 0) {
            usedGeneratedIndexes.add(matchedIndex);
            const matchedClaim = safeGeneratedClaims[matchedIndex];
            stableClaims.push({
                ...matchedClaim,
                text: existingClaim?.text || matchedClaim?.text || "",
                category: matchedClaim?.category || existingClaim?.category || "other",
                risk_level: matchedClaim?.risk_level || existingClaim?.risk_level || "low",
                source_refs: uniqueStringList([
                    ...(Array.isArray(matchedClaim?.source_refs) ? matchedClaim.source_refs : []),
                    ...(Array.isArray(existingClaim?.source_refs) ? existingClaim.source_refs : []),
                ]),
            });
            return;
        }

        stableClaims.push({
            text: existingClaim?.text || "",
            category: existingClaim?.category || "other",
            risk_level: existingClaim?.risk_level || "low",
            reasons: Array.isArray(existingClaim?.reasons) ? existingClaim.reasons : [],
            source_refs: uniqueStringList(existingClaim?.source_refs),
        });
    });

    return normalizeClaims(stableClaims, sourceText, maxClaims);
}

async function analyzeText(text, petInfo, options = {}) {
    const {
        detailLevel = "brief",
        existingClaims = [],
    } = options;
    const maxClaims = MAX_STABLE_CLAIMS;

    const response = await fetch("http://model:8000/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(petInfo ? { text, petInfo, detailLevel, existingClaims } : { text, detailLevel, existingClaims }),
    });

    const data = await response.json();
    if (!response.ok) throw new Error("Model error");

    data.claims = stabilizeClaims(data.claims, existingClaims, text, maxClaims);
    data.sources = normalizeSources(data.sources);
    data.pet_assessments = normalizePetAssessments(data.pet_assessments, petInfo);
    const allergenCheck = buildAllergenCheck(text, petInfo, data.pet_assessments);

    data.allergen_check = allergenCheck;

    const resultForDb = {
        ...data,
        model_errors: Array.isArray(data.errors) ? data.errors : [],
        allergen_check: allergenCheck,
    };
    delete resultForDb.errors;

    return { data, resultForDb };
}

router.post("/", attachUserIfPresent, async (req, res) => {
    const {
        text,
        inputText = "",
        inputMode = "text",
        ocrText = "",
        imageFileName = "",
        imageDataUrl = "",
        detailLevel = "brief",
        existingClaims = [],
        saveAnalysis = true,
    } = req.body;
    const normalizedDetailLevel = detailLevel === "full" ? "full" : "brief";

    if (!text || !text.trim()) {
        return res.status(400).json({ error: "No text provided" });
    }

    if (normalizedDetailLevel === "full" && getUserPlan(req.user) !== "paid") {
        return res.status(403).json({
            error: "Išsamesnė analizė prieinama tik mokamo plano vartotojams.",
        });
    }

    try {
        const petInfo = req.user
            ? { hasPets: req.user.hasPets, pets: req.user.pets }
            : null;

        const { data, resultForDb } = await analyzeText(text, petInfo, {
            detailLevel: normalizedDetailLevel,
            existingClaims: Array.isArray(existingClaims) ? existingClaims : [],
        });

        if (toBoolean(saveAnalysis, true)) {
            const doc = await Analysis.create({
                inputText: inputText || "",
                inputMode,
                ocrText: inputMode === "image" ? ocrText : "",
                imageFileName,
                imageDataUrl,
                title: data.title || "",
                ...(req.user?._id ? { userId: req.user._id } : {}),
                ...(req.user?.email ? { userEmail: req.user.email.trim().toLowerCase() } : {}),
                result: resultForDb,
            });

            console.log("Saved analysis to MongoDB:", doc._id.toString());
        }
        return res.json(data);
    } catch (err) {
        console.error("Analyze route error:", err);
        return res
            .status(500)
            .json({ error: "Nepavyko atlikti analizės. Bandykite dar kartą vėliau." });
    }
});

module.exports = router;
module.exports.analyzeText = analyzeText;
