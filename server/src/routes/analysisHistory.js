const express = require("express");
const router = express.Router();
const Analysis = require("../models/analysis");
const { requireAuth } = require("../middleware/auth");

router.get("/", requireAuth, async (req, res) => {
    try {
        const userEmail = req.user?.email?.trim().toLowerCase();

        if (!userEmail) {
            return res.status(400).json({ error: "Naudotojo el. paštas nerastas." });
        }

        const analyses = await Analysis.find({ userEmail })
            .sort({ createdAt: -1 })
            .limit(50)
            .select("_id title inputText inputMode ocrText imageFileName imageDataUrl petScope selectedPetIndexes createdAt result userEmail")
            .lean();

        return res.json({ analyses });
    } catch (err) {
        console.error("History fetch error:", err);
        return res.status(500).json({ error: "Nepavyko gauti analizių istorijos." });
    }
});

router.delete("/:id", requireAuth, async (req, res) => {
    try {
        const userEmail = req.user?.email?.trim().toLowerCase();
        const analysisId = req.params.id;

        const deletedAnalysis = await Analysis.findOneAndDelete({
            _id: analysisId,
            userEmail,
        });

        if (!deletedAnalysis) {
            return res.status(404).json({ error: "Analizė nerasta." });
        }

        return res.json({ success: true });
    } catch (err) {
        console.error("Delete analysis error:", err);
        return res.status(500).json({ error: "Nepavyko ištrinti analizės." });
    }
});

async function renameAnalysisTitle(req, res) {
    try {
        const userEmail = req.user?.email?.trim().toLowerCase();
        const analysisId = req.params.id;
        const title = String(req.body?.title || "").trim().slice(0, 120);

        const updatedAnalysis = await Analysis.findOneAndUpdate(
            {
                _id: analysisId,
                userEmail,
            },
            { title },
            {
                returnDocument: "after",
                runValidators: true,
            }
        )
            .select("_id title")
            .lean();

        if (!updatedAnalysis) {
            return res.status(404).json({ error: "Analizė nerasta." });
        }

        return res.json({ success: true, analysis: updatedAnalysis });
    } catch (err) {
        console.error("Rename analysis error:", err);
        return res.status(500).json({ error: "Nepavyko pervadinti analizės." });
    }
}

router.put("/:id/title", requireAuth, renameAnalysisTitle);
router.post("/:id/title", requireAuth, renameAnalysisTitle);

module.exports = router;
