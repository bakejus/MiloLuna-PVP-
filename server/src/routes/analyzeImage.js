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

// mock for now, since we don't have a visual model ready. In the future, this function will call the actual visual model to extract text from the image.
async function extractTextFromImage(imageBuffer, mimeType) {
    await new Promise(r => setTimeout(r, 800));
    return `
        Sudėtis: Vištienos mėsa (42%), bulvių krakmolas, vandens lęšiai,
        sojų aliejus, druska, konservantai (E211, E202),
        spalvos stabilizatorius (E120), kvapiosios medžiagos.
        Baltymai: 8g/100g. Riebalai: 5g/100g.
    `.trim();
}

module.exports = router;
