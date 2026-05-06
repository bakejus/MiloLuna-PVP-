import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { apiFetch } from "../../services/api";
import "../styles/App.css";

export default function VerifyEmail() {
    const { token } = useParams();

    const [loading, setLoading] = useState(true);
    const [success, setSuccess] = useState(false);
    const [message, setMessage] = useState("");

    useEffect(() => {
        async function verify() {
            try {
                if (!token) {
                    setSuccess(false);
                    setMessage("Trūksta patvirtinimo rakto.");
                    setLoading(false);
                    return;
                }

                const response = await apiFetch(`/auth/verify-email/${token}`);
                const data = await response.json();

                if (!response.ok) {
                    setSuccess(false);
                    setMessage(data.error || "Nepavyko patvirtinti el. pašto.");
                } else {
                    setSuccess(true);
                    setMessage(data.message);
                }
            } catch {
                setSuccess(false);
                setMessage("Serverio klaida.");
            } finally {
                setLoading(false);
            }
        }

        verify();
    }, [token]);

    return (
        <div style={{ padding: "40px", color: "white", background: "#333", minHeight: "100vh" }}>
            <h1>{loading ? "Kraunama..." : success ? "✅ Patvirtinta!" : "❌ Klaida"}</h1>
            <p>{message}</p>
        </div>
    );
}
