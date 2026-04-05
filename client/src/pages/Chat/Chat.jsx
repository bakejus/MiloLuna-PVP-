import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import "../../styles/App.css";

export default function Chat() {
    const [mode, setMode] = useState('text'); // 'text' | 'image'
    const [modelVersion, setModelVersion] = useState('current');
    const [inputText, setInputText] = useState('');
    const [imageFile, setImageFile] = useState(null);
    const [imageDataUrl, setImageDataUrl] = useState('');
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);
    const [submittedMessage, setSubmittedMessage] = useState(null);
    const fileInputRef = useRef(null);
    const location = useLocation();

    const hasAnalysisError = !!result?.error;

    useEffect(() => {
        const historyAnalysis = location.state?.historyAnalysis;
        if (!historyAnalysis) return;

        setLoading(false);
        setMode(historyAnalysis.inputMode || 'text');
        setModelVersion('current');
        setImageFile(null);
        setImageDataUrl(historyAnalysis.imageDataUrl || "");
        setInputText('');

        setSubmittedMessage(
            historyAnalysis.inputMode === "image"
                ? {
                    type: "image",
                    content: historyAnalysis.imageFileName || "failas",
                    extraText: historyAnalysis.inputText || "",
                    ocrText: historyAnalysis.ocrText || "",
                    imageDataUrl: historyAnalysis.imageDataUrl || "",
                }
                : {
                    type: "text",
                    content: historyAnalysis.inputText || "",
                }
        );

        setResult(historyAnalysis.result || null);
    }, [location.state]);

    function handleImageChange(e) {
        const file = e.target.files[0];
        if (!file) return;

        setImageFile(file);

        const reader = new FileReader();
        reader.onloadend = () => {
            setImageDataUrl(reader.result || "");
        };
        reader.readAsDataURL(file);
    }

    function handleTextareaKey(e) {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (!loading && canSubmit) {
                handleAnalyze();
            }
        }
    }

    async function handleAnalyze() {
        if (mode === 'text' && !inputText.trim()) return;
        if (mode === 'image' && !imageFile) return;

        const currentMessage =
            mode === 'text'
                ? { type: 'text', content: inputText.trim() }
                : {
                    type: 'image',
                    content: imageFile?.name || "failas",
                    extraText: inputText.trim(),
                    ocrText: "",
                    imageDataUrl,
                };

        setSubmittedMessage(currentMessage);
        setLoading(true);
        setResult(null);

        try {
            const token = localStorage.getItem("token");

            let res;

            if (mode === "text") {
                const headers = {
                    "Content-Type": "application/json",
                };

                if (token) {
                    headers["Authorization"] = `Bearer ${token}`;
                }

                res = await fetch("/analyzeText", {
                    method: "POST",
                    headers,
                    body: JSON.stringify({
                        text: inputText.trim(),
                        inputText: inputText.trim(),
                        modelVersion,
                        inputMode: "text",
                        ocrText: "",
                        imageFileName: "",
                        imageDataUrl: "",
                    }),
                });
            } else {
                const formData = new FormData();
                formData.append("image", imageFile);
                formData.append("inputText", inputText.trim());
                formData.append("modelVersion", modelVersion);

                res = await fetch("/analyzeImage", {
                    method: "POST",
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                    body: formData,
                });
            }

            const rawText = await res.text();

            try {
                const data = JSON.parse(rawText);

                if (!res.ok || data.error) {
                    setResult({ error: data.error || `Server error: ${res.status}` });
                } else {
                    if (currentMessage.type === "image") {
                        setSubmittedMessage({
                            ...currentMessage,
                            ocrText: data.ocrText || "",
                        });
                    }
                    setResult(data);
                    window.dispatchEvent(new Event("analysis-created"));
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

    function startNewAnalysis() {
        setResult(null);
        setSubmittedMessage(null);
        setInputText('');
        setImageFile(null);
        setImageDataUrl('');
        setMode('text');
        setModelVersion('current');
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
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

    function petTypeLabel(type) {
        if (type === "suo") return "šuo";
        if (type === "kate") return "katė";
        return type || "augintinis";
    }

    function formatOcrPreview(text) {
        return String(text || "")
            .replace(/\r\n/g, "\n")
            .replace(/\n+/g, " ")
            .replace(/\s{2,}/g, " ")
            .trim();
    }

    const allergenCheck = result?.allergen_check;
    const showAllergenBlock =
        allergenCheck?.checked &&
        Array.isArray(allergenCheck?.pets) &&
        allergenCheck.pets.length > 0;

    const canSubmit = mode === 'text' ? !!inputText.trim() : !!imageFile;

    return (
        <main className="aiChatPage">
            <div className="aiChatShell">

                <section className="aiChatMessages">
                    {!result && !loading && !submittedMessage && (
                        <div className="aiChatWelcome">
                            <h1>Produkto analizė</h1>
                            <p>
                                Pasirinkite įvesties tipą, įrašykite tekstą arba įkelkite nuotrauką
                                ir paspauskite „Analizuoti“.
                            </p>
                        </div>
                    )}

                    {submittedMessage && (
                        <div className="aiMessage aiMessageUser">
                            <div className={submittedMessage.type === 'image' ? "aiMessageBubble aiMessageBubbleImage" : "aiMessageBubble"}>
                                {submittedMessage.type === 'text' ? (
                                    submittedMessage.content
                                ) : (
                                    <>
                                        {submittedMessage.imageDataUrl && (
                                            <img
                                                src={submittedMessage.imageDataUrl}
                                                alt="Įkelta produkto nuotrauka"
                                                style={{
                                                    width: "100%",
                                                    maxWidth: "100%",
                                                    borderRadius: 14,
                                                    display: "block",
                                                    marginBottom: submittedMessage.extraText || submittedMessage.ocrText ? 12 : 0,
                                                }}
                                            />
                                        )}

                                        {submittedMessage.extraText && (
                                            <div>{submittedMessage.extraText}</div>
                                        )}

                                        {submittedMessage.ocrText && (
                                            <div className="aiExtractedTextCard">
                                                <div className="aiExtractedTextLabel">Atpažintas tekstas iš nuotraukos</div>
                                                <div className="aiExtractedTextValue">{formatOcrPreview(submittedMessage.ocrText)}</div>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    )}

                    {loading && submittedMessage && (
                        <div className="aiMessage aiMessageAssistant">
                            <div className="aiMessageBubble">
                                Analizuojama...
                            </div>
                        </div>
                    )}

                    {result && !hasAnalysisError && (
                        <div className="aiMessage aiMessageAssistant">
                            <div className="aiMessageBubble aiAnalysisBubble">
                                <div className="aiAnalysisHeader">
                                    <div className="aiAnalysisScore">
                                        {typeof result.rating === "number" ? result.rating : "—"}
                                        <span>/10</span>
                                    </div>
                                </div>

                                <div className="aiAnalysisContent">
                                    {result.summary && (
                                        <div className="aiAnalysisSection">
                                            <h3>Santrauka</h3>
                                            <p>{result.summary}</p>
                                        </div>
                                    )}

                                    {result.confidence && (
                                        <div className="aiAnalysisSection">
                                            <h3>Pasitikėjimas</h3>
                                            <p>{ltConfidence(result.confidence)}</p>
                                        </div>
                                    )}

                                    {Array.isArray(result.claims) && result.claims.length > 0 && (
                                        <div className="aiAnalysisSection">
                                            <h3>Rizikingi teiginiai</h3>
                                            <ul>
                                                {result.claims.map((c, idx) => (
                                                    <li key={idx}>
                                                        <strong>{riskIcon(c.risk_level)} {c.text}</strong>
                                                        {c.category ? ` (${c.category})` : ""}
                                                        {Array.isArray(c.reasons) && c.reasons.length > 0 && (
                                                            <ul>
                                                                {c.reasons.map((r, i) => (
                                                                    <li key={i}>{r}</li>
                                                                ))}
                                                            </ul>
                                                        )}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {Array.isArray(result.missing_info) && result.missing_info.length > 0 && (
                                        <div className="aiAnalysisSection">
                                            <h3>Ko trūksta aiškesniam įvertinimui</h3>
                                            <ul>
                                                {result.missing_info.map((m, idx) => (
                                                    <li key={idx}>{m}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {Array.isArray(result.errors) && result.errors.length > 0 && (
                                        <div className="aiAnalysisSection">
                                            <h3>Pastebėti neatitikimai</h3>
                                            <ul>
                                                {result.errors.map((e, idx) => (
                                                    <li key={idx}>{e}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {showAllergenBlock && (
                                        <div className="aiAnalysisSection">
                                            <h3>Alergenų patikra pagal jūsų augintinį</h3>
                                            <ul>
                                                {allergenCheck.pets.map((pet, idx) => (
                                                    <li key={idx}>
                                                        <strong>{pet.name} ({petTypeLabel(pet.type)})</strong>
                                                        {Array.isArray(pet.matched_allergens) && pet.matched_allergens.length > 0 ? (
                                                            <p>Rasti galimi alergenai: {pet.matched_allergens.join(", ")}</p>
                                                        ) : (
                                                            <p>Nurodytų alergenų šioje sudėtyje nerasta.</p>
                                                        )}
                                                        {Array.isArray(pet.warnings) && pet.warnings.length > 0 && (
                                                            <ul>
                                                                {pet.warnings.map((warning, warningIdx) => (
                                                                    <li key={warningIdx}>{warning}</li>
                                                                ))}
                                                            </ul>
                                                        )}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    className="newAnalysisBtn"
                                    onClick={startNewAnalysis}
                                >
                                    Nauja analizė
                                </button>
                            </div>
                        </div>
                    )}

                    {result && hasAnalysisError && (
                        <div className="aiMessage aiMessageAssistant">
                            <div className="aiMessageBubble aiErrorBubble">
                                <strong>Klaida:</strong>{" "}
                                {result.error || result.summary || "Analizės metu įvyko klaida."}
                                <button
                                    type="button"
                                    className="newAnalysisBtn"
                                    onClick={startNewAnalysis}
                                >
                                    Nauja analizė
                                </button>
                            </div>
                        </div>
                    )}
                </section>

                {!submittedMessage && !loading && !result && (
                    <section className="aiChatComposerWrap">
                        <div className="aiChatComposer">
                            <div className="aiComposerMain">
                <textarea
                    className="aiChatTextarea"
                    placeholder={
                        mode === 'text'
                            ? "Įrašykite produkto sudėtį..."
                            : imageFile
                                ? `Pasirinkta nuotrauka: ${imageFile.name}. Jei norite, pridėkite papildomą tekstą...`
                                : "Pasirinkite nuotrauką naudodami + mygtuką ir, jei reikia, pridėkite papildomą tekstą..."
                    }
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={handleTextareaKey}
                    rows={3}
                />

                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={handleImageChange}
                                    style={{ display: 'none' }}
                                />
                            </div>

                            <div className="aiComposerFooter">
                                <div className="aiComposerLeft">
                                    <select
                                        className="aiMiniSelect"
                                        value={mode}
                                        onChange={(e) => {
                                            const newMode = e.target.value;
                                            setMode(newMode);
                                            setInputText('');
                                            setImageFile(null);
                                            if (fileInputRef.current) {
                                                fileInputRef.current.value = '';
                                            }
                                        }}
                                    >
                                        <option value="text">Tekstas</option>
                                        <option value="image">Nuotrauka</option>
                                    </select>

                                    {mode === 'image' && (
                                        <button
                                            type="button"
                                            className="aiAddImageBtn aiAddImageInline"
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            +
                                        </button>
                                    )}
                                </div>

                                <div className="aiComposerRight">
                                    <select
                                        className="aiMiniSelect"
                                        value={modelVersion}
                                        onChange={(e) => setModelVersion(e.target.value)}
                                    >
                                        <option value="v1">v1</option>
                                    </select>

                                    <button
                                        type="button"
                                        className="aiAnalyzeBtn"
                                        onClick={handleAnalyze}
                                        disabled={loading || !canSubmit}
                                    >
                                        {loading ? "..." : "Analizuoti"}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </section>
                )}
            </div>
        </main>
    );
}
