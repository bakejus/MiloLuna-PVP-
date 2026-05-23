import { useState } from "react";
import { apiFetch } from "../../services/api";
import PrivacyPolicyModal from "../../components/PrivacyPolicyModal";

const DISPLAY_NAME_MAX_LENGTH = 60;
const DISPLAY_NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}\s'.-]*$/u;
const DISPLAY_NAME_ERROR = "Varde gali būti tik raidės, tarpai, apostrofai, taškai ir brūkšneliai (iki 60 simbolių).";

function normalizeDisplayName(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
}

function validateDisplayName(value) {
    const name = normalizeDisplayName(value);

    if (!name) {
        return "Vardas yra privalomas.";
    }

    if (name.length > DISPLAY_NAME_MAX_LENGTH || !DISPLAY_NAME_PATTERN.test(name)) {
        return DISPLAY_NAME_ERROR;
    }

    return null;
}

export default function Register({ onClose, onOpenLogin }) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [message, setMessage] = useState("");
    const [repeatPassword, setRepeatPassword] = useState("");
    const [name, setName] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [showRepeatPassword, setShowRepeatPassword] = useState(false);
    const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);
    const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState(false);

    function validatePassword(password) {
        const hasMinLength = password.length >= 6;
        const hasUppercase = /[A-Z]/.test(password);
        const hasNumber = /[0-9]/.test(password);

        return hasMinLength && hasUppercase && hasNumber;
    }

    async function handleRegister(e) {
        e.preventDefault();
        setMessage("");
        const normalizedName = normalizeDisplayName(name);

        if (!normalizedName || !email || !password || !repeatPassword) {
            setMessage("Užpildykite visus laukus.");
            return;
        }

        const nameValidationError = validateDisplayName(normalizedName);
        if (nameValidationError) {
            setMessage(nameValidationError);
            return;
        }

        if (password !== repeatPassword) {
            setMessage("Slaptažodžiai nesutampa.");
            return;
        }

        if (!validatePassword(password)) {
            setMessage(
                "Slaptažodis turi būti bent 6 simbolių, turėti bent vieną didžiąją raidę ir vieną skaičių."
            );
            return;
        }

        if (!privacyPolicyAccepted) {
            setMessage("Prieš registraciją pažymėkite, kad susipažinote su privatumo politika.");
            return;
        }

        try {
            const res = await apiFetch("/auth/register", {
                method: "POST",
                body: JSON.stringify({ name: normalizedName, email, password, privacyPolicyAccepted })
            });

            const data = await res.json();

            if (!res.ok) {
                setMessage(data.error || "Registracija nepavyko.");
                return;
            }

            setMessage("Registracija sėkminga. Dabar galite prisijungti.");

            if (onClose) onClose();
            if (onOpenLogin) onOpenLogin();
        } catch {
            setMessage("Serverio klaida.");
        }
    }

    return (
        <div className="loginModalCard" onClick={(e) => e.stopPropagation()}>
            <button className="loginModalClose" onClick={onClose} type="button">
                ✕
            </button>

            <div className="loginModalHeader">
                <h1>Registracija</h1>
                <p>Sukurkite naują paskyrą</p>
            </div>

            <form onSubmit={handleRegister} className="loginForm">
                <div className="loginField">
                    <label htmlFor="register-name">Vardas</label>
                    <input
                        id="register-name"
                        type="text"
                        placeholder="Įveskite vardą"
                        value={name}
                        maxLength={DISPLAY_NAME_MAX_LENGTH}
                        onChange={(e) => setName(e.target.value)}
                    />
                </div>

                <div className="loginField">
                    <label htmlFor="register-email">El. paštas</label>
                    <input
                        id="register-email"
                        type="email"
                        placeholder="Įveskite el. paštą"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </div>

                <div className="loginField">
                    <label htmlFor="register-password">Slaptažodis</label>

                    <div className="loginPasswordInputWrap">
                        <input
                            id="register-password"
                            type={showPassword ? "text" : "password"}
                            placeholder="Įveskite slaptažodį"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="loginPasswordInput"
                        />

                        <button
                            type="button"
                            className="loginPasswordEyeBtn"
                            onClick={() => setShowPassword((prev) => !prev)}
                        >
                            <img
                                src={showPassword ? "/eye.svg" : "/hidden.svg"}
                                alt=""
                                className="loginPasswordEyeIcon"
                            />
                        </button>
                    </div>
                </div>

                <div className="loginField">
                    <label htmlFor="register-password-repeat">Pakartokite slaptažodį</label>

                    <div className="loginPasswordInputWrap">
                        <input
                            id="register-password-repeat"
                            type={showRepeatPassword ? "text" : "password"}
                            placeholder="Pakartokite slaptažodį"
                            value={repeatPassword}
                            onChange={(e) => setRepeatPassword(e.target.value)}
                            className="loginPasswordInput"
                        />

                        <button
                            type="button"
                            className="loginPasswordEyeBtn"
                            onClick={() => setShowRepeatPassword((prev) => !prev)}
                        >
                            <img
                                src={showRepeatPassword ? "/eye.svg" : "/hidden.svg"}
                                alt=""
                                className="loginPasswordEyeIcon"
                            />
                        </button>
                    </div>
                </div>

                <div className="privacyConsentBox">
                    <div className={`privacyConsentStatus ${privacyPolicyAccepted ? "accepted" : ""}`}>
                        {privacyPolicyAccepted
                            ? "Privatumo politika patvirtinta."
                            : "Prieš kuriant paskyrą reikia perskaityti ir patvirtinti privatumo politiką."}
                    </div>

                    <div className="privacyConsentActionRow">
                        <label className="privacyConsentCheckbox">
                            <input
                                type="checkbox"
                                checked={privacyPolicyAccepted}
                                onChange={(e) => setPrivacyPolicyAccepted(e.target.checked)}
                            />
                            <span>Perskaičiau</span>
                        </label>

                        <button
                            type="button"
                            className="privacyPolicyInlineLink"
                            onClick={() => {
                                setMessage("");
                                setShowPrivacyPolicy(true);
                            }}
                        >
                            Peržiūrėti privatumo politiką
                        </button>
                    </div>
                </div>

                <button type="submit" className="loginPrimaryBtn">
                    Registruotis
                </button>
            </form>

            <div className="loginSecondaryActions">
                <button
                    type="button"
                    className="loginTextBtn"
                    onClick={() => {
                        if (onClose) onClose();
                        if (onOpenLogin) onOpenLogin();
                    }}
                >
                    Jau turite paskyrą? Prisijungti
                </button>
            </div>

            {message && <p className="loginMessage">{message}</p>}

            {showPrivacyPolicy && (
                <div className="privacyPolicyNestedOverlay" onClick={() => setShowPrivacyPolicy(false)}>
                    <PrivacyPolicyModal
                        title="Privatumo politika"
                        intro="Perskaitykite privatumo politiką. Patvirtinti galėsite registracijos formoje."
                        onClose={() => setShowPrivacyPolicy(false)}
                    />
                </div>
            )}
        </div>
    );
}
