const express = require("express");
const router = express.Router();
const Analysis = require("../models/analysis");
const { User } = require("../models/user");
const { requireAuth, getUserPlan } = require("../middleware/auth");
const {
    getValidSelectedPetIndexes,
    normalizePetScopeForHistory,
} = require("./analyzeText.js");

router.get("/", requireAuth, async (req, res) => {
    try {
        const userEmail = req.user?.email?.trim().toLowerCase();

        if (!userEmail) {
            return res.status(400).json({ error: "Naudotojo el. paštas nerastas." });
        }

        const analyses = await Analysis.find({ userEmail })
            .sort({ createdAt: -1 })
            .limit(50)
            .select("_id title fullTitle inputText inputMode ocrText imageFileName imageDataUrl petScope selectedPetIndexes savedProduct createdAt result userEmail")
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

function normalizeProductRating(value) {
    if (value === null || typeof value === "undefined" || value === "") {
        return null;
    }

    const rating = Number(value);
    if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
        return null;
    }

    return rating;
}

async function saveAnalysisProduct(req, res) {
    try {
        if (getUserPlan(req.user) !== "paid") {
            return res.status(403).json({ error: "Personalizavimas prieinamas tik mokamo plano vartotojams." });
        }

        const userEmail = req.user?.email?.trim().toLowerCase();
        const analysisId = req.params.id;
        const name = String(req.body?.name || "").trim().slice(0, 120);
        const components = Array.isArray(req.body?.components)
            ? req.body.components.map((component) => String(component || "").trim()).filter(Boolean).slice(0, 30)
            : [];
        const rating = normalizeProductRating(req.body?.rating);
        const ratingReason = String(req.body?.ratingReason || "").trim().slice(0, 700);

        const userPetsLength = Array.isArray(req.user?.pets) ? req.user.pets.length : 0;
        const selectedPetIndexes = getValidSelectedPetIndexes(req.body?.selectedPetIndexes, userPetsLength);
        const petScope = normalizePetScopeForHistory(req.body?.petScope, selectedPetIndexes, userPetsLength);

        if (!name) {
            return res.status(400).json({ error: "Trūksta produkto pavadinimo." });
        }

        const updatedAnalysis = await Analysis.findOneAndUpdate(
            {
                _id: analysisId,
                userEmail,
            },
            {
                $set: {
                    savedProduct: {
                        name,
                        components,
                        rating,
                        ratingReason,
                        petScope,
                        selectedPetIndexes,
                        savedAt: new Date(),
                    },
                },
            },
            {
                returnDocument: "after",
                runValidators: true,
            }
        )
            .select("_id savedProduct")
            .lean();

        if (!updatedAnalysis) {
            return res.status(404).json({ error: "Analizė nerasta." });
        }

        const userId = req.user?.userId || req.user?._id;
        if (userId && selectedPetIndexes.length > 0) {
            const user = await User.findById(userId);
            if (user && Array.isArray(user.pets)) {
                const nextPets = user.pets.map((pet, index) => {
                    if (!selectedPetIndexes.includes(String(index))) {
                        return pet;
                    }

                    const petProducts = Array.isArray(pet.products) ? pet.products.slice() : [];
                    const existingIndex = petProducts.findIndex((product) => String(product?.name || "").trim().toLowerCase() === name.toLowerCase());
                    const nextProduct = {
                        name,
                        rating,
                        ratingReason,
                        components,
                        addedAt: new Date(),
                    };

                    if (existingIndex >= 0) {
                        const existingProduct = petProducts[existingIndex];
                        petProducts[existingIndex] = {
                            ...existingProduct,
                            ...nextProduct,
                            components: Array.from(new Set([...(Array.isArray(existingProduct.components) ? existingProduct.components : []), ...components])),
                            rating: rating === null ? (existingProduct.rating === null || typeof existingProduct.rating === "undefined" ? null : existingProduct.rating) : rating,
                            ratingReason: ratingReason || String(existingProduct.ratingReason || "").trim(),
                        };
                    } else {
                        petProducts.unshift(nextProduct);
                    }

                    return {
                        ...pet.toObject(),
                        products: petProducts,
                    };
                });

                user.pets = nextPets;
                await user.save();
            }
        }

        return res.json({ success: true, analysis: updatedAnalysis });
    } catch (err) {
        console.error("Save analysis product error:", err);
        return res.status(500).json({ error: "Nepavyko išsaugoti produkto analizės istorijoje." });
    }
}

router.put("/:id/product", requireAuth, saveAnalysisProduct);
router.post("/:id/product", requireAuth, saveAnalysisProduct);

module.exports = router;
