import { useState } from 'react';
import "../../styles/App.css";

const tabs = [
    { id: "aboutus", label: "Apie Mus" },
    { id: "faq", label: "DUK" },
    { id: "sources", label: "Šaltiniai" },
];

export default function Home() {
    const [activeTab, setActiveTab] = useState(null);
    const [inputText, setInputText] = useState('');
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);

    const hasAnalysisError =
        !!result?.error || (Array.isArray(result?.errors) && result.errors.length > 0);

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

    return (
        <div className="site">
            <header className="navbar">
                <div className="navbarInner">
                    <div className="brand">Šunų maisto faktų tikrintojas</div>
                    <nav className="tabs">
                        {tabs.map((tab) => (
                            <button
                                key={tab.id}
                                className={`tabButton ${activeTab === tab.id ? "active" : ""}`}
                                onClick={() => setActiveTab(activeTab === tab.id ? null : tab.id)}
                                type="button"
                            >
                                {tab.label}
                            </button>
                        ))}
                    </nav>
                </div>
            </header>

            <main className="content">
                <div className="container">

                    {/* Tab panels */}
                    {activeTab === "aboutus" && (
                        <section className="panel" style={{ marginBottom: '24px' }}>
                            <h2>Apie mus</h2>
                            <p>Čia apie mus aprašyta.</p>
                        </section>
                    )}
                    {activeTab === "faq" && (
                        <section className="panel" style={{ marginBottom: '24px' }}>
                            <h2>DUK</h2>
                            <p>Čia dažniausiai užduodami klausimai.</p>
                        </section>
                    )}
                    {activeTab === "sources" && (
                        <section className="panel" style={{ marginBottom: '24px' }}>
                            <h2>Šaltiniai</h2>
                            <p>Čia mūsų naudojami šaltiniai.</p>
                        </section>
                    )}

                    {/* Main analyzer */}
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
                                onChange={e => setInputText(e.target.value)}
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
                                    {result.rating && (
                                        <span className="result-rating">{result.rating}/10</span>
                                    )}
                                </div>
                                <div className="result-body">
                                    {result.summary || result.message || JSON.stringify(result, null, 2)}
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
