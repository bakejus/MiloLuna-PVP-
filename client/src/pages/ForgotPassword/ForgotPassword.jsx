import { useState } from "react";
import { apiFetch } from "../../services/api";

export default function ForgotPassword() {
    const [email, setEmail] = useState("");
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault();
        setMessage("");
        setError("");

        try {
            setLoading(true);

            const res = await apiFetch("/auth/forgot-password", {
                method: "POST",
                body: JSON.stringify({ email }),
            });

            const data = await res.json();

            if (!res.ok) {
                setError(data.error || "Nepavyko išsiųsti laiško.");
                return;
            }

            setMessage(data.message);
        } catch {
            setError("Serverio klaida.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="forgotPasswordPage">
            <div className="forgotPasswordCard loginModalCard">
                <div className="loginModalHeader">
                    <h1>Slaptažodžio atkūrimas</h1>
                    <p>Įveskite savo el. paštą.</p>
                </div>

                <form onSubmit={handleSubmit} className="loginForm">
                    <div className="loginField">
                        <label>El. paštas</label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Įveskite el. paštą"
                        />
                    </div>

                    <button type="submit" className="loginPrimaryBtn" disabled={loading}>
                        {loading ? "Siunčiama..." : "Siųsti atkūrimo laišką"}
                    </button>
                </form>

                {message && <p className="loginMessage">{message}</p>}
                {error && <p className="loginMessage">{error}</p>}
            </div>
        </main>
    );
}
