const express = require('express');
const router = express.Router();
const Analysis = require("../models/analysis");

router.post('/', async (req, res) => {
    const { text } = req.body;

    if (!text || !text.trim()) {
        return res.status(400).json({ error: 'No text provided' });
    }

    try {
        const response = await fetch('http://model:8000/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text }),
        });

        const data = await response.json();

        // Jeigu modelis grazina klaida, nerasom i DB
        if (!response.ok) {
            return res.status(response.status).json({
                error: 'Model error',
                details: data,
            });
        }


        const resultForDb = {
            ...data,
            model_errors: data.errors || [],
        };

        delete resultForDb.errors;

        // Irasoma tik sekminga analize i DB
        const doc = await Analysis.create({
            inputText: text,
            result: resultForDb,
        });

        console.log("Saved analysis to MongoDB:", doc._id.toString());

        return res.json(data);
    } catch (err) {
        console.error('Analyze route error:', err);
        res.status(500).json({
        error: 'Nepavyko atlikti analizės. Bandykite dar kartą vėliau.'
        });
    }
});

module.exports = router;
