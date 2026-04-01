const express = require("express");
const multer = require("multer");
const Analysis = require("../models/analysis");
const { analyzeText } = require("./analyzeText.js");
const { attachUserIfPresent } = require("../middleware/auth");

const router = express.Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024, // 10 MB
    },
});

router.post("/", attachUserIfPresent, upload.single("image"), async (req, res) => {
    try {
        const imageBuffer = req.file?.buffer;
        if (!imageBuffer) {
            return res.status(400).json({ error: "No image provided" });
        }

        const inputText = String(req.body?.inputText || "").trim();
        const imageDataUrl = String(req.body?.imageDataUrl || "");
        const imageFileName = req.file?.originalname || "";
        const inputMode = "image";

        const extracted = await extractTextFromImage(imageBuffer, req.file.mimetype);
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
        return res.json(data);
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
