const express = require("express");
const router = express.Router();
const Analysis = require("../models/analysis");
const { attachUserIfPresent } = require("../middleware/auth");

async function analyzeText(text, petInfo) {
    const response = await fetch("http://model:8000/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Only include petInfo if it exists, otherwise send just text
        body: JSON.stringify(petInfo ? { text, petInfo } : { text }),
    });

    const data = await response.json();
    if (!response.ok) throw new Error("Model error");

    const resultForDb = { ...data, model_errors: data.errors || [] };
    delete resultForDb.errors;

    return { data, resultForDb };
}

router.post("/", attachUserIfPresent, async (req, res) => {
    const { text } = req.body;
    if (!text || !text.trim()) {
        return res.status(400).json({ error: "No text provided" });
    }

    try {
        // If logged in, attach pet info, if not, keep it null
        const petInfo = req.user
            ? { hasPets: req.user.hasPets, pets: req.user.pets }
            : null;

        const { data, resultForDb } = await analyzeText(text, petInfo);

        const doc = await Analysis.create({
            inputText: text,
            ...(req.user?._id ? { userId: req.user._id } : {}),
            result: resultForDb,
        });

        console.log("Saved analysis to MongoDB:", doc._id.toString());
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
