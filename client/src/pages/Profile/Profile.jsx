import { useEffect, useMemo, useState } from "react";
import "../../styles/App.css";
import { apiFetch } from "../../services/api";

function createEmptyPet(type = "suo") {
    return {
        type,
        name: "",
        age: "",
        breed: "",
        weight: "",
        allergies: [],
        diseases: [],
        intolerances: [],
        allergiesInput: "",
        diseasesInput: "",
        intolerancesInput: "",
    };
}

function mapUserToForm(user) {
    return {
        name: user?.name || "",
        hasPets: typeof user?.hasPets === "boolean" ? user.hasPets : false,
        pets: Array.isArray(user?.pets)
            ? user.pets.map((pet) => ({
                type: pet.type || "suo",
                name: pet.name || "",
                age: pet.age ?? "",
                breed: pet.breed || "",
                weight: pet.weight ?? "",
                allergies: Array.isArray(pet.allergies) ? pet.allergies : [],
                diseases: Array.isArray(pet.diseases) ? pet.diseases : [],
                intolerances: Array.isArray(pet.intolerances) ? pet.intolerances : [],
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
        hasPets: form.hasPets,
        pets: form.hasPets
            ? form.pets.map((pet) => ({
                type: pet.type,
                name: pet.name.trim(),
                age: Number(pet.age),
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

export default function Profile() {
    const [user, setUser] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
    const [form, setForm] = useState(() => mapUserToForm(JSON.parse(localStorage.getItem("user") || "null")));
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const [normalizingLegacyData, setNormalizingLegacyData] = useState(false);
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

    function addPet() {
        setForm((prev) => ({
            ...prev,
            hasPets: true,
            pets: [...prev.pets, createEmptyPet("suo")],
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

    function handleCancel() {
        setForm(mapUserToForm(user));
        setMessage("");
        setError("");
    }

    async function handleSave() {
        setMessage("");
        setError("");

        if (form.hasPets) {
            for (const pet of form.pets) {
                if (!pet.name.trim()) {
                    setError("Kiekvienas augintinis turi turėti vardą.");
                    return;
                }
                if (pet.age === "" || Number(pet.age) < 0) {
                    setError("Kiekvienam augintiniui nurodykite teisingą amžių.");
                    return;
                }
                if (pet.weight !== "" && Number(pet.weight) < 0) {
                    setError("Augintinio svoris negali būti neigiamas.");
                    return;
                }
            }
        }

        try {
            setSaving(true);

            const token = localStorage.getItem("token");

            const payload = {
                name: form.name.trim(),
                hasPets: form.hasPets,
                pets: form.hasPets
                    ? form.pets.map((pet) => ({
                        type: pet.type,
                        name: pet.name.trim(),
                        age: Number(pet.age),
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
        } catch {
            setError("Serverio klaida.");
        } finally {
            setSaving(false);
        }
    }

    async function handleNormalizeLegacyData() {
        setMessage("");
        setError("");

        try {
            setNormalizingLegacyData(true);
            const token = localStorage.getItem("token");

            const res = await apiFetch("/auth/normalize-legacy-data", {
                method: "POST",
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
            });

            const data = await res.json();

            if (!res.ok || data.error) {
                setError(data.error || "Nepavyko atnaujinti senų duomenų.");
                return;
            }

            const profileRes = await apiFetch("/auth/profile", {
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
            });
            const profileData = await profileRes.json();

            if (profileRes.ok && profileData.user) {
                localStorage.setItem("user", JSON.stringify(profileData.user));
                setUser(profileData.user);
                setForm(mapUserToForm(profileData.user));
            }

            setMessage(`Seni duomenys atnaujinti. Vartotojai: ${data.updatedUsers ?? 0}, analizės: ${data.updatedAnalyses ?? 0}.`);
        } catch {
            setError("Serverio klaida.");
        } finally {
            setNormalizingLegacyData(false);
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
                                <div className="profileAvatarLarge">{displayInitial}</div>
                                <input
                                    className="profileInput"
                                    type="text"
                                    value={form.name}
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
                    <div className="profileActionRow">
                        <div className="profileActionText">
                            <h3>Pataisyti senus duomenis</h3>
                        </div>

                        <button
                            type="button"
                            className="profileSecondaryBtn"
                            onClick={handleNormalizeLegacyData}
                            disabled={normalizingLegacyData}
                        >
                            {normalizingLegacyData ? "Tvarkoma..." : "Paleisti"}
                        </button>
                    </div>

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

                                    <div className="profileGridTwo">
                                        <div className="profileFieldGroup">
                                            <label className="profileLabel">Tipas</label>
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
                                            <label className="profileLabel">Vardas</label>
                                            <input
                                                className="profileInput"
                                                type="text"
                                                value={pet.name}
                                                onChange={(e) => updatePet(index, "name", e.target.value)}
                                            />
                                        </div>

                                        <div className="profileFieldGroup">
                                            <label className="profileLabel">Amžius</label>
                                            <input
                                                className="profileInput"
                                                type="number"
                                                min="0"
                                                value={pet.age}
                                                onChange={(e) => updatePet(index, "age", e.target.value)}
                                            />
                                        </div>

                                        <div className="profileFieldGroup">
                                            <label className="profileLabel">Svoris (kg)</label>
                                            <input
                                                className="profileInput"
                                                type="number"
                                                min="0"
                                                step="0.1"
                                                value={pet.weight}
                                                onChange={(e) => updatePet(index, "weight", e.target.value)}
                                                placeholder="Įveskite svorį"
                                            />
                                        </div>

                                        <div className="profileFieldGroup profileFieldGroupFull">
                                            <label className="profileLabel">Veislė</label>
                                            <input
                                                className="profileInput"
                                                type="text"
                                                value={pet.breed}
                                                onChange={(e) => updatePet(index, "breed", e.target.value)}
                                                placeholder="Įveskite veislę"
                                            />
                                        </div>

                                        <div className="profileFieldGroup">
                                            <label className="profileLabel">Alergijos</label>
                                            <input
                                                className="profileInput"
                                                type="text"
                                                value={pet.allergiesInput}
                                                onChange={(e) => updatePet(index, "allergiesInput", e.target.value)}
                                                placeholder="Įveskite alergijas"
                                            />
                                        </div>

                                        <div className="profileFieldGroup profileFieldGroupFull">
                                            <label className="profileLabel">Ligos</label>
                                            <input
                                                className="profileInput"
                                                type="text"
                                                value={pet.diseasesInput}
                                                onChange={(e) => updatePet(index, "diseasesInput", e.target.value)}
                                                placeholder="Įveskite ligas"
                                            />
                                        </div>

                                        <div className="profileFieldGroup profileFieldGroupFull">
                                            <label className="profileLabel">Netoleruojamas maistas / blogos reakcijos</label>
                                            <input
                                                className="profileInput"
                                                type="text"
                                                value={pet.intolerancesInput}
                                                onChange={(e) => updatePet(index, "intolerancesInput", e.target.value)}
                                                placeholder="Įveskite netoleruojamą maistą ar blogas reakcijas"
                                            />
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
