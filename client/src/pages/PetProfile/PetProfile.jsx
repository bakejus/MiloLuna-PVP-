import { useState } from "react";
import { apiFetch } from "../../services/api";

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

export default function PetProfileModal({ user, onComplete }) {
    const todayDateInputValue = getTodayDateInputValue();
    const [hasPets, setHasPets] = useState(null);
    const [pets, setPets] = useState([
        {
            type: "suo",
            name: "",
            birthDate: "",
            gender: "male",
            breed: "",
            weight: "",
            allergies: "",
            diseases: "",
            intolerances: "",
        },
    ]);
    const [message, setMessage] = useState("");
    const [errors, setErrors] = useState({});

    function updatePet(index, field, value) {
        const updatedPets = [...pets];
        updatedPets[index][field] = value;
        setPets(updatedPets);

        setErrors((prev) => ({
            ...prev,
            [`name-${index}`]: false,
            [`birthDate-${index}`]: false,
            [`weight-${index}`]: false,
        }));
    }

    function addAnotherPet() {
        setPets([
            ...pets,
            {
                type: "suo",
                name: "",
                birthDate: "",
                gender: "male",
                breed: "",
                weight: "",
                allergies: "",
                diseases: "",
                intolerances: "",
            },
        ]);
    }

    function removePet(indexToRemove) {
        if (indexToRemove === 0) return;

        const updatedPets = pets.filter((_, index) => index !== indexToRemove);
        setPets(updatedPets);

        setErrors((prev) => {
            const newErrors = { ...prev };
            delete newErrors[`name-${indexToRemove}`];
            delete newErrors[`birthDate-${indexToRemove}`];
            delete newErrors[`weight-${indexToRemove}`];
            return newErrors;
        });
    }

    async function handleSubmit(e) {
        e.preventDefault();
        setMessage("");
        setErrors({});

        if (hasPets === null) {
            setMessage("Pasirinkite vieną iš variantų.");
            return;
        }

        if (hasPets === true) {
            let newErrors = {};

            pets.forEach((pet, index) => {
                if (!pet.name.trim()) newErrors[`name-${index}`] = true;
                if (pet.birthDate && (Number.isNaN(Date.parse(pet.birthDate)) || isFutureDateInput(pet.birthDate))) {
                    newErrors[`birthDate-${index}`] = true;
                }
                if (pet.weight && Number(pet.weight) < 0) newErrors[`weight-${index}`] = true;
            });

            if (Object.keys(newErrors).length > 0) {
                setErrors(newErrors);
                setMessage("Užpildykite privalomus laukus ir patikrinkite, kad gimimo data nebūtų ateityje.");
                return;
            }
        }

        try {
            let payload = {
                email: user.email,
                hasPets,
                pets: [],
            };

            if (hasPets === true) {
                payload.pets = pets.map((pet) => ({
                    type: pet.type,
                    name: pet.name.trim(),
                    birthDate: pet.birthDate || null,
                    gender: pet.gender,
                    breed: String(pet.breed || "").trim(),
                    weight: pet.weight === "" ? null : Number(pet.weight),
                    allergies: pet.allergies
                        .split(",")
                        .map((a) => a.trim())
                        .filter(Boolean),
                    diseases: pet.diseases
                        .split(",")
                        .map((d) => d.trim())
                        .filter(Boolean),
                    intolerances: pet.intolerances
                        .split(",")
                        .map((v) => v.trim())
                        .filter(Boolean),
                }));
            }

            const token = localStorage.getItem("token");
            const res = await apiFetch("/auth/complete-profile", {
                method: "POST",
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                body: JSON.stringify(payload),
            });

            const data = await res.json();

            if (!res.ok) {
                setMessage(data.error || "Nepavyko išsaugoti anketos.");
                return;
            }

            localStorage.setItem("user", JSON.stringify(data.user));
            if (onComplete) onComplete(data.user);
        } catch (err) {
            setMessage("Serverio klaida išsaugant profilio informaciją.");
        }
    }

    return (
        <div className="loginModalCard petModalCard" onClick={(e) => e.stopPropagation()}>
            <div className="loginModalHeader">
                <h1>Augintinio anketa</h1>
                <p>
                    Norėdami tęsti, užpildykite augintinio informaciją arba pasirinkite,
                    kad nenorite pridėti gyvūno informacijos.
                </p>
                <p className="petProfileLaterNote">
                    Pridėti, redaguoti arba panaikinti informaciją apie augintinį galite bet kada nuėję į savo profilį.
                </p>
            </div>

            <form onSubmit={handleSubmit} className="loginForm">
                <div className="petChoiceRow">
                    <button
                        type="button"
                        className={`petChoiceBtn ${hasPets === true ? "active" : ""}`}
                        onClick={() => setHasPets(true)}
                    >
                        Pridėti augintinį
                    </button>

                    <button
                        type="button"
                        className={`petChoiceBtn ${hasPets === false ? "active" : ""}`}
                        onClick={() => setHasPets(false)}
                    >
                        Nenoriu pridėti augintinio
                    </button>
                </div>

                {hasPets === true && (
                    <>
                        {pets.map((pet, index) => (
                            <div key={index} className="petBlock">
                                {(() => {
                                    const weightParts = getWeightParts(pet.weight);

                                    return (
                                <>
                                <div className="petBlockHeader">
                                    <h3 className="petBlockTitle">
                                        Augintinis #{index + 1}
                                    </h3>

                                    {index !== 0 && (
                                        <button
                                            type="button"
                                            className="removePetBtn"
                                            onClick={() => removePet(index)}
                                        >
                                            Pašalinti
                                        </button>
                                    )}
                                </div>
                                <p className="petRequiredHint">* būtina. Gimimo datą ir kitus laukus galite palikti tuščius, jei informacijos nėra arba ji neaiški.</p>

                                <div className="loginField">
                                    <label>Tipas *</label>
                                    <select
                                        value={pet.type}
                                        onChange={(e) => updatePet(index, "type", e.target.value)}
                                    >
                                        <option value="suo">Šuo</option>
                                        <option value="kate">Katė</option>
                                    </select>
                                </div>

                                <div className="loginField">
                                    <label>Vardas *</label>
                                    <input
                                        type="text"
                                        placeholder="Augintinio vardas"
                                        className={errors[`name-${index}`] ? "inputError" : ""}
                                        value={pet.name}
                                        onChange={(e) => updatePet(index, "name", e.target.value)}
                                    />
                                </div>

                                <div className="loginField">
                                    <label>Gimimo data</label>
                                    <input
                                        type="date"
                                        max={todayDateInputValue}
                                        className={errors[`birthDate-${index}`] ? "inputError" : ""}
                                        value={formatDateForInput(pet.birthDate)}
                                        onChange={(e) => updatePet(index, "birthDate", e.target.value)}
                                    />
                                </div>

                                <div className="loginField">
                                    <label>Lytis *</label>
                                    <select
                                        value={pet.gender}
                                        onChange={(e) => updatePet(index, "gender", e.target.value)}
                                    >
                                        <option value="male">Patinas</option>
                                        <option value="female">Patelė</option>
                                    </select>
                                </div>

                                <div className="loginField">
                                    <label>Svoris</label>
                                    <div className="petWeightInputs">
                                        <div className="petWeightInputWrap">
                                            <input
                                                type="number"
                                                min="0"
                                                step="1"
                                                placeholder="kg"
                                                className={errors[`weight-${index}`] ? "inputError" : ""}
                                                value={weightParts.kg}
                                                onChange={(e) => updatePet(index, "weight", buildWeightFromParts(pet.weight, "kg", e.target.value))}
                                            />
                                            <span>kg</span>
                                        </div>

                                        <div className="petWeightInputWrap">
                                            <input
                                                type="number"
                                                min="0"
                                                max="999"
                                                step="1"
                                                placeholder="g"
                                                className={errors[`weight-${index}`] ? "inputError" : ""}
                                                value={weightParts.grams}
                                                onChange={(e) => updatePet(index, "weight", buildWeightFromParts(pet.weight, "grams", e.target.value))}
                                            />
                                            <span>g</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="loginField">
                                    <label>Veislė</label>
                                    <input
                                        type="text"
                                        placeholder="Jei nėra arba nežinoma, palikite tuščią"
                                        value={pet.breed}
                                        onChange={(e) => updatePet(index, "breed", e.target.value)}
                                    />
                                </div>

                                <div className="loginField">
                                    <label>Alergenai</label>
                                    <input
                                        type="text"
                                        placeholder="Jei nėra arba nežinoma, palikite tuščią"
                                        value={pet.allergies}
                                        onChange={(e) => updatePet(index, "allergies", e.target.value)}
                                    />
                                </div>

                                <div className="loginField">
                                    <label>Ligos</label>
                                    <input
                                        type="text"
                                        placeholder="Jei nėra arba nežinoma, palikite tuščią"
                                        value={pet.diseases}
                                        onChange={(e) => updatePet(index, "diseases", e.target.value)}
                                    />
                                </div>

                                <div className="loginField">
                                    <label>Netoleruojamas maistas / blogos reakcijos</label>
                                    <input
                                        type="text"
                                        placeholder="Jei nėra arba nežinoma, palikite tuščią"
                                        value={pet.intolerances}
                                        onChange={(e) => updatePet(index, "intolerances", e.target.value)}
                                    />
                                </div>
                                </>
                                    );
                                })()}
                            </div>
                        ))}

                        <button
                            type="button"
                            className="addPetBtn"
                            onClick={addAnotherPet}
                        >
                            + Pridėti dar vieną augintinį
                        </button>
                    </>
                )}

                <button
                    type="submit"
                    className="loginPrimaryBtn"
                    disabled={hasPets === null}
                >
                    Išsaugoti ir tęsti
                </button>
            </form>

            {message && <p className="loginMessage">{message}</p>}
        </div>
    );
}
