import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { apiFetch } from "../../services/api";

export default function ResetPassword() {
    const { token } = useParams();

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault();
        setMessage("");
        setError("");

        if (password !== confirmPassword) {
            setError("Slaptažodžiai nesutampa.");
            return;
        }

        try {
            setLoading(true);

            const res = await apiFetch(`/auth/reset-password/${token}`, {
                method: "POST",
                body: JSON.stringify({ password, confirmPassword }),
            });

            const data = await res.json();

            if (!res.ok) {
                setError(data.error || "Nepavyko pakeisti slaptažodžio.");
                return;
            }

            setMessage(data.message);
            setPassword("");
            setConfirmPassword("");
        } catch {
            setError("Serverio klaida.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="resetPasswordPage">
            <div className="resetPasswordCard loginModalCard">
                <div className="loginModalHeader">
                    <h1>Naujas slaptažodis</h1>
                    <p>Įveskite naują slaptažodį.</p>
                </div>

                <form onSubmit={handleSubmit} className="loginForm">
                    <div className="loginField">
                        <label>Naujas slaptažodis</label>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Įveskite naują slaptažodį"
                        />
                    </div>

                    <div className="loginField">
                        <label>Pakartokite slaptažodį</label>
                        <input
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Pakartokite slaptažodį"
                        />
                    </div>

                    <button type="submit" className="loginPrimaryBtn" disabled={loading}>
                        {loading ? "Keičiama..." : "Pakeisti slaptažodį"}
                    </button>
                </form>

                {message && (
                    <>
                        <p className="loginMessage">{message}</p>
                        <Link to="/">Grįžti į prisijungimą</Link>
                    </>
                )}

                {error && <p className="loginMessage">{error}</p>}
            </div>
        </main>
    );
}
