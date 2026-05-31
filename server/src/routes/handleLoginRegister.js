const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const {User} = require("../models/user");
const Analysis = require("../models/analysis");
const { requireAuth, getUserRole } = require("../middleware/auth");
const { getJwtSecret } = require("../config/security");
const crypto = require("crypto");
const { sendVerificationEmail, getVerificationClientUrl, sendPasswordResetEmail } = require("../services/emailService");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { validatePassword } = require("../utils/password");
const { normalizeDisplayName, validateDisplayName } = require("../utils/profileValidation");

const router = express.Router();
const PRIVACY_POLICY_VERSION = "2026-05-17";
const uploadDir = path.join(__dirname, "../../uploads/profile-images");

if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },

    filename: (req, file, cb) => {
        const uniqueName =
            Date.now() + "-" + Math.round(Math.random() * 1e9);

        cb(
            null,
            uniqueName + path.extname(file.originalname)
        );
    },
});

const fileFilter = (req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];

    if (!allowed.includes(file.mimetype)) {
        return cb(new Error("Leidžiami tik JPG, PNG arba WEBP failai."));
    }

    cb(null, true);
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024,
    },
});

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
        products: Array.isArray(user.products) ? user.products : [],
        plan: normalizePlan(user.plan),
        role: getUserRole(user),
        privacyPolicyAccepted: !!user.privacyPolicyAccepted,
        privacyPolicyAcceptedAt: user.privacyPolicyAcceptedAt || null,
        privacyPolicyVersion: user.privacyPolicyVersion || "",
        profileImage: user.profileImage || "",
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

function normalizeGender(value) {
    const normalized = String(value || "").trim().toLowerCase();

    if (["male", "m", "patinas", "stud", "sutinas"].includes(normalized)) {
        return "male";
    }

    if (["female", "f", "patelė", "patele", "patelė"].includes(normalized)) {
        return "female";
    }

    return "male";
}

function normalizeProductRating(value) {
    const rating = Number(value);
    if (!Number.isFinite(rating)) {
        return null;
    }

    return Math.min(10, Math.max(1, Math.round(rating)));
}

function normalizeProductRatingReason(value) {
    return String(value || "").trim().slice(0, 700);
}

function normalizeProducts(products) {
    if (!Array.isArray(products)) {
        return [];
    }

    return products
        .map((product) => {
            const name = String(product?.name || product?.title || "").trim();
            const rating = normalizeProductRating(product?.rating);

            if (!name) {
                return null;
            }

            const addedAt = product?.addedAt ? new Date(product.addedAt) : new Date();

            return {
                name,
                rating: rating === null ? null : rating,
                components: Array.isArray(product?.components) ? product.components.map((c) => String(c || "").trim()).filter(Boolean) : [],
                ratingReason: normalizeProductRatingReason(product?.ratingReason),
                addedAt: Number.isNaN(addedAt.getTime()) ? new Date() : addedAt,
            };
        })
        .filter(Boolean);
}

function normalizePetProducts(products) {
    if (!Array.isArray(products)) {
        return [];
    }

    return products
        .map((product) => {
            const name = String(product?.name || product?.title || "").trim();
            if (!name) {
                return null;
            }

            const ratingValue = normalizeProductRating(product?.rating);
            const addedAt = product?.addedAt ? new Date(product.addedAt) : new Date();

            return {
                name,
                rating: ratingValue === null ? null : ratingValue,
                components: Array.isArray(product?.components)
                    ? product.components.map((c) => String(c || "").trim()).filter(Boolean)
                    : [],
                ratingReason: normalizeProductRatingReason(product?.ratingReason),
                addedAt: Number.isNaN(addedAt.getTime()) ? new Date() : addedAt,
            };
        })
        .filter(Boolean);
}

function estimateBirthDateFromAge(ageValue) {
    const age = Number(ageValue);
    if (!Number.isFinite(age) || age <= 0) {
        return null;
    }

    const date = new Date();
    date.setUTCHours(12, 0, 0, 0);
    date.setUTCFullYear(date.getUTCFullYear() - age);
    return date;
}

