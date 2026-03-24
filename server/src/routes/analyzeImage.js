const express = require('express');
const multer = require('multer');
const { analyzeText } = require('./analyzeText.js');
const { attachUserIfPresent } = require('../middleware/auth'); // <-- add this

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

router.post('/', attachUserIfPresent, upload.single('image'), async (req, res) => {
    try {
        const imageBuffer = req.file?.buffer;
        if (!imageBuffer) {
            return res.status(400).json({ error: 'No image provided' });
        }

        const extractedText = await extractTextFromImage(imageBuffer, req.file.mimetype);
        return res.json(extractedText);

    } catch (err) {
        console.error('analyze-image error:', err);
        return res.status(500).json({ error: err.message });
    }
});

async function extractTextFromImage(imageBuffer, mimetype) {
    const formData = new FormData();

    const blob = new Blob([imageBuffer], { type: mimetype });

    formData.append('file', blob, 'image.jpg');

    const response = await fetch('http://model:8000/imageToText', {
        method: 'POST',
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
