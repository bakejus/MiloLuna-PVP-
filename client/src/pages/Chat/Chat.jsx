import { useState } from 'react';
import "../../styles/App.css";

export default function Chat() {
    const [inputText, setInputText] = useState('');
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);

    const hasAnalysisError = !!result?.error;

    async function handleAnalyze() {
        if (!inputText.trim()) return;
        setLoading(true);
        setResult(null);

        try {
            const res = await fetch('http://localhost:3000/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: inputText }),
            });

            const data = await res.json();
            setResult(data);
        } catch (err) {
            setResult({ error: err.message });
        } finally {
            setLoading(false);
        }
    }

    function ltConfidence(conf) {
        if (conf === "high") return "aukštas";
        if (conf === "medium") return "vidutinis";
        if (conf === "low") return "žemas";
        return conf || "—";
    }

    function riskIcon(level) {
        if (level === "high") return "🔴";
        if (level === "medium") return "🟠";
        if (level === "low") return "🟢";
        return "⚪";
    }

    return (
        <div className="site">

            <main className="content">
                <div className="container">
                    <section className="panel analyzer-panel">
                        <div className="analyzer-header">
                            <h1>Įvertinkite maisto sudėtį</h1>
                            <p>Įklijuokite šuns ar katės maisto pakuotės tekstą ir gaukite įvertinimą</p>
                        </div>

                        <div className="input-area">
                            <label className="input-label" htmlFor="food-input">
                                Maisto pakuotės tekstas
                            </label>
                            <textarea
                                id="food-input"
                                className="food-textarea"
                                placeholder="Pvz.: Sudėtis: vištiena (40%), daržovės, vitaminai A, D3, E..."
                                value={inputText}
                                onChange={(e) => setInputText(e.target.value)}
                                rows={8}
                            />
                            <button
                                className="analyze-btn"
                                onClick={handleAnalyze}
                                disabled={loading || !inputText.trim()}
                                type="button"
                            >
                                {loading ? (
                                    <span className="btn-loading">
                                        <span className="spinner" /> Analizuojama...
                                    </span>
                                ) : '🔍 Analizuoti'}
                            </button>
                        </div>

                        {result && !hasAnalysisError && (
                            <div className="result-area">
                                <div className="result-header">
                                    <span className="result-label">Įvertinimas</span>
                                    {typeof result.rating === "number" && (
                                        <span className="result-rating">{result.rating}/10</span>
                                    )}
                                </div>

                                <div className="result-body">
                                    {result.summary && <p style={{ marginTop: 0 }}>{result.summary}</p>}

                                    {result.confidence && (
                                        <p style={{ margin: "10px 0 0" }}>
                                            <strong>Pasitikėjimas:</strong> {ltConfidence(result.confidence)}
                                        </p>
                                    )}

                                    {Array.isArray(result.claims) && result.claims.length > 0 && (
                                        <div style={{ marginTop: 14 }}>
                                            <strong>Rizikingi teiginiai:</strong>
                                            <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                                                {result.claims.map((c, idx) => (
                                                    <div
                                                        key={idx}
                                                        style={{
                                                            padding: 12,
                                                            borderRadius: 10,
                                                            border: "1px solid rgba(0,0,0,0.15)",
                                                            background: "rgba(255,255,255,0.5)",
                                                        }}
                                                    >
                                                        <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                                                            <div>
                                                                <span style={{ fontWeight: 700 }}>{c.text}</span>{" "}
                                                                <span style={{ opacity: 0.75 }}>({c.category})</span>
                                                            </div>
                                                            <div style={{ fontWeight: 700 }}>
                                                                {riskIcon(c.risk_level)} {c.risk_level}
                                                            </div>
                                                        </div>

                                                        {Array.isArray(c.reasons) && c.reasons.length > 0 && (
                                                            <ul style={{ margin: "10px 0 0", paddingLeft: 18 }}>
                                                                {c.reasons.map((r, i) => (
                                                                    <li key={i}>{r}</li>
                                                                ))}
                                                            </ul>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {Array.isArray(result.missing_info) && result.missing_info.length > 0 && (
                                        <div style={{ marginTop: 14 }}>
                                            <strong>Ko trūksta aiškesniam įvertinimui:</strong>
                                            <ul style={{ margin: "10px 0 0", paddingLeft: 18 }}>
                                                {result.missing_info.map((m, idx) => (
                                                    <li key={idx}>{m}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {Array.isArray(result.errors) && result.errors.length > 0 && (
                                        <div style={{ marginTop: 14 }}>
                                            <strong>Pastebėti neatitikimai:</strong>
                                            <ul style={{ margin: "10px 0 0", paddingLeft: 18 }}>
                                                {result.errors.map((e, idx) => (
                                                    <li key={idx}>{e}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {result && hasAnalysisError && (
                            <div className="result-area result-error">
                                <strong>Klaida:</strong>{" "}
                                {result.error || result.summary || "Analizės metu įvyko klaida."}
                            </div>
                        )}
                    </section>
                </div>
            </main>
        </div>
    );
}