function parseBirthDateValue(pet) {
    const rawBirthDate = pet?.birthDate ?? pet?.birthdate ?? pet?.bornAt ?? null;

    if (rawBirthDate) {
        const parsed = new Date(rawBirthDate);
        if (!Number.isNaN(parsed.getTime())) {
            parsed.setUTCHours(12, 0, 0, 0);
            return parsed;
        }
    }

    return estimateBirthDateFromAge(pet?.age);
}

function sanitizePets(pets) {
    if (!Array.isArray(pets)) {
        return [];
    }

    return pets.map((pet) => {
        const parsedWeightRaw = pet?.weight;
        const hasWeight = parsedWeightRaw !== "" && parsedWeightRaw !== null && typeof parsedWeightRaw !== "undefined";
        const parsedWeight = hasWeight ? Number(parsedWeightRaw) : null;
        const birthDate = parseBirthDateValue(pet);

        return {
            type: pet?.type === "kate" ? "kate" : "suo",
            name: String(pet?.name || "").trim(),
            birthDate,
            gender: normalizeGender(pet?.gender ?? pet?.sex ?? pet?.lytis),
            breed: String(pet?.breed || "").trim(),
            weight: hasWeight && Number.isFinite(parsedWeight) ? parsedWeight : null,
            allergies: normalizeStringList(pet?.allergies),
            intolerances: normalizeStringList(pet?.intolerances),
            diseases: normalizeStringList(pet?.diseases),
            products: normalizePetProducts(pet?.products),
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

        if (pet.birthDate !== null && (!(pet.birthDate instanceof Date) || Number.isNaN(pet.birthDate.getTime()))) {
            return "Kiekvienam augintiniui nurodykite teisingą gimimo datą.";
        }

        if (pet.birthDate instanceof Date) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const birthDate = new Date(pet.birthDate);
            birthDate.setHours(0, 0, 0, 0);

            if (birthDate > today) {
                return "Augintinio gimimo data negali būti ateityje.";
            }
        }

        if (pet.weight !== null && (!Number.isFinite(pet.weight) || pet.weight < 0)) {
            return "Jei nurodomas svoris, jis turi būti teigiamas skaičius.";
        }
    }

    return null;
}

router.post("/register", async (req, res) => {
    try {
        const { name, email, password, privacyPolicyAccepted } = req.body;
        const normalizedName = normalizeDisplayName(name);

        if (!normalizedName || !email || !password) {
            return res.status(400).json({ error: "Vardas, email ir slaptažodis yra privalomi." });
        }

        const nameValidationError = validateDisplayName(normalizedName, { required: true });
        if (nameValidationError) {
            return res.status(400).json({ error: nameValidationError });
        }

        if (privacyPolicyAccepted !== true) {
            return res.status(400).json({ error: "Norint susikurti paskyrą, reikia susipažinti su privatumo politika ir ją patvirtinti." });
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

        const emailVerificationToken = crypto.randomBytes(32).toString("hex");
        const emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

        const user = await User.create({
            name: normalizedName,
            email: email.toLowerCase(),
            passwordHash,
            emailVerified: false,
            emailVerificationToken,
            emailVerificationExpires,
            privacyPolicyAccepted: true,
            privacyPolicyAcceptedAt: new Date(),
            privacyPolicyVersion: PRIVACY_POLICY_VERSION,
        });

        await sendVerificationEmail(user.email, emailVerificationToken, {
            clientUrl: getVerificationClientUrl(req),
        });

        return res.status(201).json({
            message: "Registracija sėkminga. Patikrinkite el. paštą ir patvirtinkite paskyrą.",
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

        if (!user.emailVerified) {
            const emailVerificationToken = crypto.randomBytes(32).toString("hex");

            user.emailVerificationToken = emailVerificationToken;
            user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

            await user.save();

            await sendVerificationEmail(user.email, emailVerificationToken, {
                clientUrl: getVerificationClientUrl(req),
            });

            return res.status(403).json({
                error: "Paskyra dar nepatvirtinta. Išsiuntėme naują patvirtinimo laišką.",
            });
        }

        const token = jwt.sign(
            { userId: user._id, email: user.email, role: getUserRole(user) },
            getJwtSecret(),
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

router.post("/complete-profile", requireAuth, async (req, res) => {
    try {
        const { hasPets, pets, products } = req.body;

        const user = await User.findById(req.user.userId || req.user._id);

        if (!user) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        if (typeof hasPets !== "boolean") {
            return res.status(400).json({ error: "Reikia nurodyti, ar vartotojas turi gyvūną." });
        }

        const normalizedPets = sanitizePets(pets);
        const normalizedProducts = normalizeProducts(products);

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
                    hasPets,
                    pets: hasPets ? normalizedPets : [],
                    products: normalizedProducts,
                    profileCompleted: true,
                    plan: normalizePlan(user.plan),
                },
            },
            { runValidators: true }
        );

        const updatedUser = await User.findById(user._id);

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

router.post("/accept-privacy-policy", requireAuth, async (req, res) => {
    try {
        const userId = req.user.userId || req.user._id;
        const updatedUser = await User.findByIdAndUpdate(
            userId,
            {
                $set: {
                    privacyPolicyAccepted: true,
                    privacyPolicyAcceptedAt: new Date(),
                    privacyPolicyVersion: PRIVACY_POLICY_VERSION,
                },
            },
            { returnDocument: "after", runValidators: true }
        );

        if (!updatedUser) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        return res.json({
            message: "Privatumo politika patvirtinta.",
            user: serializeUser(updatedUser),
        });
    } catch (err) {
        console.error("Accept privacy policy error:", err);
        return res.status(500).json({ error: "Serverio klaida patvirtinant privatumo politiką." });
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

async function updateProfile(req, res) {
    try {
        const { name, hasPets, pets, products } = req.body;
        const normalizedName = normalizeDisplayName(name);

        const user = await User.findById(req.user.userId || req.user._id);
        if (!user) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        if (typeof hasPets !== "boolean") {
            return res.status(400).json({ error: "Reikia nurodyti, ar vartotojas turi augintinių." });
        }

        const normalizedPets = sanitizePets(pets);
        const hasProductsField = Object.prototype.hasOwnProperty.call(req.body, "products");
        const normalizedProducts = hasProductsField ? normalizeProducts(products) : null;

        const nameValidationError = validateDisplayName(normalizedName);
        if (nameValidationError) {
            return res.status(400).json({ error: nameValidationError });
        }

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
                    name: normalizedName,
                    hasPets,
                    pets: hasPets ? normalizedPets : [],
                    ...(hasProductsField ? { products: normalizedProducts } : {}),
                    profileCompleted: true,
                    plan: normalizePlan(user.plan),
                },
            },
            { runValidators: true }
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

        const updatedUser = await User.findByIdAndUpdate(
            req.user.userId || req.user._id,
            { $set: { plan: requestedPlan } },
            { returnDocument: "after", runValidators: true }
        );

        if (!updatedUser) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        return res.json({
            message: requestedPlan === "paid"
                ? "Mokamas planas aktyvuotas."
                : "Nemokamas planas aktyvuotas.",
            user: serializeUser(updatedUser),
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

        const userEmail = String(user.email || "").trim().toLowerCase();
        const analysisDeletionQuery = {
            $or: [
                { userId: user._id },
                ...(userEmail ? [{ userEmail }] : []),
            ],
        };

        await Promise.all([
            Analysis.deleteMany(analysisDeletionQuery),
            User.findByIdAndDelete(userId),
        ]);

        return res.json({ message: "Paskyra ištrinta." });
    } catch (err) {
        console.error("Delete account error:", err);
        return res.status(500).json({ error: "Serverio klaida." });
    }
});

router.get("/verify-email/:token", async (req, res) => {
    try {
        const token = String(req.params.token || "").trim();

        const user = await User.findOne({
            emailVerificationToken: token,
            emailVerificationExpires: { $gt: new Date() },
        });

        if (!user) {
            return res.status(400).json({
                error: "Patvirtinimo nuoroda neteisinga arba nebegalioja.",
            });
        }

        user.emailVerified = true;
        user.emailVerificationToken = "";
        user.emailVerificationExpires = null;
        await user.save();

        return res.json({
            message: "El. paštas sėkmingai patvirtintas. Dabar galite prisijungti.",
        });
    } catch (err) {
        console.error("Verify email error:", err);
        return res.status(500).json({ error: "Serverio klaida patvirtinant el. paštą." });
    }
});

router.post("/forgot-password", async (req, res) => {
    try {
        const email = String(req.body?.email || "").trim().toLowerCase();

        if (!email) {
            return res.status(400).json({ error: "Įveskite el. paštą." });
        }

        const user = await User.findOne({ email });

        // Saugumo sumetimais visada grąžinam tą patį atsakymą
        if (!user) {
            return res.json({
                message: "Jei tokia paskyra egzistuoja, slaptažodžio atkūrimo laiškas išsiųstas.",
            });
        }

        const resetToken = crypto.randomBytes(32).toString("hex");

        user.passwordResetToken = resetToken;
        user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 val.
        await user.save();

        await sendPasswordResetEmail(user.email, resetToken);

        return res.json({
            message: "Jei tokia paskyra egzistuoja, slaptažodžio atkūrimo laiškas išsiųstas.",
        });
    } catch (err) {
        console.error("Forgot password error:", err);
        return res.status(500).json({ error: "Serverio klaida." });
    }
});

router.post("/reset-password/:token", async (req, res) => {
    try {
        const token = String(req.params.token || "").trim();
        const { password, confirmPassword } = req.body;

        if (!token) {
            return res.status(400).json({ error: "Trūksta atkūrimo rakto." });
        }

        if (!password || !confirmPassword) {
            return res.status(400).json({ error: "Užpildykite abu slaptažodžio laukus." });
        }

        if (password !== confirmPassword) {
            return res.status(400).json({ error: "Slaptažodžiai nesutampa." });
        }

        if (!validatePassword(password)) {
            return res.status(400).json({
                error: "Slaptažodis turi būti bent 6 simbolių, turėti bent vieną didžiąją raidę ir vieną skaičių.",
            });
        }

        const user = await User.findOne({
            passwordResetToken: token,
            passwordResetExpires: { $gt: new Date() },
        });

        if (!user) {
            return res.status(400).json({
                error: "Slaptažodžio atkūrimo nuoroda neteisinga arba nebegalioja.",
            });
        }

        user.passwordHash = await bcrypt.hash(password, 10);
        user.passwordResetToken = "";
        user.passwordResetExpires = null;
        await user.save();

        return res.json({
            message: "Slaptažodis sėkmingai pakeistas. Dabar galite prisijungti.",
        });
    } catch (err) {
        console.error("Reset password error:", err);
        return res.status(500).json({ error: "Serverio klaida." });
    }
});

router.post(
    "/upload-profile-image",
    requireAuth,
    upload.single("image"),
    async (req, res) => {
        try {
            const user = await User.findById(
                req.user.userId || req.user._id
            );

            if (!user) {
                return res.status(404).json({
                    error: "Vartotojas nerastas.",
                });
            }

            if (!req.file) {
                return res.status(400).json({
                    error: "Nepasirinkta nuotrauka.",
                });
            }

            // Ištrina seną nuotrauką
            if (user.profileImage) {
                const oldPath = path.join(
                    __dirname,
                    "../../",
                    user.profileImage
                );

                if (fs.existsSync(oldPath)) {
                    fs.unlinkSync(oldPath);
                }
            }

            const imagePath =
                `/uploads/profile-images/${req.file.filename}`;

            user.profileImage = imagePath;

            await user.save();

            return res.json({
                message: "Profilio nuotrauka atnaujinta.",
                profileImage: imagePath,
                user: serializeUser(user),
            });
        } catch (err) {
            console.error("Upload profile image error:", err);

            return res.status(500).json({
                error: "Serverio klaida.",
            });
        }
    }
);

module.exports = {
    router,
    validatePassword,
};
