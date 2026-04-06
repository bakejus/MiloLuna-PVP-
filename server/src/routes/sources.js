const express = require("express");

const router = express.Router();
const MODEL_HOST = process.env.MODEL_HOST || "model";
const MODEL_PORT = process.env.MODEL_PORT || 8000;

router.get("/", async (_req, res) => {
    try {
        const response = await fetch(`http://${MODEL_HOST}:${MODEL_PORT}/sources`);
        const data = await response.json();

        if (!response.ok || data.error) {
            throw new Error(data.error || "Nepavyko gauti šaltinių sąrašo.");
        }

        return res.json({
            sources: Array.isArray(data.sources) ? data.sources : [],
        });
    } catch (error) {
        console.error("Sources fetch error:", error);
        return res.status(500).json({ error: "Nepavyko gauti šaltinių sąrašo." });
    }
});

module.exports = router;
