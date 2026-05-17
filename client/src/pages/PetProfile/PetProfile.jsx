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

export default function PetProfileModal({ user, onComplete }) {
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
                if (!pet.birthDate) newErrors[`birthDate-${index}`] = true;
                if (pet.weight && Number(pet.weight) < 0) newErrors[`weight-${index}`] = true;
            });

            if (Object.keys(newErrors).length > 0) {
                setErrors(newErrors);
                setMessage("Privalote užpildyti laukelius, kurie yra pažymėti *");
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
                    birthDate: pet.birthDate,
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
                    kad neturite gyvūno.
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
                                    <label>Gimimo data *</label>
                                    <input
                                        type="date"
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
                                    <label>Svoris (kg)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.1"
                                        placeholder="Įveskite svorį"
                                        className={errors[`weight-${index}`] ? "inputError" : ""}
                                        value={pet.weight}
                                        onChange={(e) => updatePet(index, "weight", e.target.value)}
                                    />
                                </div>

                                <div className="loginField">
                                    <label>Veislė</label>
                                    <input
                                        type="text"
                                        placeholder="Įveskite veislę"
                                        value={pet.breed}
                                        onChange={(e) => updatePet(index, "breed", e.target.value)}
                                    />
                                </div>

                                <div className="loginField">
                                    <label>Alergenai</label>
                                    <input
                                        type="text"
                                        placeholder="Įveskite alergijas"
                                        value={pet.allergies}
                                        onChange={(e) => updatePet(index, "allergies", e.target.value)}
                                    />
                                </div>

                                <div className="loginField">
                                    <label>Ligos</label>
                                    <input
                                        type="text"
                                        placeholder="Įveskite ligas"
                                        value={pet.diseases}
                                        onChange={(e) => updatePet(index, "diseases", e.target.value)}
                                    />
                                </div>

                                <div className="loginField">
                                    <label>Netoleruojamas maistas / blogos reakcijos</label>
                                    <input
                                        type="text"
                                        placeholder="Įveskite netoleruojamą maistą ar blogas reakcijas"
                                        value={pet.intolerances}
                                        onChange={(e) => updatePet(index, "intolerances", e.target.value)}
                                    />
                                </div>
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
