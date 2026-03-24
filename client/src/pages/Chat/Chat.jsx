import { useState, useRef } from 'react';
import "../../styles/App.css";

export default function Chat() {
    const [mode, setMode] = useState('text'); // 'text' | 'image'
    const [inputText, setInputText] = useState('');
    const [imageFile, setImageFile] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);
    const [dragOver, setDragOver] = useState(false);
    const fileInputRef = useRef(null);

    const hasAnalysisError = !!result?.error;

    function handleImageChange(e) {
        const file = e.target.files[0];
        if (!file) return;
        setImageFile(file);
        setImagePreview(URL.createObjectURL(file));
    }

    function handleDrop(e) {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files[0];
        if (!file || !file.type.startsWith('image/')) return;
        setImageFile(file);
        setImagePreview(URL.createObjectURL(file));
    }

    async function handleAnalyze() {
        if (mode === 'text' && !inputText.trim()) return;
        if (mode === 'image' && !imageFile) return;

        setLoading(true);
        setResult(null);

        const isText = mode === 'text';

        try {
            const token = localStorage.getItem("token");
            const headers = {};
            if (token) {
                headers["Authorization"] = `Bearer ${token}`;
            }


            let textToAnalyze;
            let res;
            if (isText) {
                // Text mode
                textToAnalyze = inputText;
            } else {
                // Image mode
                const formData = new FormData();
                formData.append('image', imageFile);

                const imageResponse = await fetch('/analyzeImage', {
                    method: 'POST',
                    headers,
                    body: formData,
                });
                const imageData = await imageResponse.json();
                textToAnalyze = imageData.text;
            }

            headers['Content-Type'] = 'application/json';
            res = await fetch(`/analyzeText`, {
                method: 'POST',
                headers, // Pass headers with Auth
                body: JSON.stringify({ text: textToAnalyze }),
            });

            const rawText = await res.text();

            try {
                const data = JSON.parse(rawText);

                if (!res.ok || data.error) {
                    setResult({ error: data.error || `Server error: ${res.status}` });
                } else {
                    setResult(data);
                }
            } catch (jsonErr) {
                console.error("JSON Parse Error:", jsonErr);
                setResult({ error: `Invalid response: ${rawText.slice(0, 100)}...` });
            }

        } catch (err) {
            console.error("Fetch Error:", err);
            setResult({ error: "Nepavyko susisiekti su serveriu. Patikrinkite ryšį." });
        } finally {
            setLoading(false);
        }
    }


    function switchMode(newMode) {
        if (newMode === mode) return;
        setMode(newMode);
        setResult(null);
        setImageFile(null);
        setImagePreview(null);
        setInputText('');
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

    function petTypeLabel(type) {
        if (type === "suo") return "\u0161uo";
        if (type === "kate") return "kat\u0117";
        return type || "augintinis";
    }

    const canSubmit = mode === 'text' ? !!inputText.trim() : !!imageFile;
    const allergenCheck = result?.allergen_check;
    const showAllergenBlock = allergenCheck?.checked && Array.isArray(allergenCheck?.pets) && allergenCheck.pets.length > 0;

    return (
        <div className="site">
            <main className="content">
                <div className="container">
                    <section className="panel analyzer-panel">
                        <div className="analyzer-header">
                            <h1>Įvertinkite maisto sudėtį</h1>
                            <p>Įklijuokite šuns ar katės maisto pakuotės tekstą ar nuotrauką ir gaukite įvertinimą</p>
                        </div>

                        {}
                        <div className="mode-toggle-pill">
                            <div
                                className="mode-toggle-track"
                                role="tablist"
                                aria-label="Įvesties būdas"
                            >
                                <div
                                    className="mode-toggle-slider"
                                    style={{ transform: mode === 'image' ? 'translateX(100%)' : 'translateX(0)' }}
                                />
                                <button
                                    role="tab"
                                    aria-selected={mode === 'text'}
                                    className={`mode-tab ${mode === 'text' ? 'active' : ''}`}
                                    onClick={() => switchMode('text')}
                                    type="button"
                                >
                                    <span className="mode-tab-icon">📝</span>
                                    <span>Tekstas</span>
                                </button>
                                <button
                                    role="tab"
                                    aria-selected={mode === 'image'}
                                    className={`mode-tab ${mode === 'image' ? 'active' : ''}`}
                                    onClick={() => switchMode('image')}
                                    type="button"
                                >
                                    <span className="mode-tab-icon">🖼️</span>
                                    <span>Nuotrauka</span>
                                </button>
                            </div>
                            <p className="mode-hint">
                                {mode === 'text'
                                    ? 'Įkopijuokite sudėties tekstą iš pakuotės'
                                    : 'Įkelkite pakuotės nuotrauką, kurioje aiškiai matosi sudėtis'}
                            </p>
                        </div>

                        <div className="input-area">
                            {mode === 'text' ? (
                                <>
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
                                </>
                            ) : (
                                <>
                                    <label className="input-label">
                                        Maisto pakuotės nuotrauka
                                    </label>

                                    {}
                                    <div
                                        className={`drop-zone ${dragOver ? 'drag-over' : ''} ${imagePreview ? 'has-image' : ''}`}
                                        onClick={() => !imagePreview && fileInputRef.current?.click()}
                                        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                                        onDragLeave={() => setDragOver(false)}
                                        onDrop={handleDrop}
                                    >
                                        {imagePreview ? (
                                            <div className="drop-zone-preview">
                                                <img
                                                    src={imagePreview}
                                                    alt="Pakuotės peržiūra"
                                                />
                                                <button
                                                    className="remove-image-btn"
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setImageFile(null);
                                                        setImagePreview(null);
                                                        if (fileInputRef.current) fileInputRef.current.value = '';
                                                    }}
                                                >
                                                    ✕ Pašalinti
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="drop-zone-placeholder">
                                                <span className="drop-zone-icon">📷</span>
                                                <span className="drop-zone-text">
                                                    Vilkite nuotrauką čia arba <span className="drop-zone-link">pasirinkite failą</span>
                                                </span>
                                                <span className="drop-zone-sub">PNG, JPG, WEBP iki 10 MB</span>
                                            </div>
                                        )}
                                    </div>
                                    <input
                                        ref={fileInputRef}
                                        id="food-image"
                                        type="file"
                                        accept="image/*"
                                        onChange={handleImageChange}
                                        style={{ display: 'none' }}
                                    />
                                </>
                            )}

                            <button
                                className="analyze-btn"
                                onClick={handleAnalyze}
                                disabled={loading || !canSubmit}
                                type="button"
                            >
                                {loading ? (
                                    <span className="btn-loading">
                                        <span className="spinner" /> Analizuojama...
                                    </span>
                                ) : '🔍 Analizuoti'}
                            </button>
                        </div>

                        {}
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
                                                    <div key={idx} style={{ padding: 12, borderRadius: 10, border: "1px solid rgba(0,0,0,0.15)", background: "rgba(255,255,255,0.5)" }}>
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
                                                                {c.reasons.map((r, i) => <li key={i}>{r}</li>)}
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
                                                {result.missing_info.map((m, idx) => <li key={idx}>{m}</li>)}
                                            </ul>
                                        </div>
                                    )}
                                    {Array.isArray(result.errors) && result.errors.length > 0 && (
                                        <div style={{ marginTop: 14 }}>
                                            <strong>Pastebėti neatitikimai:</strong>
                                            <ul style={{ margin: "10px 0 0", paddingLeft: 18 }}>
                                                {result.errors.map((e, idx) => <li key={idx}>{e}</li>)}
                                            </ul>
                                        </div>
                                    )}
                                    {showAllergenBlock && (
                                        <div style={{ marginTop: 14 }}>
                                            <strong>{"Alergen\u0173 patikra pagal j\u016bs\u0173 augintin\u012f:"}</strong>
                                            <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                                                {allergenCheck.pets.map((pet, idx) => (
                                                    <div key={idx} style={{ padding: 12, borderRadius: 10, border: "1px solid rgba(0,0,0,0.15)", background: "rgba(255,255,255,0.5)" }}>
                                                        <div style={{ fontWeight: 700 }}>
                                                            {pet.name} ({petTypeLabel(pet.type)})
                                                        </div>
                                                        {Array.isArray(pet.matched_allergens) && pet.matched_allergens.length > 0 ? (
                                                            <p style={{ margin: "8px 0 0" }}>
                                                                Rasti galimi alergenai: {pet.matched_allergens.join(", ")}
                                                            </p>
                                                        ) : (
                                                            <p style={{ margin: "8px 0 0" }}>
                                                                {"Nurodyt\u0173 alergen\u0173 \u0161ioje sud\u0117tyje nerasta."}
                                                            </p>
                                                        )}
                                                        {Array.isArray(pet.warnings) && pet.warnings.length > 0 && (
                                                            <ul style={{ margin: "10px 0 0", paddingLeft: 18 }}>
                                                                {pet.warnings.map((warning, warningIdx) => (
                                                                    <li key={warningIdx}>{warning}</li>
                                                                ))}
                                                            </ul>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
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
