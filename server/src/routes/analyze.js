const express = require('express');
const router = express.Router();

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

        if (!response.ok) {
            return res.status(response.status).json({
                error: 'Model error',
                details: data,
            });
        }

        res.json(data);
    } catch (err) {
        res.status(500).json({ error: 'Failed to reach Python model: ' + err.message });
    }
});

module.exports = router;
