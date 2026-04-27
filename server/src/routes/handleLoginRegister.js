const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const {User} = require("../models/user");
const { requireAuth } = require("../middleware/auth");
const { runLegacyNormalization } = require("../services/legacyNormalization");

const router = express.Router();
let activeLegacyNormalizationPromise = null;

function normalizePlan(plan) {
    return plan === "paid" ? "paid" : "free";
}

function serializeUser(user) {
    return {
        id: user._id,
        name: user.name,
        email: user.email,
        profileCompleted: user.profileCompleted,
        hasPets: user.hasPets,
        pets: user.pets,
        plan: normalizePlan(user.plan),
    };
}

function normalizeStringList(values) {
    if (!Array.isArray(values)) {
        return [];
    }

    return values
        .map((value) => String(value || "").trim())
        .filter(Boolean);
}

function sanitizePets(pets) {
    if (!Array.isArray(pets)) {
        return [];
    }

    return pets.map((pet) => {
        const parsedAge = Number(pet?.age);
        const parsedWeightRaw = pet?.weight;
        const hasWeight = parsedWeightRaw !== "" && parsedWeightRaw !== null && typeof parsedWeightRaw !== "undefined";
        const parsedWeight = hasWeight ? Number(parsedWeightRaw) : null;

        return {
            type: pet?.type === "kate" ? "kate" : "suo",
            name: String(pet?.name || "").trim(),
            age: Number.isFinite(parsedAge) ? parsedAge : -1,
            breed: String(pet?.breed || "").trim(),
            weight: hasWeight && Number.isFinite(parsedWeight) ? parsedWeight : null,
            allergies: normalizeStringList(pet?.allergies),
            intolerances: normalizeStringList(pet?.intolerances),
            diseases: normalizeStringList(pet?.diseases),
        };
    });
}

function validatePets(pets) {
    if (!Array.isArray(pets) || pets.length === 0) {
        return "Reikia pateikti bent vieno augintinio informaciją.";
    }

    for (const pet of pets) {
        if (!pet.name) {
            return "Kiekvienas augintinis turi turėti vardą.";
        }

        if (!Number.isFinite(pet.age) || pet.age < 0) {
            return "Kiekvienam augintiniui nurodykite teisingą amžių.";
        }

        if (pet.weight !== null && (!Number.isFinite(pet.weight) || pet.weight < 0)) {
            return "Jei nurodomas svoris, jis turi būti teigiamas skaičius.";
        }
    }

    return null;
}

function validatePassword(password) {
    const hasMinLength = password.length >= 6;
    const hasUppercase = /[A-Z]/.test(password);
    const hasNumber = /[0-9]/.test(password);

    return hasMinLength && hasUppercase && hasNumber;
}

router.post("/register", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !name.trim() || !email || !password) {
            return res.status(400).json({ error: "Vardas, email ir slaptažodis yra privalomi." });
        }

        if (!validatePassword(password)) {
            return res.status(400).json({
                error: "Slaptažodis turi būti bent 6 simbolių, turėti bent vieną didžiąją raidę ir vieną skaičių."
            });
        }

        const existingUser = await User.findOne({ email: email.toLowerCase() });
        if (existingUser) {
            return res.status(400).json({ error: "Toks vartotojas jau egzistuoja." });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const user = await User.create({
            name: name.trim(),
            email: email.toLowerCase(),
            passwordHash,
        });

        return res.status(201).json({
            message: "Registracija sėkminga.",
            user: serializeUser(user),
        });
    } catch (err) {
        console.error("Register error:", err);
        return res.status(500).json({ error: "Serverio klaida registracijos metu." });
    }
});

router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: "Email ir slaptažodis yra privalomi." });
        }

        const user = await User.findOne({ email: email.toLowerCase() });
        if (!user) {
            return res.status(400).json({ error: "Neteisingi prisijungimo duomenys." });
        }

        const isValidPassword = await bcrypt.compare(password, user.passwordHash);
        if (!isValidPassword) {
            return res.status(400).json({ error: "Neteisingi prisijungimo duomenys." });
        }

        const token = jwt.sign(
            { userId: user._id, email: user.email },
            process.env.JWT_SECRET || "dev_secret_change_me",
            { expiresIn: "7d" }
        );

        return res.json({
            message: "Prisijungimas sėkmingas.",
            token,
            user: serializeUser(user),
        });
    } catch (err) {
        console.error("Login error:", err);
        return res.status(500).json({ error: "Serverio klaida prisijungimo metu." });
    }
});

router.post("/complete-profile", async (req, res) => {
    try {
        const { email, hasPets, pets } = req.body;

        if (!email) {
            return res.status(400).json({ error: "Trūksta vartotojo el. pašto." });
        }

        const user = await User.findOne({ email: email.toLowerCase() });

        if (!user) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        if (typeof hasPets !== "boolean") {
            return res.status(400).json({ error: "Reikia nurodyti, ar vartotojas turi gyvūną." });
        }

        const normalizedPets = sanitizePets(pets);

        if (hasPets) {
            const petsValidationError = validatePets(normalizedPets);
            if (petsValidationError) {
                return res.status(400).json({ error: petsValidationError });
            }
        }

        await User.updateOne(
            { email: email.toLowerCase() },
            {
                $set: {
                    hasPets,
                    pets: hasPets ? normalizedPets : [],
                    profileCompleted: true,
                    plan: normalizePlan(user.plan),
                },
            }
        );

        const updatedUser = await User.findOne({ email: email.toLowerCase() });

        return res.json({
            message: "Profilio informacija išsaugota.",
            user: serializeUser(updatedUser),
        });
    } catch (err) {
        console.error("Complete profile error:", err);
        if (err?.name === "ValidationError") {
            return res.status(400).json({ error: "Nepavyko išsaugoti profilio dėl netinkamų paskyros duomenų. Bandykite dar kartą." });
        }
        return res.status(500).json({ error: "Serverio klaida išsaugant profilio informaciją." });
    }
});

