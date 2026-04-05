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
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState("");
    const [submittedMessage, setSubmittedMessage] = useState(null);
    const [activeHighlight, setActiveHighlight] = useState(null);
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
        setDetailLoading(false);
        setDetailError("");
        setActiveHighlight(null);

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
        setDetailLoading(false);
        setDetailError("");
        setResult(null);
        setActiveHighlight(null);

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
                        detailLevel: "brief",
                        existingClaims: [],
                        saveAnalysis: true,
                    }),
                });
            } else {
                const formData = new FormData();
                formData.append("image", imageFile);
                formData.append("inputText", inputText.trim());
                formData.append("modelVersion", modelVersion);
                formData.append("detailLevel", "brief");
                formData.append("existingClaims", JSON.stringify([]));
                formData.append("saveAnalysis", "true");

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
        setDetailLoading(false);
        setDetailError("");
        setActiveHighlight(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    }

    function buildDetailedAnalysisPayload() {
        if (!submittedMessage) {
            return null;
        }

        const existingClaims = Array.isArray(result?.claims) ? result.claims : [];

        if (submittedMessage.type === "image") {
            const ocrText = submittedMessage.ocrText || "";
            const extraText = submittedMessage.extraText || "";

            return {
                text: [ocrText, extraText].filter(Boolean).join("\n\n"),
                inputText: extraText,
                inputMode: "image",
                ocrText,
                imageFileName: submittedMessage.content || "",
                imageDataUrl: "",
                detailLevel: "full",
                existingClaims,
                saveAnalysis: false,
            };
        }

        return {
            text: submittedMessage.content || "",
            inputText: submittedMessage.content || "",
            inputMode: "text",
            ocrText: "",
            imageFileName: "",
            imageDataUrl: "",
            detailLevel: "full",
            existingClaims,
            saveAnalysis: false,
        };
    }

    async function handleGenerateDetailedAnalysis() {
        if (!result || loading || detailLoading) return;

        const payload = buildDetailedAnalysisPayload();
        if (!payload?.text?.trim()) return;

        setDetailLoading(true);
        setDetailError("");
        setActiveHighlight(null);

        try {
            const token = localStorage.getItem("token");
            const headers = {
                "Content-Type": "application/json",
            };

            if (token) {
                headers["Authorization"] = `Bearer ${token}`;
            }

            const res = await fetch("/analyzeText", {
                method: "POST",
                headers,
                body: JSON.stringify(payload),
            });

            const rawText = await res.text();
            const data = JSON.parse(rawText);

            if (!res.ok || data.error) {
                setDetailError(data.error || `Server error: ${res.status}`);
                return;
            }

            setResult(data);
        } catch (error) {
            console.error("Detailed analysis fetch error:", error);
            setDetailError("Nepavyko sugeneruoti išsamesnės analizės.");
        } finally {
            setDetailLoading(false);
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

    function escapeRegExp(value) {
        return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function buildAliases(label, kind = "claim") {
        const rawLabel = String(label || "").trim();
        if (!rawLabel) {
            return [];
        }

        const aliases = new Set([rawLabel]);

        rawLabel
            .split(/[()&]/)
            .map((part) => part.trim())
            .filter((part) => part.length >= 3)
            .forEach((part) => aliases.add(part));

        rawLabel
            .split(/[;,/]| - /)
            .map((part) => part.trim())
            .filter((part) => part.length >= 3)
            .forEach((part) => aliases.add(part));

        if (kind === "claim") {
            const tokens = rawLabel.match(/[A-Za-z0-9%]+/g) || [];

            for (let size = Math.min(tokens.length, 4); size >= 2; size -= 1) {
                const prefix = tokens.slice(0, size).join(" ").trim();
                const suffix = tokens.slice(tokens.length - size).join(" ").trim();

                if (prefix.length >= 6) {
                    aliases.add(prefix);
                }

                if (suffix.length >= 6) {
                    aliases.add(suffix);
                }
            }
        }

        return Array.from(aliases)
            .filter((alias) => kind !== "claim" || (alias.match(/[A-Za-z0-9%]+/g) || []).length >= 2 || alias === rawLabel)
            .sort((left, right) => right.length - left.length);
    }

    function buildHighlightItems() {
        const items = [];

        if (Array.isArray(result?.claims)) {
            result.claims.forEach((claim, index) => {
                const label = String(claim?.text || "").trim();
                if (!label) return;

                items.push({
                    id: `claim-${index}-${label.toLowerCase()}`,
                    kind: "claim",
                    label,
                    aliases: buildAliases(label, "claim"),
                    riskLevel: claim.risk_level || "low",
                    category: claim.category || "",
                    reasons: Array.isArray(claim.reasons) ? claim.reasons.filter(Boolean) : [],
                });
            });
        }

        const allergenGroups = new Map();
        const pets = Array.isArray(result?.allergen_check?.pets) ? result.allergen_check.pets : [];

        pets.forEach((pet, petIndex) => {
            const matchedAllergens = Array.isArray(pet?.matched_allergens) ? pet.matched_allergens : [];

            matchedAllergens.forEach((allergen) => {
                const label = String(allergen || "").trim();
                if (!label) return;

                const key = label.toLowerCase();
                if (!allergenGroups.has(key)) {
                    allergenGroups.set(key, {
                        id: `allergen-${key}`,
                        kind: "allergen",
                        label,
                        aliases: buildAliases(label, "allergen"),
                        pets: [],
                    });
                }

                allergenGroups.get(key).pets.push({
                    id: `${pet?.name || "pet"}-${petIndex}`,
                    name: pet?.name || "Augintinis",
                    type: pet?.type || "",
                    warnings: Array.isArray(pet?.warnings) ? pet.warnings.filter(Boolean) : [],
                });
            });
        });

        return [...items, ...Array.from(allergenGroups.values())];
    }

    function getAnnotationKind(items) {
        const kinds = new Set((Array.isArray(items) ? items : []).map((item) => item.kind));
        if (kinds.has("claim") && kinds.has("allergen")) {
            return "combined";
        }
        if (kinds.has("claim")) {
            return "claim";
        }
        if (kinds.has("allergen")) {
            return "allergen";
        }
        return "plain";
    }

    function buildAnnotationFromMatches(matches, sourceKey) {
        const uniqueItems = [];
        const seenItemIds = new Set();

        matches.forEach((match) => {
            if (!seenItemIds.has(match.item.id)) {
                seenItemIds.add(match.item.id);
                uniqueItems.push(match.item);
            }
        });

        const longestMatch = [...matches].sort((left, right) =>
            right.length - left.length ||
            left.start - right.start
        )[0];

        return {
            id: `${sourceKey}-${longestMatch.start}-${longestMatch.end}-${uniqueItems.map((item) => item.id).join("-")}`,
            start: longestMatch.start,
            end: longestMatch.end,
            text: longestMatch.text,
            kind: getAnnotationKind(uniqueItems),
            items: uniqueItems,
        };
    }

    function buildHighlightedSegments(text, items, sourceKey) {
        const source = String(text || "");
        if (!source) return [];
        if (!Array.isArray(items) || items.length === 0) {
            return [{ text: source, annotation: null }];
        }

        const matches = [];

        items.forEach((item, itemIndex) => {
            const aliases = Array.isArray(item?.aliases) && item.aliases.length > 0
                ? item.aliases
                : [String(item?.label || "").trim()].filter(Boolean);

            aliases.forEach((alias) => {
                const regex = new RegExp(escapeRegExp(alias), "gi");
                let match = regex.exec(source);

                while (match) {
                    matches.push({
                        start: match.index,
                        end: match.index + match[0].length,
                        text: source.slice(match.index, match.index + match[0].length),
                        item,
                        length: match[0].length,
                        itemIndex,
                    });

                    if (regex.lastIndex === match.index) {
                        regex.lastIndex += 1;
                    }

                    match = regex.exec(source);
                }
            });
        });

        matches.sort((left, right) =>
            left.start - right.start ||
            right.end - left.end ||
            left.itemIndex - right.itemIndex
        );

        const annotations = [];
        let cluster = [];
        let clusterEnd = -1;

        matches.forEach((match) => {
            if (cluster.length === 0 || match.start < clusterEnd) {
                cluster.push(match);
                clusterEnd = Math.max(clusterEnd, match.end);
                return;
            }

            annotations.push(buildAnnotationFromMatches(cluster, sourceKey));
            cluster = [match];
            clusterEnd = match.end;
        });

        if (cluster.length > 0) {
            annotations.push(buildAnnotationFromMatches(cluster, sourceKey));
        }

        const segments = [];
        let cursor = 0;

        annotations.forEach((annotation) => {
            if (cursor < annotation.start) {
                segments.push({
                    text: source.slice(cursor, annotation.start),
                    annotation: null,
                });
            }

            segments.push({
                text: source.slice(annotation.start, annotation.end),
                annotation,
            });

            cursor = annotation.end;
        });

        if (cursor < source.length) {
            segments.push({
                text: source.slice(cursor),
                annotation: null,
            });
        }

        return segments;
    }

    function toggleHighlight(annotation) {
        setActiveHighlight((current) => (current?.id === annotation.id ? null : annotation));
    }

    function renderHighlightedText(text, items, sourceKey) {
        const segments = buildHighlightedSegments(text, items, sourceKey);

        return segments.map((segment, index) => {
            if (!segment.annotation) {
                return <span key={`text-${index}`}>{segment.text}</span>;
            }

            const annotation = segment.annotation;
            const isActive = activeHighlight?.id === annotation.id;
            const classSuffix =
                annotation.kind === "combined"
                    ? "Combined"
                    : annotation.kind === "claim"
                        ? "Claim"
                        : "Allergen";

            return (
                <button
                    key={`${annotation.id}-${index}`}
                    type="button"
                    className={`aiHighlightedTextButton aiHighlightedTextButton${classSuffix}${isActive ? " active" : ""}`}
                    onClick={() => toggleHighlight(annotation)}
                    title={
                        annotation.kind === "combined"
                            ? "Rodyti teiginio ir alergeno paaiškinimą"
                            : annotation.kind === "claim"
                                ? "Rodyti teiginio paaiškinimą"
                                : "Rodyti alergeno paaiškinimą"
                    }
                >
                    {segment.text}
                </button>
            );
        });
    }

    const allergenCheck = result?.allergen_check;
    const showAllergenBlock =
        allergenCheck?.checked &&
        Array.isArray(allergenCheck?.pets) &&
        allergenCheck.pets.length > 0;

    const highlightItems = buildHighlightItems();
    const activeClaimItems = Array.isArray(activeHighlight?.items)
        ? activeHighlight.items.filter((item) => item.kind === "claim")
        : [];
    const activeAllergenItems = Array.isArray(activeHighlight?.items)
        ? activeHighlight.items.filter((item) => item.kind === "allergen")
        : [];
    const detailLevel = result?.detail_level || "brief";
    const isDetailedAnalysis = detailLevel === "full";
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
                                    <div className="aiUserTextBlock">
                                        {renderHighlightedText(submittedMessage.content, highlightItems, "input-text")}
                                    </div>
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
                                            <div className="aiUserTextBlock">
                                                {renderHighlightedText(submittedMessage.extraText, highlightItems, "extra-text")}
                                            </div>
                                        )}

                                        {submittedMessage.ocrText && (
                                            <div className="aiExtractedTextCard">
                                                <div className="aiExtractedTextLabel">Atpažintas tekstas iš nuotraukos</div>
                                                <div className="aiExtractedTextValue">
                                                    {renderHighlightedText(formatOcrPreview(submittedMessage.ocrText), highlightItems, "ocr-text")}
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}

                                {activeHighlight && (
                                    <div className="aiHighlightExplanationCard">
                                        <div className="aiHighlightExplanationHeader">
                                            <div className="aiHighlightExplanationEyebrow">
                                                {activeHighlight.kind === "combined"
                                                    ? "Pažymėtas teiginys ir alergenas"
                                                    : activeHighlight.kind === "claim"
                                                        ? "Pažymėtas teiginys"
                                                        : "Pažymėtas alergenas"}
                                            </div>
                                            <strong>{activeHighlight.text}</strong>
                                        </div>

                                        {activeClaimItems.length > 0 && (
                                            <>
                                                <div className="aiHighlightExplanationSectionTitle">Teiginio paaiškinimas</div>
                                                <div className="aiHighlightExplanationClaims">
                                                    {activeClaimItems.map((claim) => (
                                                        <div key={claim.id} className="aiHighlightExplanationClaim">
                                                            <p className="aiHighlightExplanationMeta">
                                                                <strong>{claim.label}</strong>
                                                            </p>
                                                            <p className="aiHighlightExplanationMeta">
                                                                {riskIcon(claim.riskLevel)} Rizika: {claim.riskLevel}
                                                                {claim.category ? ` • ${claim.category}` : ""}
                                                            </p>
                                                            {Array.isArray(claim.reasons) && claim.reasons.length > 0 && (
                                                                <ul className="aiHighlightExplanationList">
                                                                    {claim.reasons.map((reason, index) => (
                                                                        <li key={index}>{reason}</li>
                                                                    ))}
                                                                </ul>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        )}

                                        {activeAllergenItems.length > 0 && (
                                            <div className="aiHighlightExplanationPets">
                                                <div className="aiHighlightExplanationSectionTitle">Alergeno paaiškinimas</div>
                                                {activeAllergenItems.map((allergen) => (
                                                    <div key={allergen.id} className="aiHighlightExplanationAllergen">
                                                        <p className="aiHighlightExplanationMeta">
                                                            <strong>{allergen.label}</strong>
                                                        </p>
                                                        {allergen.pets.map((pet) => (
                                                            <div key={pet.id} className="aiHighlightExplanationPet">
                                                                <p className="aiHighlightExplanationMeta">
                                                                    {pet.name} ({petTypeLabel(pet.type)})
                                                                </p>
                                                                <ul className="aiHighlightExplanationList">
                                                                    <li>Šis ingredientas sutampa su nurodytu alergenu.</li>
                                                                    {pet.warnings.map((warning, index) => (
                                                                        <li key={index}>{warning}</li>
                                                                    ))}
                                                                </ul>
                                                            </div>
                                                        ))}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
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

                                    {isDetailedAnalysis && Array.isArray(result.missing_info) && result.missing_info.length > 0 && (
                                        <div className="aiAnalysisSection">
                                            <h3>Ko trūksta aiškesniam įvertinimui</h3>
                                            <ul>
                                                {result.missing_info.map((m, idx) => (
                                                    <li key={idx}>{m}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {isDetailedAnalysis && Array.isArray(result.errors) && result.errors.length > 0 && (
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
                                                        ) : Array.isArray(pet.warnings) && pet.warnings.length > 0 ? (
                                                            <p>Aiškūs sutampantys alergenai nerasti, bet aptiktos su sudėtimi susijusios rizikos.</p>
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

                                {!isDetailedAnalysis && (
                                    <button
                                        type="button"
                                        className="secondaryAnalysisBtn"
                                        onClick={handleGenerateDetailedAnalysis}
                                        disabled={detailLoading}
                                    >
                                        {detailLoading ? "Generuojama..." : "Sugeneruoti išsamesnę analizę"}
                                    </button>
                                )}

                                {detailError && (
                                    <p className="aiDetailErrorText">{detailError}</p>
                                )}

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
