import { useEffect, useMemo, useState } from "react";
import "../../styles/App.css";
import { apiFetch, getApiAssetUrl } from "../../services/api";

function formatDateForInput(value) {
    if (!value) {
        return "";
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return "";
    }

    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const day = String(date.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function getTodayDateInputValue() {
    return formatDateForInput(new Date());
}

function isFutureDateInput(value) {
    if (!value) {
        return false;
    }

    const selectedDate = new Date(`${value}T00:00:00`);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return !Number.isNaN(selectedDate.getTime()) && selectedDate > today;
}

function getWeightParts(weight) {
    if (weight === "" || weight === null || typeof weight === "undefined") {
        return { kg: "", grams: "" };
    }

    const total = Number(weight);
    if (!Number.isFinite(total) || total < 0) {
        return { kg: "", grams: "" };
    }

    const roundedTotal = Math.floor(total);
    const kg = Math.floor(roundedTotal / 1000);
    const grams = roundedTotal % 1000;

    return {
        kg: kg > 0 ? String(kg) : "",
        grams: grams > 0 || roundedTotal === 0 ? String(grams) : "",
    };
}

function formatPetWeight(weight) {
    const parts = getWeightParts(weight);
    const labels = [];

    if (parts.kg) {
        labels.push(`${parts.kg} kg`);
    }

    if (parts.grams) {
        labels.push(`${parts.grams} g`);
    }

    return labels.join(" ") || "Svoris nenurodytas";
}

function getPetTypeLabel(type) {
    return type === "kate" ? "Katė" : "Šuo";
}

function getPetGenderLabel(gender) {
    if (gender === "female") {
        return "Patelė";
    }

    if (gender === "male") {
        return "Patinas";
    }

    return "Lytis nenurodyta";
}

function buildWeightFromParts(currentWeight, part, value) {
    const currentParts = getWeightParts(currentWeight);
    const nextKg = part === "kg" ? value : currentParts.kg;
    const nextGrams = part === "grams" ? value : currentParts.grams;

    if (nextKg === "" && nextGrams === "") {
        return "";
    }

    const kgNumber = nextKg === "" ? 0 : Number(nextKg);
    const gramsNumber = nextGrams === "" ? 0 : Number(nextGrams);

    if (!Number.isFinite(kgNumber) || !Number.isFinite(gramsNumber) || kgNumber < 0 || gramsNumber < 0) {
        return currentWeight;
    }

    return String((Math.floor(kgNumber) * 1000) + Math.floor(gramsNumber));
}

function createEmptyPet(type = "suo") {
    return {
        type,
        name: "",
        birthDate: "",
        gender: "male",
        breed: "",
        weight: "",
        allergies: [],
        diseases: [],
        intolerances: [],
        products: [],
        allergiesInput: "",
        diseasesInput: "",
        intolerancesInput: "",
    };
}

function createEmptyProduct() {
    return {
        name: "",
        rating: "",
        ratingReason: "",
        components: [],
    };
}

function normalizeProductComponents(product) {
    return Array.isArray(product?.components)
        ? product.components.map((component) => String(component || "").trim()).filter(Boolean)
        : [];
}

function getProductRating(product) {
    const rating = Number(product?.rating);
    return Number.isFinite(rating) ? rating : null;
}

function normalizeInsightKey(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function getToleranceInsightKey(value) {
    return normalizeInsightKey(value)
        .replace(/\b\d{1,3}(?:[,.]\d+)?\s*(?:mg|g|kg|mcg|iu|tv)\b/g, " ")
        .replace(/\b\d{1,3}(?:[,.]\d+)?\s*%?\b/g, " ")
        .replace(/[^a-z0-9\s-]/g, " ")
        .replace(/\bmesa ir mesos perdirbimo produktai\b/g, "animal origin")
        .replace(/\bmeat and animal derivatives\b/g, "animal origin")
        .replace(/\bmeat and animal by-products\b/g, "animal origin")
        .replace(/\bof animal origin in chunks\b/g, "animal origin")
        .replace(/\bof animal origin\b/g, "animal origin")
        .replace(/\bzuvis ir zuvies perdirbimo produktai\b/g, "fish derivatives")
        .replace(/\bfish and fish derivatives\b/g, "fish derivatives")
        .replace(/\bdarzoviu perdirbimo produktai\b/g, "vegetable derivatives")
        .replace(/\bderivatives of vegetable origin\b/g, "vegetable derivatives")
        .replace(/\bproducts from the processing of herbs\b/g, "herb processing products")
        .replace(/\bzoleles\b/g, "herb processing products")
        .replace(/\bcukriniu runkeliu grieziniai\b/g, "beet pulp")
        .replace(/\bsugar beet pulp\b/g, "beet pulp")
        .replace(/\bmineralai\b/g, "minerals")
        .replace(/\bvanduo\b/g, "water")
        .replace(/\bkvietiniai miltai\b/g, "wheat flour")
        .replace(/\bvario ii sulfatas\b/g, "copper ii sulfate")
        .replace(/\bkalcio jodatas\b/g, "calcium iodate")
        .replace(/\bmangano sulfatas\b/g, "manganese sulfate")
        .replace(/\bcinko oksidas\b/g, "zinc oxide")
        .replace(/\s+/g, " ")
        .trim();
}

function isLowInformationToleranceKey(key) {
    return /^(water|minerals|vitamin|vitamins|amino rugstys|amino acids)$/.test(key);
}

function buildToleranceComponentStats(ratedProducts) {
    const stats = new Map();

    ratedProducts.forEach((product) => {
        const rating = getProductRating(product);
        if (rating === null) {
            return;
        }

        const seenInProduct = new Set();
        normalizeProductComponents(product).forEach((component) => {
            const key = getToleranceInsightKey(component);
            if (!key || seenInProduct.has(key)) {
                return;
            }

            seenInProduct.add(key);
            const current = stats.get(key) || {
                label: component,
                goodCount: 0,
                badCount: 0,
                neutralCount: 0,
                totalCount: 0,
            };
            const next = { ...current };
            const currentLabel = String(current.label || "");
            if (
                currentLabel.length === 0 ||
                (component.length <= currentLabel.length && !/%/.test(currentLabel)) ||
                (/%/.test(component) && !/%/.test(currentLabel))
            ) {
                next.label = component;
            }

            if (rating >= 7) {
                next.goodCount += 1;
            } else if (rating <= 4) {
                next.badCount += 1;
            } else {
                next.neutralCount += 1;
            }
            next.totalCount += 1;
            stats.set(key, next);
        });
    });

    return stats;
}

function getContrastingIngredientSignals(stats, side, groupCounts) {
    const sideKey = side === "bad" ? "badCount" : "goodCount";
    const otherKey = side === "bad" ? "goodCount" : "badCount";
    const sideTotal = side === "bad" ? groupCounts.bad : groupCounts.good;
    const otherTotal = side === "bad" ? groupCounts.good : groupCounts.bad;
    const hasComparison = sideTotal > 0 && otherTotal > 0;

    if (sideTotal === 0) {
        return [];
    }

    return [...stats.entries()]
        .map(([key, signal]) => {
            const sideCount = signal[sideKey] || 0;
            const otherCount = signal[otherKey] || 0;
            const sideRate = sideCount / sideTotal;
            const otherRate = otherTotal > 0 ? otherCount / otherTotal : 0;
            const contrast = sideRate - otherRate;

            return {
                key,
                label: signal.label,
                count: sideCount,
                comparisonCount: otherCount,
                contrast,
                sideRate,
            };
        })
        .filter((signal) => {
            if (signal.count === 0 || isLowInformationToleranceKey(signal.key)) {
                return false;
            }

            if (!hasComparison) {
                return signal.count >= Math.min(2, sideTotal) || sideTotal <= 2;
            }

            return signal.contrast >= 0.25 &&
                (signal.count >= 2 || signal.sideRate >= 0.5 || signal.comparisonCount === 0);
        })
        .sort((left, right) =>
            right.contrast - left.contrast ||
            right.count - left.count ||
            left.label.localeCompare(right.label)
        )
        .slice(0, 5)
        .map((signal) => ({
            label: signal.label,
            count: signal.count,
            comparisonCount: signal.comparisonCount,
            contrast: signal.contrast,
        }));
}

function getTopIngredientSignals(products, predicate) {
    const stats = new Map();

    products.forEach((product) => {
        if (!predicate(product)) {
            return;
        }

        const seenInProduct = new Set();
        normalizeProductComponents(product).forEach((component) => {
            const key = getToleranceInsightKey(component);
            if (!key || seenInProduct.has(key) || isLowInformationToleranceKey(key)) {
                return;
            }

            seenInProduct.add(key);
            const current = stats.get(key) || { label: component, count: 0 };
            stats.set(key, {
                label: current.label.length <= component.length ? current.label : component,
                count: current.count + 1,
            });
        });
    });

    return [...stats.values()]
        .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
        .slice(0, 5);
}

function formatSignalList(signals, fallback) {
    const labels = (Array.isArray(signals) ? signals : [])
        .map((signal) => String(signal?.label || "").trim())
        .filter(Boolean)
        .slice(0, 3);

    if (labels.length === 0) {
        return fallback;
    }

    if (labels.length === 1) {
        return labels[0];
    }

    return `${labels.slice(0, -1).join(", ")} ir ${labels[labels.length - 1]}`;
}

function buildPetToleranceInsights(pet) {
    const products = Array.isArray(pet?.products) ? pet.products : [];
    const ratedProducts = products.filter((product) => getProductRating(product) !== null);
    const goodProducts = ratedProducts.filter((product) => getProductRating(product) >= 7);
    const badProducts = ratedProducts.filter((product) => getProductRating(product) <= 4);
    const componentStats = buildToleranceComponentStats(ratedProducts);
    let badSignals = getContrastingIngredientSignals(componentStats, "bad", {
        bad: badProducts.length,
        good: goodProducts.length,
    });
    let goodSignals = getContrastingIngredientSignals(componentStats, "good", {
        bad: badProducts.length,
        good: goodProducts.length,
    });

    if (badSignals.length === 0 && goodProducts.length === 0) {
        badSignals = getTopIngredientSignals(ratedProducts, (product) => getProductRating(product) <= 4);
    }
    if (goodSignals.length === 0 && badProducts.length === 0) {
        goodSignals = getTopIngredientSignals(ratedProducts, (product) => getProductRating(product) >= 7);
    }
    const badReasons = badProducts
        .map((product) => String(product?.ratingReason || "").trim())
        .filter(Boolean)
        .slice(0, 3);
    const goodReasons = goodProducts
        .map((product) => String(product?.ratingReason || "").trim())
        .filter(Boolean)
        .slice(0, 3);
    const preferredDiet = goodSignals.slice(0, 3).map((signal) => signal.label);
    const avoidDiet = badSignals.slice(0, 3).map((signal) => signal.label);
    const hasGoodSignal = preferredDiet.length > 0;
    const hasBadSignal = avoidDiet.length > 0;
    const hasComparison = goodProducts.length > 0 && badProducts.length > 0;
    const overview = ratedProducts.length < 2
        ? "Kol kas duomenų mažai, todėl įžvalgas verta laikyti pradinėmis."
        : `Pagal įvertintus produktus geriau atrodo ${formatSignalList(goodSignals, "paprastesnės sudėtys")}, o atsargiau verta stebėti ${formatSignalList(badSignals, "pasikartojančius rizikos komponentus")}.`;

    const contrastOverview = ratedProducts.length < 2
        ? overview
        : hasComparison
            ? `Lyginant geriau ir prasčiau įvertintus produktus, geriau atrodo ${formatSignalList(goodSignals, "paprastesnės sudėtys")}, o atsargiau verta stebėti ${formatSignalList(badSignals, "pasikartojančius rizikos komponentus")}.`
            : `Kol kas yra tik viena vertinimų kryptis, todėl stebimi pasikartojantys komponentai: ${formatSignalList([...goodSignals, ...badSignals], "pridėkite daugiau įvertintų produktų")}.`;

    const confidenceHint = ratedProducts.length < 3
        ? "Patikimumas dar ribotas: įvertinkite dar kelis produktus, kad kryptis būtų aiškesnė."
        : hasComparison
            ? "Signalai paremti kontrastu tarp geriau ir prasčiau įvertintų produktų, todėl ilgos sudėtys turi mažiau triukšmo."
            : "Kryptis dar vienpusė: patikimumas padidės, kai bus ir geriau, ir prasčiau įvertintų produktų.";

    if (ratedProducts.length === 0) {
        return null;
    }

    return {
        ratedCount: ratedProducts.length,
        goodCount: goodProducts.length,
        badCount: badProducts.length,
        badSignals,
        goodSignals,
        badReasons,
        goodReasons,
        preferredDiet,
        avoidDiet,
        overview: contrastOverview,
        confidenceHint,
        hasDietOverview: hasGoodSignal || hasBadSignal,
    };
}

function mapUserToForm(user) {
    return {
        name: user?.name || "",
        profileImage: user?.profileImage || "",
        hasPets: typeof user?.hasPets === "boolean" ? user.hasPets : false,
        pets: Array.isArray(user?.pets)
            ? user.pets.map((pet) => ({
                type: pet.type || "suo",
                name: pet.name || "",
                birthDate: formatDateForInput(pet.birthDate),
                gender: pet.gender || "male",
                breed: pet.breed || "",
                weight: pet.weight ?? "",
                allergies: Array.isArray(pet.allergies) ? pet.allergies : [],
                diseases: Array.isArray(pet.diseases) ? pet.diseases : [],
                intolerances: Array.isArray(pet.intolerances) ? pet.intolerances : [],
                products: Array.isArray(pet.products)
                    ? pet.products.map((product) => ({
                        name: product?.name || "",
                        rating: product?.rating ?? "",
                        ratingReason: product?.ratingReason || "",
                        components: normalizeProductComponents(product),
                    }))
                    : [],
                allergiesInput: Array.isArray(pet.allergies) ? pet.allergies.join(", ") : "",
                diseasesInput: Array.isArray(pet.diseases) ? pet.diseases.join(", ") : "",
                intolerancesInput: Array.isArray(pet.intolerances) ? pet.intolerances.join(", ") : "",
            }))
            : [],
    };
}

function normalizeFormForCompare(form) {
    return {
        name: form.name.trim(),
        profileImage: form.profileImage || "",
        hasPets: form.hasPets,
        pets: form.hasPets
            ? form.pets.map((pet) => ({
                type: pet.type,
                name: pet.name.trim(),
                birthDate: pet.birthDate || null,
                gender: pet.gender,
                breed: String(pet.breed || "").trim(),
                weight: pet.weight === "" || pet.weight === null || typeof pet.weight === "undefined"
                    ? null
                    : Number(pet.weight),
                allergies: pet.allergiesInput
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                diseases: pet.diseasesInput
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                intolerances: pet.intolerancesInput
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                products: Array.isArray(pet.products)
                    ? pet.products.map((product) => ({
                        name: String(product.name || "").trim(),
                        rating: product.rating === "" || product.rating === null || typeof product.rating === "undefined"
                            ? null
                            : Number(product.rating),
                        ratingReason: String(product.ratingReason || "").trim(),
                        components: normalizeProductComponents(product),
                    }))
                    : [],
            }))
            : [],
    };
}

function validatePassword(password) {
    const hasMinLength = password.length >= 6;
    const hasUppercase = /[A-Z]/.test(password);
    const hasNumber = /[0-9]/.test(password);

    return hasMinLength && hasUppercase && hasNumber;
}

const DISPLAY_NAME_MAX_LENGTH = 60;
const DISPLAY_NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}\s'.-]*$/u;
const DISPLAY_NAME_ERROR = "Varde gali būti tik raidės, tarpai, apostrofai, taškai ir brūkšneliai (iki 60 simbolių).";

function normalizeDisplayName(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
}

function validateDisplayName(value) {
    const name = normalizeDisplayName(value);

    if (!name) {
        return null;
    }

    if (name.length > DISPLAY_NAME_MAX_LENGTH || !DISPLAY_NAME_PATTERN.test(name)) {
        return DISPLAY_NAME_ERROR;
    }

    return null;
}

export default function Profile() {
    const [user, setUser] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
    const todayDateInputValue = getTodayDateInputValue();
    const [form, setForm] = useState(() => mapUserToForm(JSON.parse(localStorage.getItem("user") || "null")));
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [passwordData, setPasswordData] = useState({
        oldPassword: "",
        newPassword: "",
    });
    const [passwordError, setPasswordError] = useState("");
    const [passwordSuccess, setPasswordSuccess] = useState("");
    const [passwordSaving, setPasswordSaving] = useState(false);
    const [showOldPassword, setShowOldPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [imageError, setImageError] = useState(false);
    const [imageVersion, setImageVersion] = useState(Date.now());
    const [activePetIndex, setActivePetIndex] = useState(null);

    async function handleProfileImageChange(event) {
        const file = event.target.files?.[0];

        if (!file) {
            return;
        }

        if (!file.type.startsWith("image/")) {
            setError("Galima įkelti tik paveikslėlį.");
            return;
        }

        try {
            setError("");

            const token = localStorage.getItem("token");

            const formData = new FormData();
            formData.append("image", file);

            const res = await apiFetch("/auth/upload-profile-image", {
                method: "POST",
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: formData,
            });

            const data = await res.json();

            if (!res.ok || data.error) {
                setError(data.error || "Nepavyko įkelti nuotraukos.");
                return;
            }

            localStorage.setItem("user", JSON.stringify(data.user));
            setUser(data.user);
            window.dispatchEvent(new Event("user-updated"));

            setImageError(false);
            setImageVersion(Date.now());

            setForm((prev) => ({
                ...prev,
                profileImage: data.profileImage,
            }));
        } catch {
            setError("Serverio klaida.");
        }
    }

    useEffect(() => {
        const storedUser = JSON.parse(localStorage.getItem("user") || "null");
        setUser(storedUser);
        setForm(mapUserToForm(storedUser));
    }, []);

    useEffect(() => {
        if (activePetIndex === null) {
            return;
        }

        if (!form.hasPets || activePetIndex >= form.pets.length) {
            setActivePetIndex(null);
        }
    }, [activePetIndex, form.hasPets, form.pets.length]);

    const initialComparable = useMemo(() => normalizeFormForCompare(mapUserToForm(user)), [user]);
    const currentComparable = useMemo(() => normalizeFormForCompare(form), [form]);

    const hasChanges = JSON.stringify(initialComparable) !== JSON.stringify(currentComparable);

    function closePasswordModal() {
        setShowPasswordModal(false);
        setPasswordError("");
        setPasswordSuccess("");
        setPasswordSaving(false);
        setShowOldPassword(false);
        setShowNewPassword(false);
        setPasswordData({
            oldPassword: "",
            newPassword: "",
        });
    }

    function updatePet(index, field, value) {
        setForm((prev) => ({
            ...prev,
            pets: prev.pets.map((pet, i) =>
                i === index ? { ...pet, [field]: value } : pet
            ),
        }));
    }

    function updateProduct(petIndex, productIndex, field, value) {
        setForm((prev) => ({
            ...prev,
            pets: prev.pets.map((pet, i) =>
                i === petIndex
                    ? {
                        ...pet,
                        products: Array.isArray(pet.products)
                            ? pet.products.map((product, i2) => (i2 === productIndex ? { ...product, [field]: value } : product))
                            : [],
                    }
                    : pet
            ),
        }));
    }

    function addPet() {
        const nextIndex = form.pets.length;
        setForm((prev) => ({
            ...prev,
            hasPets: true,
            pets: [...prev.pets, createEmptyPet("suo")],
        }));
        setActivePetIndex(nextIndex);
    }

    function addProduct(petIndex) {
        setForm((prev) => ({
            ...prev,
            pets: prev.pets.map((pet, i) =>
                i === petIndex
                    ? { ...pet, products: [...(Array.isArray(pet.products) ? pet.products : []), createEmptyProduct()] }
                    : pet
            ),
        }));
    }

    function removePet(index) {
        setForm((prev) => {
            const nextPets = prev.pets.filter((_, i) => i !== index);
            return {
                ...prev,
                hasPets: nextPets.length > 0,
                pets: nextPets,
            };
        });
        setActivePetIndex(null);
    }

    function removeProduct(petIndex, productIndex) {
        setForm((prev) => ({
            ...prev,
            pets: prev.pets.map((pet, i) =>
                i === petIndex
                    ? {
                        ...pet,
                        products: Array.isArray(pet.products)
                            ? pet.products.filter((_, i2) => i2 !== productIndex)
                            : [],
                    }
                    : pet
            ),
        }));
    }

    function handleCancel() {
        setForm(mapUserToForm(user));
        setMessage("");
        setError("");
    }

    async function handleSave() {
        setMessage("");
        setError("");

        const normalizedName = normalizeDisplayName(form.name);
        const nameValidationError = validateDisplayName(normalizedName);
        if (nameValidationError) {
            setError(nameValidationError);
            return;
        }

        if (form.hasPets) {
            for (const pet of form.pets) {
                if (!pet.name.trim()) {
                    setError("Kiekvienas augintinis turi turėti vardą.");
                    return;
                }
                if (pet.birthDate && Number.isNaN(Date.parse(pet.birthDate))) {
                    setError("Kiekvienam augintiniui nurodykite teisingą gimimo datą.");
                    return;
                }
                if (isFutureDateInput(pet.birthDate)) {
                    setError("Augintinio gimimo data negali būti ateityje.");
                    return;
                }
                if (pet.weight !== "" && Number(pet.weight) < 0) {
                    setError("Augintinio svoris negali būti neigiamas.");
                    return;
                }

                for (const product of Array.isArray(pet.products) ? pet.products : []) {
                    if (!String(product.name || "").trim()) {
                        setError("Kiekvienas produkto įrašas turi turėti pavadinimą.");
                        return;
                    }

                    if (product.rating !== "" && product.rating !== null && typeof product.rating !== "undefined") {
                        const rating = Number(product.rating);
                        if (!Number.isFinite(rating) || rating < 1 || rating > 10) {
                            setError("Jei nurodote įvertinimą, jis turi būti nuo 1 iki 10.");
                            return;
                        }
                    }

                    if (String(product.ratingReason || "").trim().length > 700) {
                        setError("Produkto įvertinimo priežastis negali viršyti 700 simbolių.");
                        return;
                    }
                }
            }
        }

        try {
            setSaving(true);

            const token = localStorage.getItem("token");

            const payload = {
                name: normalizedName,
                profileImage: form.profileImage || "",
                hasPets: form.hasPets,
                pets: form.hasPets
                    ? form.pets.map((pet) => ({
                        type: pet.type,
                        name: pet.name.trim(),
                        birthDate: pet.birthDate || null,
                        gender: pet.gender,
                        breed: String(pet.breed || "").trim(),
                        weight: pet.weight === "" || pet.weight === null || typeof pet.weight === "undefined"
                            ? null
                            : Number(pet.weight),
                        allergies: pet.allergiesInput
                            .split(",")
                            .map((x) => x.trim())
                            .filter(Boolean),
                        diseases: pet.diseasesInput
                            .split(",")
                            .map((x) => x.trim())
                            .filter(Boolean),
                        intolerances: pet.intolerancesInput
                            .split(",")
                            .map((x) => x.trim())
                            .filter(Boolean),
                        products: Array.isArray(pet.products)
                            ? pet.products.map((product) => ({
                                name: String(product.name || "").trim(),
                                rating: product.rating === "" || product.rating === null || typeof product.rating === "undefined"
                                    ? null
                                    : Number(product.rating),
                                ratingReason: String(product.ratingReason || "").trim(),
                                components: normalizeProductComponents(product),
                            }))
                            : [],
                    }))
                    : [],

            };

            const res = await apiFetch("/auth/profile/update", {
                method: "POST",
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify(payload),
            });

            const data = await res.json();

            if (!res.ok || data.error) {
                setError(data.error || "Nepavyko išsaugoti pakeitimų.");
                return;
            }

            localStorage.setItem("user", JSON.stringify(data.user));
            setUser(data.user);
            setForm(mapUserToForm(data.user));
            setMessage("Pakeitimai išsaugoti.");
            window.dispatchEvent(new Event("user-updated"));
        } catch {
            setError("Serverio klaida.");
        } finally {
            setSaving(false);
        }
    }

    async function handleChangePassword() {
        setPasswordError("");
        setPasswordSuccess("");

        const oldPassword = passwordData.oldPassword.trim();
        const newPassword = passwordData.newPassword.trim();

        if (!oldPassword || !newPassword) {
            setPasswordError("Užpildykite abu slaptažodžio laukus.");
            return;
        }

        if (!validatePassword(newPassword)) {
            setPasswordError(
                "Naujas slaptažodis turi būti bent 6 simbolių, turėti bent vieną didžiąją raidę ir vieną skaičių."
            );
            return;
        }

        try {
            setPasswordSaving(true);

            const token = localStorage.getItem("token");

            const res = await apiFetch("/auth/change-password", {
                method: "PUT",
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ oldPassword, newPassword }),
            });

            const data = await res.json();

            if (!res.ok) {
                setPasswordError(data.error || "Nepavyko pakeisti slaptažodžio.");
                return;
            }

            setPasswordSuccess("Slaptažodis sėkmingai pakeistas.");

            setPasswordData({
                oldPassword: "",
                newPassword: "",
            });

            setTimeout(() => {
                setShowPasswordModal(false);
                setPasswordSuccess("");
            }, 1200);
        } catch {
            setPasswordError("Serverio klaida.");
        } finally {
            setPasswordSaving(false);
        }
    }

    async function handleDeleteAccount() {
        const confirmDelete = window.confirm(
            "Ar tikrai norite ištrinti paskyrą? Šio veiksmo atšaukti negalima."
        );

        if (!confirmDelete) return;

        try {
            const token = localStorage.getItem("token");

            const res = await apiFetch("/auth/delete-account", {
                method: "DELETE",
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
            });

            const data = await res.json();

            if (!res.ok) {
                setError(data.error || "Nepavyko ištrinti paskyros.");
                return;
            }

            localStorage.removeItem("token");
            localStorage.removeItem("user");

            window.location.href = "/";
        } catch {
            setError("Serverio klaida.");
        }
    }

    const displayInitial = form.name?.trim()?.charAt(0)?.toUpperCase() || "U";
    const hasProfileImage = !!form.profileImage && !imageError;

    return (
        <main className="profilePage">
            <div className="profileContainer">
                <div className="profileHeader">
                    <h1>Profilis</h1>
                </div>

                <section className="profileSection">
                    <div className="profileGridTwo">
                        <div className="profileFieldGroup">
                            <label className="profileLabel">Vardas ir profilio nuotrauka</label>
                            <div className="profileNameRow">
                                <div className="profileAvatarUploadWrap">
                                    <label className="profileAvatarUploadLabel">
                                        {hasProfileImage ? (
                                            <img
                                                src={`${getApiAssetUrl(form.profileImage)}?v=${imageVersion}`}
                                                alt="Profilio nuotrauka"
                                                className="profileAvatarImage"
                                                onError={() => setImageError(true)}
                                            />
                                        ) : (
                                            <div className="profileAvatarLarge">{displayInitial}</div>
                                        )}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="profileAvatarFileInput"
                                            onChange={handleProfileImageChange}
                                        />
                                    </label>
                                </div>
                                <input
                                    className="profileInput"
                                    type="text"
                                    value={form.name}
                                    maxLength={DISPLAY_NAME_MAX_LENGTH}
                                    onChange={(e) =>
                                        setForm((prev) => ({ ...prev, name: e.target.value }))
                                    }
                                    placeholder="Įveskite vardą"
                                />
                            </div>
                        </div>

                        <div className="profileFieldGroup">
                            <label className="profileLabel">El. paštas</label>
                            <input
                                className="profileInput"
                                type="text"
                                value={user?.email || ""}
                                disabled
                            />
                        </div>
                    </div>
                </section>

                <section className="profileSection">
                    <div className="profileActionRow">
                        <div className="profileActionText">
                            <h3>Keisti slaptažodį</h3>
                        </div>

                        <button
                            type="button"
                            className="profileSecondaryBtn"
                            onClick={() => setShowPasswordModal(true)}
                        >
                            Keisti
                        </button>
                    </div>

                    <div className="profileActionRow danger">
                        <div className="profileActionText">
                            <h3>Ištrinti paskyrą</h3>
                        </div>

                        <button
                            type="button"
                            className="profileDangerBtn"
                            onClick={handleDeleteAccount}
                        >
                            Ištrinti
                        </button>
                    </div>
                </section>

                <section className="profileSection">
                    <div className="profilePetsHeader">
                        <div>
                            <h2>Augintinių informacija</h2>
                        </div>

                        <div className="profilePetToggleRow">
                            <button
                                type="button"
                                className={`profileToggleBtn ${form.hasPets ? "active" : ""}`}
                                onClick={() =>
                                    setForm((prev) => ({
                                        ...prev,
                                        hasPets: true,
                                        pets: prev.pets.length > 0 ? prev.pets : [createEmptyPet("suo")],
                                    }))
                                }
                            >
                                Turiu augintinių
                            </button>

                            <button
                                type="button"
                                className={`profileToggleBtn ${!form.hasPets ? "active" : ""}`}
                                onClick={() => {
                                    setActivePetIndex(null);
                                    setForm((prev) => ({
                                        ...prev,
                                        hasPets: false,
                                        pets: [],
                                    }));
                                }}
                            >
                                Neturiu
                            </button>
                        </div>
                    </div>

                    {form.hasPets && (
                        <div className="profilePetsList">
                            <div className="profilePetSummaryGrid">
                                {form.pets.map((pet, index) => {
                                    const toleranceInsights = buildPetToleranceInsights(pet);
                                    const productCount = Array.isArray(pet.products) ? pet.products.length : 0;
                                    const displayName = String(pet.name || "").trim() || `Augintinis #${index + 1}`;

                                    return (
                                        <button
                                            key={`summary-${index}`}
                                            type="button"
                                            className="profilePetSummaryCard"
                                            onClick={() => setActivePetIndex(index)}
                                        >
                                            <span className="profilePetSummaryTitle">{displayName}</span>
                                            <span className="profilePetSummaryMeta">
                                                {getPetTypeLabel(pet.type)} · {getPetGenderLabel(pet.gender)}
                                            </span>
                                            <span className="profilePetSummaryMeta">{formatPetWeight(pet.weight)}</span>
                                            <span className="profilePetSummaryFooter">
                                                <span>{productCount} produktai</span>
                                                <span>{toleranceInsights?.ratedCount || 0} įvertinti</span>
                                            </span>
                                        </button>
                                    );
                                })}

                                <button type="button" className="profilePetSummaryCard profilePetSummaryAddCard" onClick={addPet}>
                                    <span className="profilePetSummaryTitle">+ Pridėti augintinį</span>
                                    <span className="profilePetSummaryMeta">Atidarys augintinio kortelę</span>
                                </button>
                            </div>

                            {activePetIndex !== null && form.pets[activePetIndex] && (
                                <div
                                    className="profilePetDetailOverlay"
                                    role="dialog"
                                    aria-modal="true"
                                    aria-label="Augintinio informacija"
                                    onClick={(event) => {
                                        if (event.target === event.currentTarget) {
                                            setActivePetIndex(null);
                                        }
                                    }}
                                >
                                    <div className="profilePetDetailModal" onClick={(event) => event.stopPropagation()}>
                            {form.pets.map((pet, index) => {
                                if (index !== activePetIndex) {
                                    return null;
                                }

                                const toleranceInsights = buildPetToleranceInsights(pet);

                                return (
                                <div key={index} className="profilePetCard">
                                    <div className="profilePetCardHeader">
                                        <h3>Augintinis #{index + 1}</h3>
                                        <div className="profilePetCardHeaderActions">
                                            <button
                                                type="button"
                                                className="profileRemovePetBtn"
                                                onClick={() => setActivePetIndex(null)}
                                            >
                                                Uždaryti
                                            </button>
                                            <button
                                                type="button"
                                                className="profileRemovePetBtn"
                                                onClick={() => removePet(index)}
                                            >
                                                Pašalinti
                                            </button>
                                        </div>
                                    </div>
                                    <p className="profileRequiredHint">* būtina. Gimimo datą ir kitus laukus galite palikti tuščius, jei informacijos nėra arba ji neaiški.</p>

                                    <div className="profileGridTwo">
                                        <div className="profileFieldGroup">
                                            <label className="profileLabel">Tipas *</label>
                                            <select
                                                className="profileSelect"
                                                value={pet.type}
                                                onChange={(e) => updatePet(index, "type", e.target.value)}
                                            >
                                                <option value="suo">Šuo</option>
                                                <option value="kate">Katė</option>
                                            </select>
                                        </div>

                                        <div className="profileFieldGroup">
                                            <label className="profileLabel">Vardas *</label>
                                            <input
                                                className="profileInput"
                                                type="text"
                                                value={pet.name}
                                                onChange={(e) => updatePet(index, "name", e.target.value)}
                                            />
                                        </div>

                                        <div className="profileFieldGroup">
                                            <label className="profileLabel">Gimimo data</label>
                                            <input
                                                className="profileInput"
                                                type="date"
                                                max={todayDateInputValue}
                                                value={pet.birthDate}
                                                onChange={(e) => updatePet(index, "birthDate", e.target.value)}
                                            />
                                        </div>

                                        <div className="profileFieldGroup">
                                            <label className="profileLabel">Lytis *</label>
                                            <select
                                                className="profileSelect"
                                                value={pet.gender}
                                                onChange={(e) => updatePet(index, "gender", e.target.value)}
                                            >
                                                <option value="male">Patinas</option>
                                                <option value="female">Patelė</option>
                                            </select>
                                        </div>

                                        <div className="profileFieldGroup">
                                            <label className="profileLabel">Svoris</label>
                                            {(() => {
                                                const weightParts = getWeightParts(pet.weight);

                                                return (
                                                    <div className="profileWeightInputs">
                                                        <div className="profileWeightInputWrap">
                                                            <input
                                                                className="profileInput"
                                                                type="number"
                                                                min="0"
                                                                step="1"
                                                                value={weightParts.kg}
                                                                onChange={(e) => updatePet(index, "weight", buildWeightFromParts(pet.weight, "kg", e.target.value))}
                                                                placeholder="kg"
                                                            />
                                                            <span>kg</span>
                                                        </div>

                                                        <div className="profileWeightInputWrap">
                                                            <input
                                                                className="profileInput"
                                                                type="number"
                                                                min="0"
                                                                max="999"
                                                                step="1"
                                                                value={weightParts.grams}
                                                                onChange={(e) => updatePet(index, "weight", buildWeightFromParts(pet.weight, "grams", e.target.value))}
                                                                placeholder="g"
                                                            />
                                                            <span>g</span>
                                                        </div>
                                                    </div>
                                                );
                                            })()}
                                        </div>

                                        <div className="profileFieldGroup profileFieldGroupFull">
                                            <label className="profileLabel">Veislė</label>
                                            <input
                                                className="profileInput"
                                                type="text"
                                                value={pet.breed}
                                                onChange={(e) => updatePet(index, "breed", e.target.value)}
                                                placeholder="Jei nėra arba nežinoma, palikite tuščią"
                                            />
                                        </div>

                                        <div className="profileFieldGroup">
                                            <label className="profileLabel">Alergijos</label>
                                            <input
                                                className="profileInput"
                                                type="text"
                                                value={pet.allergiesInput}
                                                onChange={(e) => updatePet(index, "allergiesInput", e.target.value)}
                                                placeholder="Jei nėra arba nežinoma, palikite tuščią"
                                            />
                                        </div>

                                        <div className="profileFieldGroup profileFieldGroupFull">
                                            <label className="profileLabel">Ligos</label>
                                            <input
                                                className="profileInput"
                                                type="text"
                                                value={pet.diseasesInput}
                                                onChange={(e) => updatePet(index, "diseasesInput", e.target.value)}
                                                placeholder="Jei nėra arba nežinoma, palikite tuščią"
                                            />
                                        </div>

                                        <div className="profileFieldGroup profileFieldGroupFull">
                                            <label className="profileLabel">Netoleruojamas maistas / blogos reakcijos</label>
                                            <input
                                                className="profileInput"
                                                type="text"
                                                value={pet.intolerancesInput}
                                                onChange={(e) => updatePet(index, "intolerancesInput", e.target.value)}
                                                placeholder="Jei nėra arba nežinoma, palikite tuščią"
                                            />
                                        </div>
                                    </div>

                                    {toleranceInsights && (
                                        <div className="profileToleranceCard">
                                            <div className="profileToleranceHeader">
                                                <h4>Toleravimo įžvalgos</h4>
                                                <span>{toleranceInsights.ratedCount} įvertinti produktai</span>
                                            </div>
                                            <p>
                                                {toleranceInsights.badCount > 0
                                                    ? `Žemiau įvertinti produktai: ${toleranceInsights.badCount}.`
                                                    : "Žemai įvertintų produktų dar nėra."}{" "}
                                                {toleranceInsights.goodCount > 0
                                                    ? `Geriau įvertinti produktai: ${toleranceInsights.goodCount}.`
                                                    : "Gerai įvertintų produktų dar nėra."}
                                            </p>

                                            <div className="profileDietOverview">
                                                <div>
                                                    <h5>Trumpa mitybos kryptis</h5>
                                                    <p>{toleranceInsights.overview}</p>
                                                    <span>{toleranceInsights.confidenceHint}</span>
                                                </div>

                                                {toleranceInsights.hasDietOverview && (
                                                    <div className="profileDietOverviewPills">
                                                        {toleranceInsights.preferredDiet.map((signal) => (
                                                            <span key={`prefer-${signal}`} className="prefer">Rinktis: {signal}</span>
                                                        ))}
                                                        {toleranceInsights.avoidDiet.map((signal) => (
                                                            <span key={`avoid-${signal}`} className="avoid">Stebėti: {signal}</span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            {(toleranceInsights.badSignals.length > 0 || toleranceInsights.goodSignals.length > 0) && (
                                                <div className="profileToleranceGrid">
                                                    {toleranceInsights.badSignals.length > 0 && (
                                                        <div>
                                                            <h5>Galimi netoleravimo signalai</h5>
                                                            <ul>
                                                                {toleranceInsights.badSignals.map((signal) => (
                                                                    <li key={`bad-${signal.label}`}>
                                                                        {signal.label}
                                                                        {signal.count > 1 ? ` (${signal.count} kart.)` : ""}
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </div>
                                                    )}

                                                    {toleranceInsights.goodSignals.length > 0 && (
                                                        <div>
                                                            <h5>Galimai geriau toleruojami komponentai</h5>
                                                            <ul>
                                                                {toleranceInsights.goodSignals.map((signal) => (
                                                                    <li key={`good-${signal.label}`}>
                                                                        {signal.label}
                                                                        {signal.count > 1 ? ` (${signal.count} kart.)` : ""}
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {(toleranceInsights.badReasons.length > 0 || toleranceInsights.goodReasons.length > 0) && (
                                                <div className="profileToleranceReasons">
                                                    {toleranceInsights.badReasons.length > 0 && (
                                                        <p><strong>Blogesnės reakcijos:</strong> {toleranceInsights.badReasons.join("; ")}</p>
                                                    )}
                                                    {toleranceInsights.goodReasons.length > 0 && (
                                                        <p><strong>Geresnės reakcijos:</strong> {toleranceInsights.goodReasons.join("; ")}</p>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    <div className="profileNestedProductsSection">
                                        <div className="profileProductsHeader">
                                            <div>
                                                <h4>Šio augintinio produktai</h4>
                                            </div>

                                            <button
                                                type="button"
                                                className="profileAddProductBtn"
                                                onClick={() => addProduct(index)}
                                            >
                                                + Pridėti produktą
                                            </button>
                                        </div>

                                        <div className="profileNestedProductList">
                                            {Array.isArray(pet.products) && pet.products.length > 0 ? (
                                                pet.products.map((product, productIndex) => (
                                                    <div key={productIndex} className="profileNestedProductCard">
                                                        <div className="profileNestedProductHeader">
                                                            <h5>Produktas #{productIndex + 1}</h5>
                                                            <button
                                                                type="button"
                                                                className="profileRemovePetBtn"
                                                                onClick={() => removeProduct(index, productIndex)}
                                                            >
                                                                Pašalinti
                                                            </button>
                                                        </div>

                                                        <div className="profileProductCompactGrid">
                                                            <div className="profileFieldGroup profileProductNameField">
                                                                <label className="profileLabel">Pavadinimas</label>
                                                                <input
                                                                    className="profileInput"
                                                                    type="text"
                                                                    value={product.name}
                                                                    onChange={(e) => updateProduct(index, productIndex, "name", e.target.value)}
                                                                    placeholder="Produkto pavadinimas"
                                                                />
                                                            </div>

                                                            <div className="profileFieldGroup">
                                                                <label className="profileLabel">Įvertinimas</label>
                                                                <select
                                                                    className="profileSelect"
                                                                    value={product.rating}
                                                                    onChange={(e) => updateProduct(index, productIndex, "rating", e.target.value)}
                                                                >
                                                                    <option value="">Nėra</option>
                                                                    {Array.from({ length: 10 }, (_, valueIndex) => valueIndex + 1).map((value) => (
                                                                        <option key={value} value={value}>{value}/10</option>
                                                                    ))}
                                                                </select>
                                                            </div>

                                                            <div className="profileFieldGroup profileFieldGroupFull">
                                                                <label className="profileLabel">Kodėl toks įvertinimas?</label>
                                                                <textarea
                                                                    className="profileInput profileTextarea"
                                                                    rows={2}
                                                                    maxLength={700}
                                                                    value={product.ratingReason || ""}
                                                                    onChange={(e) => updateProduct(index, productIndex, "ratingReason", e.target.value)}
                                                                    placeholder="Pvz. niežėjo oda, pagerėjo virškinimas, nepatiko skonis..."
                                                                />
                                                            </div>

                                                            {normalizeProductComponents(product).length > 0 && (
                                                                <div className="profileFieldGroup profileFieldGroupFull">
                                                                    <label className="profileLabel">Komponentai iš analizės</label>
                                                                    <div className="profileComponentPills">
                                                                        {normalizeProductComponents(product).map((component) => (
                                                                            <span key={component}>{component}</span>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))
                                            ) : (
                                                <div className="profilePetCard profileNestedProductEmptyCard">
                                                    <p className="profileEmptyText">Dar nėra produktų šiam augintiniui.</p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                );
                            })}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </section>

                {(message || error) && (
                    <div className={`profileStatus ${error ? "error" : "success"}`}>
                        {error || message}
                    </div>
                )}

                {hasChanges && (
                    <div className="profileActions">
                        <button
                            type="button"
                            className="profileSecondaryBtn"
                            onClick={handleCancel}
                            disabled={saving}
                        >
                            Atšaukti
                        </button>

                        <button
                            type="button"
                            className="profilePrimaryBtn"
                            onClick={handleSave}
                            disabled={saving}
                        >
                            {saving ? "Saugoma..." : "Išsaugoti pakeitimus"}
                        </button>
                    </div>
                )}
            </div>
            {showPasswordModal && (
                <div className="profileModalOverlay" onClick={closePasswordModal}>
                    <div className="profileModal" onClick={(e) => e.stopPropagation()}>
                        <h3>Keisti slaptažodį</h3>

                        <div className="profileFieldGroup">
                            <label className="profileLabel">Senas slaptažodis</label>
                            <div className="profilePasswordInputWrap">
                                <input
                                    type={showOldPassword ? "text" : "password"}
                                    placeholder="Įveskite seną slaptažodį"
                                    className="profileInput profilePasswordInput"
                                    value={passwordData.oldPassword}
                                    onChange={(e) =>
                                        setPasswordData((prev) => ({ ...prev, oldPassword: e.target.value }))
                                    }
                                />
                                <button
                                    type="button"
                                    className="profilePasswordEyeBtn"
                                    onClick={() => setShowOldPassword((prev) => !prev)}
                                    aria-label={showOldPassword ? "Slėpti slaptažodį" : "Rodyti slaptažodį"}
                                >
                                    <img
                                        src={showOldPassword ? "/eye.svg" : "/hidden.svg"}
                                        alt=""
                                        className="profilePasswordEyeIcon"
                                    />
                                </button>
                            </div>
                        </div>

                        <div className="profileFieldGroup">
                            <label className="profileLabel">Naujas slaptažodis</label>
                            <div className="profilePasswordInputWrap">
                                <input
                                    type={showNewPassword ? "text" : "password"}
                                    placeholder="Įveskite naują slaptažodį"
                                    className="profileInput profilePasswordInput"
                                    value={passwordData.newPassword}
                                    onChange={(e) =>
                                        setPasswordData((prev) => ({ ...prev, newPassword: e.target.value }))
                                    }
                                />
                                <button
                                    type="button"
                                    className="profilePasswordEyeBtn"
                                    onClick={() => setShowNewPassword((prev) => !prev)}
                                    aria-label={showNewPassword ? "Slėpti slaptažodį" : "Rodyti slaptažodį"}
                                >
                                    <img
                                        src={showNewPassword ? "/eye.svg" : "/hidden.svg"}
                                        alt=""
                                        className="profilePasswordEyeIcon"
                                    />
                                </button>
                            </div>
                        </div>

                        {passwordError && (
                            <div className="profileStatus error">{passwordError}</div>
                        )}

                        {passwordSuccess && (
                            <div className="profileStatus success">{passwordSuccess}</div>
                        )}

                        <div className="profileModalActions">
                            <button
                                type="button"
                                className="profileSecondaryBtn"
                                onClick={closePasswordModal}
                                disabled={passwordSaving}
                            >
                                Atšaukti
                            </button>

                            <button
                                type="button"
                                className="profilePrimaryBtn"
                                onClick={handleChangePassword}
                                disabled={passwordSaving}
                            >
                                {passwordSaving ? "Keičiama..." : "Keisti"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}
