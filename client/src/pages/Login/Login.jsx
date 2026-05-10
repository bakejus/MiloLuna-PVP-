import { useState } from "react";
import { apiFetch } from "../../services/api";

export default function Login({ onClose, onOpenRegister, notice = "" }) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [message, setMessage] = useState("");
    const [showPassword, setShowPassword] = useState(false);

    async function handleLogin(e) {
        e.preventDefault();
        setMessage("");

        try {
            const res = await apiFetch("/auth/login", {
                method: "POST",
                body: JSON.stringify({ email, password })
            });

            const data = await res.json();

            if (!res.ok) {
                setMessage(data.error || "Prisijungimas nepavyko.");
                return;
            }

            localStorage.setItem("token", data.token);
            localStorage.setItem("user", JSON.stringify(data.user));

            setMessage("Prisijungimas sėkmingas.");
            if (onClose) onClose();
            window.location.reload();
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
                <h1>Prisijungti</h1>
                <p>Prisijunkite prie savo paskyros</p>
            </div>

            {notice && <div className="loginNotice">{notice}</div>}

            <form onSubmit={handleLogin} className="loginForm">
                <div className="loginField">
                    <label htmlFor="login-email">El. paštas</label>
                    <input
                        id="login-email"
                        type="email"
                        placeholder="Įveskite el. paštą"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </div>

                <div className="loginField">
                    <label htmlFor="login-password">Slaptažodis</label>

                    <div className="loginPasswordInputWrap">
                        <input
                            id="login-password"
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

                <button type="submit" className="loginPrimaryBtn">
                    Prisijungti
                </button>
            </form>

            <div className="loginSecondaryActions">
                <button
                    type="button"
                    className="loginTextBtn"
                    onClick={() => {
                        if (onClose) onClose();
                        if (onOpenRegister) onOpenRegister();
                    }}
                >
                    Registruotis
                </button>

                <button
                    type="button"
                    className="loginTextBtn"
                    onClick={() => {
                        if (onClose) onClose();
                        window.location.href = "/forgot-password";
                    }}
                >
                    Pamiršote slaptažodį?
                </button>
            </div>

            {message && <p className="loginMessage">{message}</p>}
        </div>
    );
}
