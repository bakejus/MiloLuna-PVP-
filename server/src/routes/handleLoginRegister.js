const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const {User} = require("../models/user");

const router = express.Router();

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
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                profileCompleted: user.profileCompleted,
                hasPets: user.hasPets,
                pets: user.pets,
            },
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
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                profileCompleted: user.profileCompleted,
                hasPets: user.hasPets,
                pets: user.pets,
            },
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

        if (hasPets) {
            if (!Array.isArray(pets) || pets.length === 0) {
                return res.status(400).json({ error: "Reikia pateikti bent vieno augintinio informaciją." });
            }
        }

        user.hasPets = hasPets;
        user.pets = hasPets ? pets : [];
        user.profileCompleted = true;

        await user.save();

        return res.json({
            message: "Profilio informacija išsaugota.",
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                profileCompleted: user.profileCompleted,
                hasPets: user.hasPets,
                pets: user.pets,
            },
        });
    } catch (err) {
        console.error("Complete profile error:", err);
        return res.status(500).json({ error: "Serverio klaida išsaugant profilio informaciją." });
    }
});

const { requireAuth } = require("../middleware/auth");

router.put("/profile", requireAuth, async (req, res) => {
    try {
        const { name, hasPets, pets } = req.body;

        const user = await User.findById(req.user.userId || req.user._id);
        if (!user) {
            return res.status(404).json({ error: "Vartotojas nerastas." });
        }

        if (!name || !name.trim()) {
            return res.status(400).json({ error: "Vardas yra privalomas." });
        }

        if (typeof hasPets !== "boolean") {
            return res.status(400).json({ error: "Reikia nurodyti, ar vartotojas turi augintinių." });
        }

        if (hasPets && (!Array.isArray(pets) || pets.length === 0)) {
            return res.status(400).json({ error: "Reikia pateikti bent vieną augintinį." });
        }

        user.name = name.trim();
        user.hasPets = hasPets;
        user.pets = hasPets ? pets : [];
        user.profileCompleted = true;

        await user.save();

        return res.json({
            message: "Profilis atnaujintas.",
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                profileCompleted: user.profileCompleted,
                hasPets: user.hasPets,
                pets: user.pets,
            },
        });
    } catch (err) {
        console.error("Update profile error:", err);
        return res.status(500).json({ error: "Serverio klaida atnaujinant profilį." });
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
