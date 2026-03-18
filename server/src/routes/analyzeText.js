const express = require('express');
const router = express.Router();
const Analysis = require("../models/analysis");

async function analyzeText(text) {
    const response = await fetch('http://model:8000/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
    });
    const data = await response.json();

    if (!response.ok) throw new Error('Model error');

    const resultForDb = { ...data, model_errors: data.errors || [] };
    delete resultForDb.errors;

    const doc = await Analysis.create({ inputText: text, result: resultForDb });
    console.log("Saved analysis to MongoDB:", doc._id.toString());
    return data;
}

router.post('/', async (req, res) => {
    const { text } = req.body;
    if (!text || !text.trim()) {
        return res.status(400).json({ error: 'No text provided' });
    }
    try {
        const data = await analyzeText(text);
        return res.json(data);
    } catch (err) {
        console.error('Analyze route error:', err);
        res.status(500).json({ error: 'Nepavyko atlikti analizės. Bandykite dar kartą vėliau.' });
    }
});

module.exports = router;
module.exports.analyzeText = analyzeText;