router.get("/profile", requireAuth, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId || req.user._id);

        if (!user) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        return res.json({ user: serializeUser(user) });
    } catch (err) {
        console.error("Fetch profile error:", err);
        return res.status(500).json({ error: "Serverio klaida gaunant profili." });
    }
});

router.post("/normalize-legacy-data", requireAuth, async (req, res) => {
    try {
        if (!activeLegacyNormalizationPromise) {
            activeLegacyNormalizationPromise = runLegacyNormalization()
                .finally(() => {
                    activeLegacyNormalizationPromise = null;
                });
        }

        const result = await activeLegacyNormalizationPromise;

        return res.json({
            message: "Seni paskyrų ir analizių duomenys atnaujinti.",
            ...result,
        });
    } catch (err) {
        console.error("Normalize legacy data error:", err);
        return res.status(500).json({ error: "Nepavyko atnaujinti senų duomenų." });
    }
});

async function updateProfile(req, res) {
    try {
        const { name, hasPets, pets } = req.body;

        const user = await User.findById(req.user.userId || req.user._id);
        if (!user) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        if (typeof hasPets !== "boolean") {
            return res.status(400).json({ error: "Reikia nurodyti, ar vartotojas turi augintinių." });
        }

        const normalizedPets = sanitizePets(pets);

        if (hasPets) {
            const petsValidationError = validatePets(normalizedPets);
            if (petsValidationError) {
                return res.status(400).json({ error: petsValidationError });
            }
        }

        await User.updateOne(
            { _id: user._id },
            {
                $set: {
                    name: (name || "").trim(),
                    hasPets,
                    pets: hasPets ? normalizedPets : [],
                    profileCompleted: true,
                    plan: normalizePlan(user.plan),
                },
            }
        );

        const updatedUser = await User.findById(user._id);

        return res.json({
            message: "Profilis atnaujintas.",
            user: serializeUser(updatedUser),
        });
    } catch (err) {
        console.error("Update profile error:", err);
        if (err?.name === "ValidationError") {
            return res.status(400).json({ error: "Nepavyko atnaujinti profilio dėl netinkamų paskyros duomenų. Bandykite dar kartą." });
        }
        return res.status(500).json({ error: "Serverio klaida atnaujinant profilį." });
    }
}

router.put("/profile", requireAuth, updateProfile);
router.post("/profile/update", requireAuth, updateProfile);

router.put("/plan", requireAuth, async (req, res) => {
    try {
        const requestedPlan = String(req.body?.plan || "").trim().toLowerCase();

        if (!["free", "paid"].includes(requestedPlan)) {
            return res.status(400).json({ error: "Neteisingas plano pasirinkimas." });
        }

        const user = await User.findById(req.user.userId || req.user._id);
        if (!user) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        user.plan = requestedPlan;
        await user.save();

        return res.json({
            message: requestedPlan === "paid"
                ? "Mokamas planas aktyvuotas."
                : "Nemokamas planas aktyvuotas.",
            user: serializeUser(user),
        });
    } catch (err) {
        console.error("Update plan error:", err);
        return res.status(500).json({ error: "Serverio klaida atnaujinant planą." });
    }
});

router.put("/change-password", requireAuth, async (req, res) => {
    try {
        const { oldPassword, newPassword } = req.body;
        const userId = req.user.userId || req.user._id;

        if (!oldPassword || !newPassword) {
            return res.status(400).json({ error: "Trūksta slaptažodžio laukų." });
        }

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        const isValid = await bcrypt.compare(oldPassword, user.passwordHash);
        if (!isValid) {
            return res.status(400).json({ error: "Neteisingas senas slaptažodis." });
        }

        if (!validatePassword(newPassword)) {
            return res.status(400).json({
                error: "Naujas slaptažodis turi būti bent 6 simbolių, turėti bent vieną didžiąją raidę ir vieną skaičių."
            });
        }

        user.passwordHash = await bcrypt.hash(newPassword, 10);
        await user.save();

        return res.json({ message: "Slaptažodis pakeistas." });
    } catch (err) {
        console.error("Change password error:", err);
        return res.status(500).json({ error: "Serverio klaida." });
    }
});

router.delete("/delete-account", requireAuth, async (req, res) => {
    try {
        const userId = req.user.userId || req.user._id;

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        await User.findByIdAndDelete(userId);

        return res.json({ message: "Paskyra ištrinta." });
    } catch (err) {
        console.error("Delete account error:", err);
        return res.status(500).json({ error: "Serverio klaida." });
    }
});

module.exports = router;
