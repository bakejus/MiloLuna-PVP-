const express = require("express");
const multer = require("multer");
const Analysis = require("../models/analysis");
const {
    analyzeText,
    resolvePetInfoForRequest,
    getValidSelectedPetIndexes,
    normalizePetScopeForHistory,
    buildAnalysisTitle,
    collectRatedProductsFromPets,
} = require("./analyzeText.js");
const { attachUserIfPresent, getUserPlan } = require("../middleware/auth");
const heicConvert = require("heic-convert");

const router = express.Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024, // 10 MB
        files: 4,
    },
});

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

async function normalizeImageForOcr(buffer, mimetype) {
    const lowerType = String(mimetype || "").toLowerCase();

    const isHeic =
        lowerType.includes("heic") ||
        lowerType.includes("heif");

    if (!isHeic) {
        return {
            buffer,
            mimetype: mimetype || "image/jpeg",
            extension: "jpg",
        };
    }

    const convertedBuffer = await heicConvert({
        buffer,
        format: "JPEG",
        quality: 0.9,
    });

    return {
        buffer: Buffer.from(convertedBuffer),
        mimetype: "image/jpeg",
        extension: "jpg",
    };
}

router.post("/", attachUserIfPresent, upload.array("images", 4), async (req, res) => {
    try {
        const files = req.files;
        if (!files || files.length === 0) {
            return res.status(400).json({ error: "Nepridėta jokių nuotraukų." });
        }
        if (files.length > 4) {
            return res.status(400).json({ error: "Galite įkelti ne daugiau kaip 4 nuotraukas." });
        }

        const inputText = String(req.body?.inputText || "").trim();
        const detailLevel = req.body?.detailLevel === "full" ? "full" : "brief";
        const saveAnalysis = toBoolean(req.body?.saveAnalysis, true);

        if (detailLevel === "full" && getUserPlan(req.user) !== "paid") {
            return res.status(403).json({
                error: "Išsamesnė analizė prieinama tik mokamo plano vartotojams.",
            });
        }

        const processingResults = await Promise.all(files.map(async (file) => {
            const normalized = await normalizeImageForOcr(file.buffer, file.mimetype);
            const extracted = await extractTextFromImage(normalized.buffer, normalized.mimetype);

            return {
                ocrText: extracted.text?.trim() || "",
                dataUrl: `data:${normalized.mimetype};base64,${normalized.buffer.toString("base64")}`,
                fileName: file.originalname
            };
        }));

        const ocrResults = processingResults.map(r => r.ocrText).filter(Boolean);
        const processedImageUrls = processingResults.map(r => r.dataUrl);
        const fileNames = processingResults.map(r => r.fileName);

        const combinedOcrText = ocrResults.join("\n\n");
        const textToAnalyze = [combinedOcrText, inputText].filter(Boolean).join("\n\n");

        if (!textToAnalyze) {
            return res.status(400).json({ error: "Nepavyko gauti teksto analizei iš pateiktų nuotraukų." });
        }

        const existingClaims = (() => {
            if (!req.body?.existingClaims) return [];
            try {
                const parsed = JSON.parse(req.body.existingClaims);
                return Array.isArray(parsed) ? parsed : [];
            } catch (e) {
                return [];
            }
        })();
        const scoreBaseline = (() => {
            if (!req.body?.scoreBaseline) return null;
            if (typeof req.body.scoreBaseline !== "string") return req.body.scoreBaseline;
            try {
                return JSON.parse(req.body.scoreBaseline);
            } catch {
                return null;
            }
        })();

        const canUsePersonalization = getUserPlan(req.user) === "paid";
        const userPetsLength = canUsePersonalization && Array.isArray(req.user?.pets) ? req.user.pets.length : 0;
        const selectedPetIndexesForHistory = canUsePersonalization
            ? getValidSelectedPetIndexes(req.body?.selectedPetIndexes, userPetsLength)
            : [];
        const petScopeForHistory = canUsePersonalization
            ? normalizePetScopeForHistory(req.body?.petScope, selectedPetIndexesForHistory, userPetsLength)
            : "none";
        const petInfo = canUsePersonalization
            ? resolvePetInfoForRequest(req, petScopeForHistory, selectedPetIndexesForHistory)
            : null;
        const savedProducts = canUsePersonalization
            ? collectRatedProductsFromPets(req.user?.pets, selectedPetIndexesForHistory)
            : [];

        const { data, resultForDb } = await analyzeText(textToAnalyze, petInfo, {
            detailLevel,
            existingClaims,
            savedProducts,
            scoreBaseline,
        });

        if (saveAnalysis) {
            const doc = await Analysis.create({
                inputText: inputText || "",
                inputMode: "image",
                ocrText: combinedOcrText,
                imageFileName: fileNames,
                imageDataUrl: processedImageUrls,
                petScope: petScopeForHistory,
                selectedPetIndexes: selectedPetIndexesForHistory,
                result: resultForDb,
                title: buildAnalysisTitle(data.title, data.summary, inputText, combinedOcrText),
                ...(req.user?._id ? { userId: req.user._id } : {}),
                ...(req.user?.email ? { userEmail: req.user.email.trim().toLowerCase() } : {}),
            });

            console.log("Saved batch image analysis to MongoDB.", doc._id.toString());
            return res.json({
                ...data,
                ocrText: combinedOcrText,
                analysisId: doc._id.toString(),
            });
        }

        return res.json({
            ...data,
                           fullTitle: String(data.title || "").trim(),
            ocrText: combinedOcrText
        });

    } catch (err) {
        console.error("analyze-image error:", err);

        if (err.code === "LIMIT_FILE_COUNT") {
            return res.status(400).json({ error: "Galite įkelti ne daugiau kaip 4 nuotraukas." });
        }
        if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({ error: "Viena iš nuotraukų per didelė. Maksimalus dydis: 10 MB." });
        }

        return res.status(500).json({ error: "Serverio klaida apdorojant nuotraukas." });
    }
});

async function extractTextFromImage(imageBuffer, mimetype) {
    const formData = new FormData();
    const blob = new Blob([imageBuffer], { type: mimetype });

    formData.append("file", blob, "image.jpg");

    const response = await fetch("http://model:8000/imageToText", {
        method: "POST",
        body: formData,
    });

    if (!response.ok) {
        const text = await response.text();
        throw new Error(`OCR failed: ${text}`);
    }

    const data = await response.json();
    return { text: data.text };
}

module.exports = router;
