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

        const petInfo = req.user
            ? { hasPets: req.user.hasPets, pets: req.user.pets }
            : null;

        const analysisResult = await analyzeText(extractedText, petInfo);
        return res.json(analysisResult);

    } catch (err) {
        console.error('analyze-image error:', err);
        return res.status(500).json({ error: err.message });
    }
});

async function extractTextFromImage(imageBuffer) {
    const formData = new FormData();

    formData.append(
        'file',
        new Blob([imageBuffer]),
        'image.jpg'
    );

    const response = await fetch('http://model:8000/imageToText', {
        method: 'POST',
        body: formData,
    });

    if (!response.ok) {
        const text = await response.text();
        throw new Error(`OCR failed: ${text}`);
    }

    const data = await response.json();
    return data.text;
}

module.exports = router;
