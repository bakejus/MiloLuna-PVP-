const express = require("express");
const multer = require("multer");
const Analysis = require("../models/analysis");
const { analyzeText } = require("./analyzeText.js");
const { attachUserIfPresent } = require("../middleware/auth");
const heicConvert = require("heic-convert");

const router = express.Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024, // 10 MB
    },
});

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

router.post("/", attachUserIfPresent, upload.single("image"), async (req, res) => {
    try {
        const orgBuffer = req.file?.buffer;
        if (!orgBuffer) {
            return res.status(400).json({ error: "No image provided" });
        }

        // jau normalizuota
        const normalizedImage = await normalizeImageForOcr(orgBuffer, req.file?.mimetype);
        const imageBuffer = normalizedImage.buffer;
        const mimeType = normalizedImage.mimetype;

        const inputText = String(req.body?.inputText || "").trim();
        const imageDataUrl = `data:${mimeType};base64,${imageBuffer.toString("base64")}`;
        const imageFileName = req.file?.originalname || "";
        const inputMode = "image";

        const extracted = await extractTextFromImage(imageBuffer, mimeType);
        const ocrText = extracted.text?.trim() || "";

        const textToAnalyze = [ocrText, inputText].filter(Boolean).join("\n\n");
        if (!textToAnalyze) {
            return res.status(400).json({ error: "Nepavyko gauti teksto analizei." });
        }

        const petInfo = req.user
            ? { hasPets: req.user.hasPets, pets: req.user.pets }
            : null;

        const { data, resultForDb } = await analyzeText(textToAnalyze, petInfo);

        const doc = await Analysis.create({
            inputText: inputText || "",
            inputMode,
            ocrText,
            imageFileName,
            imageDataUrl,
            title: data.title || "",
            ...(req.user?._id ? { userId: req.user._id } : {}),
            ...(req.user?.email ? { userEmail: req.user.email.trim().toLowerCase() } : {}),
            result: resultForDb,
        });

        console.log("Saved image analysis to MongoDB:", doc._id.toString());
        return res.json({
            ...data,
            ocrText,
        });
    } catch (err) {
        console.error("analyze-image error:", err);

        if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({ error: "Nuotrauka per didelė. Maksimalus dydis: 10 MB." });
        }

        return res.status(500).json({ error: err.message || "Nepavyko atlikti analizės." });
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
