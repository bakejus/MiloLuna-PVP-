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
        setForm((prev) => ({
            ...prev,
            hasPets: true,
            pets: [...prev.pets, createEmptyPet("suo")],
        }));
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
                                onClick={() =>
                                    setForm((prev) => ({
                                        ...prev,
                                        hasPets: false,
                                        pets: [],
                                    }))
                                }
                            >
                                Neturiu
                            </button>
                        </div>
                    </div>

                    {form.hasPets && (
                        <div className="profilePetsList">
                            {form.pets.map((pet, index) => (
                                <div key={index} className="profilePetCard">
                                    <div className="profilePetCardHeader">
                                        <h3>Augintinis #{index + 1}</h3>
                                        <button
                                            type="button"
                                            className="profileRemovePetBtn"
                                            onClick={() => removePet(index)}
                                        >
                                            Pašalinti
                                        </button>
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

                                    <div className="profileNestedProductsSection">
                                        <div className="profileProductsHeader">
                                            <div>
                                                <h4>Šio augintinio produktai</h4>
                                                <p>Čia saugomi produktai, susieti su šiuo augintiniu. Įvertinimą galite pridėti vėliau.</p>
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
                                                        <div className="profilePetCardHeader">
                                                            <h5>Produktas #{productIndex + 1}</h5>
                                                            <button
                                                                type="button"
                                                                className="profileRemovePetBtn"
                                                                onClick={() => removeProduct(index, productIndex)}
                                                            >
                                                                Pašalinti
                                                            </button>
                                                        </div>

                                                        <div className="profileGridTwo">
                                                            <div className="profileFieldGroup profileFieldGroupFull">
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
                            ))}

                            <button type="button" className="profileAddPetBtn" onClick={addPet}>
                                + Pridėti augintinį
                            </button>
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
