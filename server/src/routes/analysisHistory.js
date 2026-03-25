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

        const analyses = await Analysis.find({ userEmail: userEmail })
            .sort({ createdAt: -1 })
            .select("inputText createdAt result.rating userEmail")
            .lean();

        return res.json({ analyses });
    } catch (err) {
        console.error("History fetch error:", err);
        return res.status(500).json({ error: "Nepavyko gauti analizių istorijos." });
    }
});

module.exports = router;
