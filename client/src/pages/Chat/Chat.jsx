import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { apiFetch } from "../../services/api";
import cat1Avatar from "../../assets/cat1.jpg";
import cat2Avatar from "../../assets/cat2.jpg";
import cat3Avatar from "../../assets/cat3.jpg";
import cat4Avatar from "../../assets/cat4.jpg";
import cat5Avatar from "../../assets/cat5.jpg";
import dog1Avatar from "../../assets/dog1.jpg";
import dog2Avatar from "../../assets/dog2.jpg";
import dog3Avatar from "../../assets/dog3.jpg";
import dog4Avatar from "../../assets/dog4.jpg";
import dog5Avatar from "../../assets/dog5.jpg";
import "../../styles/App.css";

const SHOW_INLINE_HIGHLIGHT_CARD = false;

function getAvatarTierFromRating(value) {
    const rating = Number(value);
    if (!Number.isFinite(rating)) {
        return 3;
    }

    const clamped = Math.min(10, Math.max(1, rating));
    if (clamped <= 2) return 1;
    if (clamped <= 4) return 2;
    if (clamped <= 6) return 3;
    if (clamped <= 8) return 4;
    return 5;
}

function getAssistantAvatarByRating(isCat, rating) {
    const tier = getAvatarTierFromRating(rating);

    if (isCat) {
        if (tier === 1) return cat1Avatar;
        if (tier === 2) return cat2Avatar;
        if (tier === 3) return cat3Avatar;
        if (tier === 4) return cat4Avatar;
        return cat5Avatar;
    }

    if (tier === 1) return dog1Avatar;
    if (tier === 2) return dog2Avatar;
    if (tier === 3) return dog3Avatar;
    if (tier === 4) return dog4Avatar;
    return dog5Avatar;
}

function getStoredUser() {
    if (typeof window === "undefined") {
        return null;
    }

    try {
        return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
        return null;
    }
}

function normalizePetType(value) {
    return String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z]/g, "");
}

function getPetAssessmentKey(name, type) {
    return `${String(name || "").trim().toLowerCase()}::${normalizePetType(type)}`;
}

function normalizeAnalysisScore(value) {
    const score = Number(value);
    if (!Number.isFinite(score)) {
        return null;
    }

    return Math.min(10, Math.max(1, Math.round(score)));
}

function buildDetailedScoreBaseline(analysis) {
    if (!analysis) {
        return null;
    }

    return {
        rating: normalizeAnalysisScore(analysis.rating),
        pet_assessments: Array.isArray(analysis.pet_assessments)
            ? analysis.pet_assessments.map((assessment) => ({
                name: String(assessment?.name || "").trim(),
                type: String(assessment?.type || "").trim(),
                compatibility_score: normalizeAnalysisScore(assessment?.compatibility_score),
            }))
            : [],
        allergen_check: {
            pets: Array.isArray(analysis.allergen_check?.pets)
                ? analysis.allergen_check.pets.map((pet) => ({
                    name: String(pet?.name || "").trim(),
                    type: String(pet?.type || "").trim(),
                    compatibility_score: normalizeAnalysisScore(pet?.compatibility_score),
                }))
                : [],
        },
    };
}

function applyDetailedScoreBaseline(analysis, baseline) {
    if (!analysis || !baseline) {
        return analysis;
    }

    const assessmentScores = Array.isArray(baseline.pet_assessments) ? baseline.pet_assessments : [];
    const allergenScores = Array.isArray(baseline.allergen_check?.pets) ? baseline.allergen_check.pets : [];
    const scoreLookup = new Map(
        [...assessmentScores, ...allergenScores]
            .map((item) => [getPetAssessmentKey(item?.name, item?.type), normalizeAnalysisScore(item?.compatibility_score)])
            .filter(([, score]) => score !== null)
    );

    function resolvePetScore(item, index) {
        const keyedScore = scoreLookup.get(getPetAssessmentKey(item?.name, item?.type));
        if (keyedScore !== undefined) {
            return keyedScore;
        }

        return normalizeAnalysisScore(assessmentScores[index]?.compatibility_score)
            ?? normalizeAnalysisScore(allergenScores[index]?.compatibility_score)
            ?? normalizeAnalysisScore(item?.compatibility_score);
    }

    const nextAnalysis = {
        ...analysis,
        rating: baseline.rating ?? analysis.rating,
    };

    if (Array.isArray(analysis.pet_assessments)) {
        nextAnalysis.pet_assessments = analysis.pet_assessments.map((assessment, index) => ({
            ...assessment,
            compatibility_score: resolvePetScore(assessment, index),
        }));
    }

    if (Array.isArray(analysis.allergen_check?.pets)) {
        nextAnalysis.allergen_check = {
            ...analysis.allergen_check,
            pets: analysis.allergen_check.pets.map((pet, index) => ({
                ...pet,
                compatibility_score: resolvePetScore(pet, index),
            })),
        };
    }

    return nextAnalysis;
}

function getHistorySavedProduct(historyAnalysis) {
    if (!historyAnalysis) {
        return null;
    }

    const savedProduct = historyAnalysis.savedProduct;
    if (!savedProduct || typeof savedProduct !== "object") {
        return null;
    }

    const name = String(savedProduct.name || "").trim();
    if (!name) {
        return null;
    }

    const rating = Number(savedProduct.rating);

    return {
        name,
        components: Array.isArray(savedProduct.components)
            ? savedProduct.components.map((component) => String(component || "").trim()).filter(Boolean)
            : [],
        rating: savedProduct.rating !== null && typeof savedProduct.rating !== "undefined" && Number.isFinite(rating)
            ? rating
            : null,
        ratingReason: String(savedProduct.ratingReason || "").trim(),
        petScope: String(savedProduct.petScope || historyAnalysis.petScope || "all").trim().toLowerCase(),
        selectedPetIndexes: Array.isArray(savedProduct.selectedPetIndexes)
            ? savedProduct.selectedPetIndexes.map((index) => String(index))
            : [],
        savedAt: savedProduct.savedAt || null,
    };
}

function getDefaultSelectedPetIndexes(pets) {
    return Array.isArray(pets) ? pets.map((_, index) => String(index)) : [];
}

function normalizeSelectedPetIndexes(selectedIndexes, petsLength) {
    const validIndexes = new Set(
        Array.from({ length: petsLength }, (_, index) => String(index))
    );

    return Array.from(new Set(
        (Array.isArray(selectedIndexes) ? selectedIndexes : [])
            .map((value) => String(value))
            .filter((value) => validIndexes.has(value))
    ));
}

function getRequestedPetScope(selectedIndexes, petsLength) {
    const normalizedIndexes = normalizeSelectedPetIndexes(selectedIndexes, petsLength);

    if (normalizedIndexes.length === 0) {
        return "none";
    }

    if (normalizedIndexes.length === petsLength) {
        return "all";
    }

    return "custom";
}

const CHAT_HISTORY_ANALYSIS_STORAGE_KEY = "chatHistoryAnalysis";
const CHAT_PRODUCT_DRAFT_STORAGE_KEY = "chatProductDraft";
const CHAT_HISTORY_SELECTED_EVENT = "history-analysis-selected";
const COLLAPSIBLE_TEXT_LIMIT = 700;
const MAX_ANALYSIS_TEXT_LENGTH = 20000;
const PRODUCT_COMPONENT_PREVIEW_COUNT = 6;

function cloneHistoryAnalysisWithSavedProduct(historyAnalysis, savedProduct) {
    if (!historyAnalysis || !savedProduct) {
        return historyAnalysis || null;
    }

    return {
        ...historyAnalysis,
        savedProduct: {
            ...savedProduct,
        },
    };
}

function normalizeShortTitle(value) {
    let title = String(value || "").trim().replace(/\.{3,}$/g, "").trim();

    while (/\b(ir|su|bei|and|with)$/i.test(title) && title.split(/\s+/).length > 1) {
        title = title.split(/\s+/).slice(0, -1).join(" ");
    }

    if ((title.match(/\(/g) || []).length > (title.match(/\)/g) || []).length) {
        title = title.replace(/\s*\([^()]*$/g, "").trim();
    }

    return title.replace(/\s+[,;/(-]*$/g, "").trim();
}

function getProductDraftStorageKey(analysisId) {
    const id = String(analysisId || "").trim();
    return id ? `${CHAT_PRODUCT_DRAFT_STORAGE_KEY}:${id}` : CHAT_PRODUCT_DRAFT_STORAGE_KEY;
}

function getAnalysisComponents(analysis) {
    return Array.isArray(analysis?.components)
        ? analysis.components.map((component) => String(component || "").trim()).filter(Boolean)
        : [];
}

function getProductComponentsForSave(analysis, savedProduct, historyAnalysis) {
    const values = [
        ...getAnalysisComponents(analysis),
        ...(Array.isArray(savedProduct?.components) ? savedProduct.components : []),
        ...(Array.isArray(historyAnalysis?.savedProduct?.components) ? historyAnalysis.savedProduct.components : []),
    ];

    return Array.from(new Set(
        values.map((component) => String(component || "").trim()).filter(Boolean)
    ));
}

export default function Chat() {
    const [storedUser, setStoredUser] = useState(() => getStoredUser());
    const [inputText, setInputText] = useState('');
    const [imageFiles, setImageFiles] = useState([]);
    const [imageDataUrls, setImageDataUrls] = useState([]);
    const [result, setResult] = useState(null);
    const [highlightBaseline, setHighlightBaseline] = useState(null);
    const [loading, setLoading] = useState(false);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState("");
    const [submittedMessage, setSubmittedMessage] = useState(null);
    const [activeHighlight, setActiveHighlight] = useState(null);
    const [expandedTextBlocks, setExpandedTextBlocks] = useState({});
    const [previewImageUrl, setPreviewImageUrl] = useState("");
    const [currentAnalysisId, setCurrentAnalysisId] = useState("");
    const [savedProduct, setSavedProduct] = useState(null);
    const [currentHistoryAnalysis, setCurrentHistoryAnalysis] = useState(null);
    const [selectedPetIndexes, setSelectedPetIndexes] = useState(() => getDefaultSelectedPetIndexes(getStoredUser()?.pets));
    const [isPetPickerOpen, setIsPetPickerOpen] = useState(false);
    const [productDraft, setProductDraft] = useState({
        name: "",
        rating: "",
        ratingReason: "",
        selectedPetIndexes: [],
    });
    const [productSaveMessage, setProductSaveMessage] = useState("");
    const [savingProduct, setSavingProduct] = useState(false);
    const [isProductSaveModalOpen, setIsProductSaveModalOpen] = useState(false);
    const [areProductComponentsExpanded, setAreProductComponentsExpanded] = useState(false);
    const [isMobileHighlightMode, setIsMobileHighlightMode] = useState(
        typeof window !== "undefined" ? window.innerWidth <= 768 : false
    );
    const fileInputRef = useRef(null);
    const cameraInputRef = useRef(null);
    const floatingHighlightCardRef = useRef(null);
    const petPickerRef = useRef(null);
    const location = useLocation();
    const navigate = useNavigate();

    function applyHistoryAnalysis(historyAnalysis) {
        if (!historyAnalysis) {
            return;
        }

        const historySavedProduct = getHistorySavedProduct(historyAnalysis);

        setLoading(false);
        setImageFiles([]);
        setImageDataUrls([]);
        const historyUrls = Array.isArray(historyAnalysis.imageDataUrl)
            ? historyAnalysis.imageDataUrl
            : (historyAnalysis.imageDataUrl ? [historyAnalysis.imageDataUrl] : []);
        setInputText('');
        setDetailLoading(false);
        setDetailError("");
        setActiveHighlight(null);
        setExpandedTextBlocks({});
        setHighlightBaseline(historyAnalysis.result || null);
        setPreviewImageUrl("");
        setIsPetPickerOpen(false);
        setCurrentAnalysisId(String(historyAnalysis._id || historyAnalysis.id || ""));
        setCurrentHistoryAnalysis(historyAnalysis);
        setSavedProduct(historySavedProduct);
        setSelectedPetIndexes(resolveHistorySelectedPetIndexes(historyAnalysis));

        setSubmittedMessage(
            historyAnalysis.inputMode === "image"
                ? {
                    type: "image",
                    content: Array.isArray(historyAnalysis.imageFileName)
                        ? `${historyAnalysis.imageFileName.length} nuotraukos`
                        : (historyAnalysis.imageFileName || "failas"),
                    extraText: historyAnalysis.inputText || "",
                    ocrText: historyAnalysis.ocrText || "",
                    imageDataUrls: historyUrls,
                }
                : {
                    type: "text",
                    content: historyAnalysis.inputText || "",
                }
        );

        setResult(historyAnalysis.result || null);

        // Try to restore product draft name from sessionStorage, otherwise use saved product or result title
        let productDraftName = historySavedProduct?.name
            || normalizeShortTitle(historyAnalysis.fullTitle)
            || normalizeShortTitle(historyAnalysis.result?.title)
            || normalizeShortTitle(historyAnalysis.title);
        if (typeof window !== "undefined") {
            try {
                const draftKey = getProductDraftStorageKey(historyAnalysis._id || historyAnalysis.id);
                const storedProductDraft = sessionStorage.getItem(draftKey);
                if (storedProductDraft) {
                    const parsed = JSON.parse(storedProductDraft);
                    if (parsed?.name) {
                        productDraftName = parsed.name;
                    }
                }
            } catch {
                // ignore
            }
        }

        setProductDraft({
            name: productDraftName,
            rating: historySavedProduct?.rating ? String(historySavedProduct.rating) : "",
            ratingReason: historySavedProduct?.ratingReason || "",
            selectedPetIndexes: historySavedProduct?.selectedPetIndexes || [],
        });

        if (typeof window !== "undefined") {
            try {
                const draftKey = getProductDraftStorageKey(historyAnalysis._id || historyAnalysis.id);
                sessionStorage.setItem(
                    draftKey,
                    JSON.stringify({ name: productDraftName })
                );
            } catch {
                // ignore
            }
        }
        setProductSaveMessage(historySavedProduct?.name ? "Produktas išsaugotas šiam augintiniui." : "");

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
        if (cameraInputRef.current) {
            cameraInputRef.current.value = "";
        }
    }

    const hasAnalysisError = !!result?.error;
    const resultErrors = [
        ...(Array.isArray(result?.errors) ? result.errors : []),
        ...(Array.isArray(result?.model_errors) ? result.model_errors : []),
    ];
    const hasUnusableInputIssue = resultErrors.some((error) => {
        const normalizedError = String(error || "").toUpperCase();
        return normalizedError.includes("GIBBERISH_INPUT") || normalizedError.includes("INSUFFICIENT_PRODUCT_TEXT");
    });
    const currentPlan = storedUser?.plan === "paid" ? "paid" : "free";
    const isPaidPlan = currentPlan === "paid";
    const isPersonalizationEnabled = isPaidPlan;
    const userPets = Array.isArray(storedUser?.pets) ? storedUser.pets : [];
    const rawSelectedPetIndexes = normalizeSelectedPetIndexes(selectedPetIndexes, userPets.length);
    const hasPetPicker = isPersonalizationEnabled && userPets.length > 0;
    const normalizedSelectedPetIndexes = isPersonalizationEnabled ? rawSelectedPetIndexes : [];
    const requestedPetScope = isPersonalizationEnabled ? getRequestedPetScope(normalizedSelectedPetIndexes, userPets.length) : "none";
    const isAllPetsSelected = isPersonalizationEnabled && normalizedSelectedPetIndexes.length === userPets.length;
    const hasCat = userPets.some((pet) => {
        const normalizedType = normalizePetType(pet?.type);
        return normalizedType === "kate" || normalizedType === "cat";
    });
    const productComponents = getProductComponentsForSave(result, savedProduct, currentHistoryAnalysis);
    const hasExpandableProductComponents = productComponents.length > PRODUCT_COMPONENT_PREVIEW_COUNT;
    const productSaveSelectedPetIndexes = normalizeSelectedPetIndexes(productDraft.selectedPetIndexes, userPets.length);
    const productSavePetScope = getRequestedPetScope(productSaveSelectedPetIndexes, userPets.length);
    const assistantAvatarSrc = getAssistantAvatarByRating(hasCat, result?.rating);
    const assistantAvatarAlt = hasCat ? "Katės asistentas" : "Šuns asistentas";
    const modelVersion = "v1";

    function isSavedProductStillInProfile() {
        if (!savedProduct?.name) return false;
        if (userPets.length === 0) return false;

        return userPets.every((pet) => {
            const products = Array.isArray(pet?.products) ? pet.products : [];

            return products.some((product) =>
                String(product?.name || "").trim().toLowerCase() ===
                String(savedProduct.name || "").trim().toLowerCase()
            );
        });
    }

    const savedProductExistsInProfile = isSavedProductStillInProfile();

    useEffect(() => {
        if (result && !hasAnalysisError && !hasUnusableInputIssue) {
            const productName = normalizeShortTitle(savedProduct?.name || result.title);

            if (productName) {
                setProductDraft((prev) => ({
                    ...prev,
                    name: productName,
                    rating: savedProduct?.rating ? String(savedProduct.rating) : (prev.rating || ""),
                    ratingReason: savedProduct?.ratingReason || prev.ratingReason || "",
                    selectedPetIndexes: Array.isArray(savedProduct?.selectedPetIndexes) && savedProduct.selectedPetIndexes.length > 0
                        ? savedProduct.selectedPetIndexes
                        : (prev.selectedPetIndexes || []),
                }));
            }

            setProductSaveMessage(
                savedProductExistsInProfile ? "Produktas išsaugotas šiam augintiniui." : ""
            );
        }
    }, [result, hasAnalysisError, hasUnusableInputIssue, savedProduct, savedProductExistsInProfile]);

    function resolveHistorySelectedPetIndexes(historyAnalysis) {
        if (!historyAnalysis || userPets.length === 0) {
            return [];
        }

        if (historyAnalysis.petScope === "none") {
            return [];
        }

        const storedIndexes = normalizeSelectedPetIndexes(historyAnalysis.selectedPetIndexes, userPets.length);
        if (storedIndexes.length > 0) {
            return storedIndexes;
        }

        const resultPets = [
            ...(Array.isArray(historyAnalysis.result?.pet_assessments) ? historyAnalysis.result.pet_assessments : []),
            ...(Array.isArray(historyAnalysis.result?.allergen_check?.pets) ? historyAnalysis.result.allergen_check.pets : []),
        ];

        const inferredIndexes = resultPets
            .map((resultPet) => userPets.findIndex((userPet) =>
                getPetAssessmentKey(userPet?.name, userPet?.type) === getPetAssessmentKey(resultPet?.name, resultPet?.type)
            ))
            .filter((index) => index >= 0)
            .map((index) => String(index));

        return normalizeSelectedPetIndexes(inferredIndexes, userPets.length);
    }

    useEffect(() => {
        const token = localStorage.getItem("token");

        if (!token) {
            setStoredUser(getStoredUser());
            return;
        }

        let isCancelled = false;

        async function refreshStoredUser() {
            try {
                const res = await apiFetch("/auth/profile", {
                    headers: { Authorization: `Bearer ${token}` },
                });
                const data = await res.json();

                if (!res.ok || data.error || !data.user || isCancelled) {
                    return;
                }

                localStorage.setItem("user", JSON.stringify(data.user));
                setStoredUser(data.user);
            } catch {
                if (!isCancelled) {
                    setStoredUser(getStoredUser());
                }
            }
        }

        refreshStoredUser();

        return () => {
            isCancelled = true;
        };
    }, []);

    useEffect(() => {
        let historyAnalysis = location.state?.historyAnalysis;

        if (typeof window !== "undefined") {
            try {
                const searchParams = new URLSearchParams(location.search);
                const isNewChat = searchParams.has("new");
                const isFreshStart = sessionStorage.getItem("chat-fresh-start") === "true";

                if (isNewChat || isFreshStart) {
                    sessionStorage.removeItem("chat-fresh-start");
                    sessionStorage.removeItem(CHAT_HISTORY_ANALYSIS_STORAGE_KEY);
                    if (currentAnalysisId) {
                        sessionStorage.removeItem(getProductDraftStorageKey(currentAnalysisId));
                    }
                    if (isNewChat) {
                        navigate("/chat", { replace: true });
                    }
                    return; // Don't load any history
                }

                if (!historyAnalysis) {
                    const storedHistoryAnalysis = sessionStorage.getItem(CHAT_HISTORY_ANALYSIS_STORAGE_KEY);
                    if (storedHistoryAnalysis) {
                        historyAnalysis = JSON.parse(storedHistoryAnalysis);
                        // Keep the stored analysis in sessionStorage for future navigation

                        // Also restore the product draft name
                        try {
                            const draftKey = getProductDraftStorageKey(historyAnalysis._id || historyAnalysis.id);
                            const storedProductDraft = sessionStorage.getItem(draftKey);
                            if (storedProductDraft) {
                                const productDraft = JSON.parse(storedProductDraft);
                                setProductDraft((prev) => ({
                                    ...prev,
                                    name: productDraft?.name || prev.name || "",
                                    rating: productDraft?.rating ? String(productDraft.rating) : (prev.rating || ""),
                                    ratingReason: productDraft?.ratingReason || prev.ratingReason || "",
                                    selectedPetIndexes: Array.isArray(productDraft?.selectedPetIndexes)
                                        ? productDraft.selectedPetIndexes.map((index) => String(index))
                                        : (prev.selectedPetIndexes || []),
                                }));
                            }
                        } catch {
                            // ignore
                        }
                    }
                }
            } catch {
                historyAnalysis = null;
            }
        }

        if (!historyAnalysis) return;

        applyHistoryAnalysis(historyAnalysis);
    }, [location.search, location.state, navigate, currentAnalysisId]);

    useEffect(() => {
        if (typeof window === "undefined") {
            return undefined;
        }

        function handleHistoryAnalysisSelected(event) {
            applyHistoryAnalysis(event?.detail || null);
        }

        window.addEventListener(CHAT_HISTORY_SELECTED_EVENT, handleHistoryAnalysisSelected);
        return () => window.removeEventListener(CHAT_HISTORY_SELECTED_EVENT, handleHistoryAnalysisSelected);
    }, []);

    useEffect(() => {
        if (!isPersonalizationEnabled || userPets.length === 0) {
            if (selectedPetIndexes.length > 0) {
                setSelectedPetIndexes([]);
            }
            if (isPetPickerOpen) {
                setIsPetPickerOpen(false);
            }
            return;
        }

        const nextIndexes = normalizeSelectedPetIndexes(selectedPetIndexes, userPets.length);
        if (
            nextIndexes.length !== selectedPetIndexes.length ||
            nextIndexes.some((value, index) => value !== selectedPetIndexes[index])
        ) {
            setSelectedPetIndexes(nextIndexes);
        }
    }, [isPersonalizationEnabled, isPetPickerOpen, selectedPetIndexes, userPets]);

    useEffect(() => {
        if (typeof window === "undefined") {
            return undefined;
        }

        const mediaQuery = window.matchMedia("(max-width: 768px)");
        const syncHighlightMode = () => setIsMobileHighlightMode(mediaQuery.matches);
        syncHighlightMode();

        if (mediaQuery.addEventListener) {
            mediaQuery.addEventListener("change", syncHighlightMode);
            return () => mediaQuery.removeEventListener("change", syncHighlightMode);
        }

        mediaQuery.addListener(syncHighlightMode);
        return () => mediaQuery.removeListener(syncHighlightMode);
    }, []);

    useEffect(() => {
        if (!activeHighlight || isMobileHighlightMode || typeof window === "undefined") {
            return undefined;
        }

        const closeHighlightOnScroll = (event) => {
            const floatingCard = floatingHighlightCardRef.current;
            if (floatingCard && event?.target instanceof Node && floatingCard.contains(event.target)) {
                return;
            }

            setActiveHighlight(null);
        };
        const closeHighlightOnResize = () => setActiveHighlight(null);

        window.addEventListener("scroll", closeHighlightOnScroll, true);
        window.addEventListener("resize", closeHighlightOnResize);

        return () => {
            window.removeEventListener("scroll", closeHighlightOnScroll, true);
            window.removeEventListener("resize", closeHighlightOnResize);
        };
    }, [activeHighlight, isMobileHighlightMode]);

    useEffect(() => {
        if (typeof window === "undefined") {
            return undefined;
        }

        if (!previewImageUrl) {
            document.body.style.overflow = "";
            return undefined;
        }

        const closeOnEscape = (event) => {
            if (event.key === "Escape") {
                setPreviewImageUrl("");
            }
        };

        document.body.style.overflow = "hidden";
        window.addEventListener("keydown", closeOnEscape);

        return () => {
            document.body.style.overflow = "";
            window.removeEventListener("keydown", closeOnEscape);
        };
    }, [previewImageUrl]);

    useEffect(() => {
        if (!isPetPickerOpen || typeof window === "undefined") {
            return undefined;
        }

        function handlePointerDownOutside(event) {
            if (petPickerRef.current && !petPickerRef.current.contains(event.target)) {
                setIsPetPickerOpen(false);
            }
        }

        function handleEscape(event) {
            if (event.key === "Escape") {
                setIsPetPickerOpen(false);
            }
        }

        window.addEventListener("pointerdown", handlePointerDownOutside);
        window.addEventListener("keydown", handleEscape);

        return () => {
            window.removeEventListener("pointerdown", handlePointerDownOutside);
            window.removeEventListener("keydown", handleEscape);
        };
    }, [isPetPickerOpen]);

    function handleImageChange(e) {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;

        // Check if adding these new files exceeds the limit of 4
        if (imageFiles.length + files.length > 4) {
            alert("Galite įkelti ne daugiau kaip 4 nuotraukas."); // Lithuanian alert
            // Clear the input so the same files can be re-selected if corrected
            e.target.value = "";
            return;
        }

        setImageFiles((prev) => [...prev, ...files]);

        files.forEach((file) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                setImageDataUrls((prev) => [...prev, reader.result]);
            };
            reader.readAsDataURL(file);
        });

        e.target.value = "";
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
        if (!inputText.trim() && imageFiles.length === 0) return;

        setIsPetPickerOpen(false);

        const currentMessage = imageFiles.length > 0
            ? {
                type: 'image',
                content: `${imageFiles.length} nuotraukos`,
                extraText: inputText.trim(),
                ocrText: "",
                imageDataUrls,
            }
            : { type: 'text', content: inputText.trim() };

        setSubmittedMessage(currentMessage);
        setLoading(true);
        setDetailLoading(false);
        setDetailError("");
        setResult(null);
        setHighlightBaseline(null);
        setActiveHighlight(null);
        setExpandedTextBlocks({});

        // Clear any stored history analysis when starting a new analysis
        if (typeof window !== "undefined") {
            try {
                sessionStorage.removeItem(CHAT_HISTORY_ANALYSIS_STORAGE_KEY);
            } catch {
                // ignore storage errors
            }
        }

        try {
            const token = localStorage.getItem("token");
            let res;

            if (imageFiles.length === 0) {
                // TEXT MODE (Stays the same)
                res = await apiFetch("/analyzeText", {
                    method: "POST",
                    headers: {
                        ...(token && { "Authorization": `Bearer ${token}` })
                    },
                    body: JSON.stringify({
                        text: inputText.trim(),
                        inputText: inputText.trim(),
                        modelVersion,
                        inputMode: "text",
                        detailLevel: "brief",
                        petScope: requestedPetScope,
                        selectedPetIndexes: normalizedSelectedPetIndexes,
                        saveAnalysis: true,
                    }),
                });
            } else {
                // BATCH IMAGE MODE
                const formData = new FormData();

                // Fix: Append all files to the 'images' key
                imageFiles.forEach(file => {
                    formData.append("images", file);
                });

                formData.append("inputText", inputText.trim());
                formData.append("modelVersion", modelVersion);
                formData.append("detailLevel", "brief");
                formData.append("petScope", requestedPetScope);
                formData.append("selectedPetIndexes", JSON.stringify(normalizedSelectedPetIndexes));
                formData.append("saveAnalysis", "true");

                res = await apiFetch("/analyzeImage", {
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
                    // Update the UI with the combined OCR text returned by the server
                    if (currentMessage.type === "image") {
                        setSubmittedMessage({
                            ...currentMessage,
                            ocrText: data.ocrText || "",
                        });
                    }
                    setCurrentAnalysisId(String(data.analysisId || ""));
                    setSavedProduct(null);
                    setCurrentHistoryAnalysis(null);
                    setResult(data);
                    setHighlightBaseline(data);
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
        setImageFiles([]);
        setImageDataUrls([]);
        setIsPetPickerOpen(false);
        setDetailLoading(false);
        setDetailError("");
        setActiveHighlight(null);
        setExpandedTextBlocks({});
        setPreviewImageUrl("");
        setHighlightBaseline(null);
        setCurrentAnalysisId("");
        setSavedProduct(null);
        setCurrentHistoryAnalysis(null);
        setProductDraft({
            name: "",
            rating: "",
            ratingReason: "",
            selectedPetIndexes: [],
        });
        setProductSaveMessage("");
        setIsProductSaveModalOpen(false);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        if (cameraInputRef.current) {
            cameraInputRef.current.value = '';
        }

        // Clear sessionStorage and navigate to clean chat URL without any query params
        if (typeof window !== "undefined") {
            try {
                sessionStorage.removeItem(CHAT_HISTORY_ANALYSIS_STORAGE_KEY);
                if (currentAnalysisId) {
                    sessionStorage.removeItem(getProductDraftStorageKey(currentAnalysisId));
                }
                // Mark that we're starting fresh
                sessionStorage.setItem("chat-fresh-start", "true");
                // Force clean URL in browser history
                window.history.replaceState({}, "", "/chat");
            } catch {
                // ignore storage errors
            }
        }

        navigate('/chat?new=1', { replace: true, state: { historyAnalysis: null } });
    }

    function openProductSaveModal() {
        const name = String(productDraft.name || "").trim();
        const token = localStorage.getItem("token");

        if (!isPaidPlan) {
            setProductSaveMessage("Personalizavimas prieinamas tik mokamo plano vartotojams.");
            return;
        }

        if (!token) {
            setProductSaveMessage("Prisijunkite, kad galėtumėte išsaugoti produkto istoriją.");
            return;
        }

        if (!name) {
            setProductSaveMessage("Įveskite produkto pavadinimą.");
            return;
        }

        if (userPets.length === 0) {
            setProductSaveMessage("Pirmiausia pridėkite augintinį profilyje.");
            return;
        }

        setProductDraft((prev) => ({
            ...prev,
            name,
            selectedPetIndexes: [],
        }));
        setProductSaveMessage("");
        setAreProductComponentsExpanded(false);
        setIsProductSaveModalOpen(true);
    }

    function closeProductSaveModal() {
        if (!savingProduct) {
            setIsProductSaveModalOpen(false);
        }
    }

    function toggleProductSavePet(index) {
        const indexKey = String(index);

        setProductDraft((prev) => {
            const current = normalizeSelectedPetIndexes(prev.selectedPetIndexes, userPets.length);
            return {
                ...prev,
                selectedPetIndexes: current.includes(indexKey)
                    ? current.filter((value) => value !== indexKey)
                    : [...current, indexKey],
            };
        });
    }

    function selectAllProductSavePets() {
        setProductDraft((prev) => ({
            ...prev,
            selectedPetIndexes: getDefaultSelectedPetIndexes(userPets),
        }));
    }

    async function handleSaveAnalyzedProduct() {
        const name = String(productDraft.name || "").trim();
        const token = localStorage.getItem("token");
        const ratingValue = Number(productDraft.rating);
        const rating = Number.isInteger(ratingValue) && ratingValue >= 1 && ratingValue <= 10 ? ratingValue : null;
        const ratingReason = String(productDraft.ratingReason || "").trim().slice(0, 700);
        const saveSelectedPetIndexes = normalizeSelectedPetIndexes(productDraft.selectedPetIndexes, userPets.length);
        const savePetScope = getRequestedPetScope(saveSelectedPetIndexes, userPets.length);

        if (!isPaidPlan) {
            setProductSaveMessage("Personalizavimas prieinamas tik mokamo plano vartotojams.");
            return;
        }

        if (!token) {
            setProductSaveMessage("Prisijunkite, kad galėtumėte išsaugoti produkto istoriją.");
            return;
        }

        if (!name) {
            setProductSaveMessage("Įveskite produkto pavadinimą.");
            return;
        }

        const newComponents = productComponents;
        const targetAnalysisId = String(currentAnalysisId || "").trim();

        if (!targetAnalysisId) {
            setProductSaveMessage("Nepavyko nustatyti šios analizės istorijos įrašo.");
            return;
        }

        if (saveSelectedPetIndexes.length === 0) {
            setProductSaveMessage("Pasirinkite bent vieną augintinį, kad galėtumėte išsaugoti produktą.");
            return;
        }

        try {
            setSavingProduct(true);
            setProductSaveMessage("");

            const res = await apiFetch(`/analysisHistory/${targetAnalysisId}/product`, {
                method: "POST",
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    name,
                    components: newComponents,
                    rating,
                    ratingReason,
                    petScope: savePetScope,
                    selectedPetIndexes: saveSelectedPetIndexes,
                }),
            });

            const data = await res.json();

            if (!res.ok || data.error) {
                setProductSaveMessage(data.error || "Nepavyko išsaugoti produkto.");
                return;
            }

            setSavedProduct(data.analysis?.savedProduct || {
                name,
                components: newComponents,
                rating,
                ratingReason,
                petScope: savePetScope,
                selectedPetIndexes: saveSelectedPetIndexes,
            });
            setProductDraft((prev) => ({
                ...prev,
                name,
                rating: rating ? String(rating) : "",
                ratingReason,
                selectedPetIndexes: saveSelectedPetIndexes,
            }));

            if (currentHistoryAnalysis && typeof window !== "undefined") {
                const updatedHistoryAnalysis = cloneHistoryAnalysisWithSavedProduct(
                    currentHistoryAnalysis,
                    data.analysis?.savedProduct || {
                        name,
                        components: newComponents,
                        rating,
                        ratingReason,
                        petScope: savePetScope,
                        selectedPetIndexes: saveSelectedPetIndexes,
                    }
                );

                setCurrentHistoryAnalysis(updatedHistoryAnalysis);

                try {
                    sessionStorage.setItem(
                        CHAT_HISTORY_ANALYSIS_STORAGE_KEY,
                        JSON.stringify(updatedHistoryAnalysis)
                    );
                    // Also save the product draft name scoped to this analysis
                    sessionStorage.setItem(
                        getProductDraftStorageKey(currentHistoryAnalysis?._id || currentHistoryAnalysis?.id || currentAnalysisId),
                        JSON.stringify({
                            name,
                            rating: rating ? String(rating) : "",
                            ratingReason,
                            selectedPetIndexes: saveSelectedPetIndexes,
                        })
                    );
                } catch {
                    // ignore storage failures
                }
            }

            if (token) {
                const profileRes = await apiFetch("/auth/profile", {
                    headers: { Authorization: `Bearer ${token}` },
                });
                const profileData = await profileRes.json();
                if (profileRes.ok && profileData.user) {
                    localStorage.setItem("user", JSON.stringify(profileData.user));
                    setStoredUser(profileData.user);
                }
            }

            window.dispatchEvent(new Event("analysis-created"));
            setIsProductSaveModalOpen(false);
            setProductSaveMessage("Produktas pridėtas prie pasirinkto augintinio.");
        } catch {
            setProductSaveMessage("Serverio klaida išsaugant produkto istoriją.");
        } finally {
            setSavingProduct(false);
        }
    }

    function openImagePreview(imageUrl) {
        if (!imageUrl) {
            return;
        }

        setPreviewImageUrl(imageUrl);
    }

    function closeImagePreview() {
        setPreviewImageUrl("");
    }

    function buildDetailedAnalysisPayload() {
        if (!submittedMessage) {
            return null;
        }

        const existingClaims = Array.isArray(result?.claims) ? result.claims : [];
        const scoreBaseline = buildDetailedScoreBaseline(result);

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
                petScope: requestedPetScope,
                selectedPetIndexes: normalizedSelectedPetIndexes,
                existingClaims,
                scoreBaseline,
                existingAnalysisId: currentAnalysisId || "",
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
            petScope: requestedPetScope,
            selectedPetIndexes: normalizedSelectedPetIndexes,
            existingClaims,
            scoreBaseline,
            existingAnalysisId: currentAnalysisId || "",
            saveAnalysis: false,
        };
    }

    async function handleGenerateDetailedAnalysis() {
        if (!result || loading || detailLoading) return;

        if (!isPaidPlan) {
            setDetailError("Išsamesnė analizė prieinama tik mokamo plano vartotojams.");
            return;
        }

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

            const res = await apiFetch("/analyzeText", {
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

            const { analysis: updatedAnalysisFromServer, ...analysisResult } = data;
            const previousComponents = getAnalysisComponents(result);
            const detailedResult = applyDetailedScoreBaseline({
                ...analysisResult,
                components: getAnalysisComponents(analysisResult).length > 0
                    ? analysisResult.components
                    : previousComponents,
            }, payload.scoreBaseline);

            setResult(detailedResult);

            if (updatedAnalysisFromServer) {
                const updatedResult = {
                    ...(updatedAnalysisFromServer.result || detailedResult),
                    components: getAnalysisComponents(updatedAnalysisFromServer.result).length > 0
                        ? updatedAnalysisFromServer.result.components
                        : getAnalysisComponents(detailedResult),
                };
                const updatedHistoryAnalysis = {
                    ...updatedAnalysisFromServer,
                    result: updatedResult,
                };

                setCurrentAnalysisId(String(data.analysisId || updatedHistoryAnalysis._id || updatedHistoryAnalysis.id || currentAnalysisId || ""));
                setCurrentHistoryAnalysis(updatedHistoryAnalysis);
                setSavedProduct(getHistorySavedProduct(updatedHistoryAnalysis));

                if (typeof window !== "undefined") {
                    try {
                        sessionStorage.setItem(
                            CHAT_HISTORY_ANALYSIS_STORAGE_KEY,
                            JSON.stringify(updatedHistoryAnalysis)
                        );
                    } catch {
                        // ignore storage failures
                    }
                }

                window.dispatchEvent(new Event("analysis-created"));
            }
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

    function ltConfidenceMeaning(conf) {
        if (conf === "high") return "Modelis gana užtikrintas savo analize.";
        if (conf === "medium") return "Modelis vertinimą pateikia su vidutiniu užtikrintumu.";
        if (conf === "low") return "Modelis nėra visiškai tikras dėl šio vertinimo.";
        return "Tai rodo, kiek modelis pasitiki savo analize.";
    }

    function petScopeLabelForOption(pet, index) {
        const name = String(pet?.name || "").trim() || `Augintinis ${index + 1}`;
        return name;
    }

    function getPetPickerSummaryLabel() {
        if (userPets.length === 0) {
            return "Bendras įvertinimas";
        }

        if (normalizedSelectedPetIndexes.length === 0) {
            return "Bendras įvertinimas";
        }

        if (isAllPetsSelected) {
            return "Visi augintiniai";
        }

        if (normalizedSelectedPetIndexes.length === 1) {
            const selectedPet = userPets[Number(normalizedSelectedPetIndexes[0])];
            return petScopeLabelForOption(selectedPet, Number(normalizedSelectedPetIndexes[0]));
        }

        return `${normalizedSelectedPetIndexes.length} augintiniai`;
    }

    function handlePetPickerToggle(event) {
        event?.preventDefault();
        event?.stopPropagation();
        setIsPetPickerOpen((prev) => !prev);
    }

    function stopPetPickerPointerEvent(event) {
        event?.stopPropagation();
    }

    function togglePetSelection(index, event) {
        event?.stopPropagation();
        const indexKey = String(index);

        setSelectedPetIndexes((prev) => {
            const current = normalizeSelectedPetIndexes(prev, userPets.length);
            if (current.includes(indexKey)) {
                return current.filter((value) => value !== indexKey);
            }

            return [...current, indexKey];
        });
    }

    function selectAllPets(event) {
        event?.preventDefault();
        event?.stopPropagation();
        setSelectedPetIndexes(getDefaultSelectedPetIndexes(userPets));
        setIsPetPickerOpen(false);
    }

    function selectNoPets(event) {
        event?.preventDefault();
        event?.stopPropagation();
        setSelectedPetIndexes([]);
        setIsPetPickerOpen(false);
    }

    function ltRiskLevel(level) {
        if (level === "high") return "aukštas";
        if (level === "medium") return "vidutinis";
        if (level === "low") return "žemas";
        return level || "—";
    }

    function ltRiskCategory(category) {
        if (category === "health") return "sveikata";
        if (category === "ingredients") return "ingredientai";
        if (category === "marketing") return "rinkodara";
        if (category === "other") return "kita";
        return category || "";
    }

    function getAnalysisSources() {
        if (Array.isArray(result?.sources) && result.sources.length > 0) {
            return result.sources.filter(Boolean);
        }

        return Array.isArray(highlightBaseline?.sources)
            ? highlightBaseline.sources.filter(Boolean)
            : [];
    }

    function getSourceTitle(source, index = 0) {
        return String(
            source?.title ||
            source?.domain ||
            source?.uri ||
            `Šaltinis ${index + 1}`
        ).trim();
    }

    function getSourceDetails(source) {
        const authors = Array.isArray(source?.authors)
            ? source.authors.map((author) => String(author || "").trim()).filter(Boolean)
            : [];
        const publishedAt = String(source?.published_at || "").trim();
        const detailParts = [];

        if (authors.length > 0) {
            detailParts.push(authors.join(", "));
        }

        if (publishedAt) {
            detailParts.push(publishedAt);
        }

        return detailParts.join(" • ");
    }

    function resolveClaimSources(claim) {
        const analysisSources = getAnalysisSources();
        const sourceRefs = Array.isArray(claim?.source_refs)
            ? claim.source_refs.map((ref) => String(ref || "").trim()).filter(Boolean)
            : [];

        if (sourceRefs.length === 0) {
            return analysisSources.slice(0, 3);
        }

        const sourceLookup = new Map(
            analysisSources
                .map((source) => [String(source?.id || "").trim(), source])
                .filter(([id]) => id)
        );
        const seen = new Set();

        return sourceRefs.reduce((items, sourceRef) => {
            const source = sourceLookup.get(sourceRef);
            if (!source || seen.has(sourceRef)) {
                return items;
            }

            const dedupeKey = String(
                source?.title ||
                source?.uri ||
                sourceRef
            ).trim().toLowerCase();

            if (seen.has(dedupeKey)) {
                return items;
            }

            seen.add(dedupeKey);
            items.push(source);
            return items;
        }, []);
    }

    function renderSourceCards(sources, keyPrefix = "source") {
        if (!Array.isArray(sources) || sources.length === 0) {
            return null;
        }

        return (
            <div className="aiClaimSourcesList">
                {sources.map((source, index) => {
                    const title = getSourceTitle(source, index);
                    const details = getSourceDetails(source);
                    const sourceUri = String(source?.source_link || "").trim();
                    const content = (
                        <>
                            <span className="aiClaimSourceTitle">{title}</span>
                            {(details || sourceUri) && (
                                <span className="aiClaimSourceMeta">
                                    {details}
                                    {details && sourceUri ? <span className="aiClaimSourceMetaDivider">·</span> : null}
                                    {sourceUri ? <span className="aiClaimSourceHint">Spauskite, kad atidarytumėte šaltinį</span> : null}
                                </span>
                            )}
                        </>
                    );

                    if (sourceUri) {
                        return (
                            <a
                                key={`${keyPrefix}-${index}-${title}`}
                                className="aiClaimSourceCard"
                                href={sourceUri}
                                target="_blank"
                                rel="noreferrer"
                            >
                                {content}
                            </a>
                        );
                    }

                    return (
                        <div key={`${keyPrefix}-${index}-${title}`} className="aiClaimSourceCard aiClaimSourceCardStatic">
                            {content}
                        </div>
                    );
                })}
            </div>
        );
    }

    function renderClaimSources(sources, keyPrefix = "source") {
        if (!Array.isArray(sources) || sources.length === 0) {
            return null;
        }

        return (
            <details className="aiClaimSources">
                <summary className="aiClaimSourcesSummary">
                    <span className="aiClaimSourcesTitle">Šaltiniai</span>
                    <span className="aiClaimSourcesCount">{sources.length}</span>
                    <span className="aiClaimSourcesToggle" aria-hidden="true">
                        <span className="aiClaimSourcesChevron" />
                    </span>
                </summary>
                {renderSourceCards(sources, keyPrefix)}
            </details>
        );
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

    function normalizeHighlightText(value) {
        return String(value || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim();
    }

    function tokenizeHighlightText(value) {
        return normalizeHighlightText(value)
            .replace(/[^a-z0-9]+/g, " ")
            .split(/\s+/)
            .map((token) => token.trim())
            .filter(Boolean);
    }

    function highlightTextsLooselyMatch(left, right) {
        const normalizedLeft = normalizeHighlightText(left);
        const normalizedRight = normalizeHighlightText(right);

        if (!normalizedLeft || !normalizedRight) {
            return false;
        }

        if (normalizedLeft === normalizedRight) {
            return true;
        }

        if (normalizedLeft.includes(normalizedRight) || normalizedRight.includes(normalizedLeft)) {
            return true;
        }

        const leftTokens = tokenizeHighlightText(left);
        const rightTokens = tokenizeHighlightText(right);
        const sharedTokenCount = leftTokens.filter((token) => rightTokens.includes(token)).length;

        return sharedTokenCount >= Math.min(2, leftTokens.length, rightTokens.length);
    }

    function sharedPrefixLength(left, right) {
        const maxLength = Math.min(left.length, right.length);
        let index = 0;

        while (index < maxLength && left[index] === right[index]) {
            index += 1;
        }

        return index;
    }

    function allergenTokensLooselyMatch(sourceToken, allergenToken) {
        if (!sourceToken || !allergenToken) {
            return false;
        }

        if (sourceToken === allergenToken) {
            return true;
        }

        if (
            (sourceToken.includes(allergenToken) || allergenToken.includes(sourceToken)) &&
            Math.min(sourceToken.length, allergenToken.length) >= 4
        ) {
            return true;
        }

        return (
            sourceToken.length >= 4 &&
            allergenToken.length >= 4 &&
            sharedPrefixLength(sourceToken, allergenToken) >= 3
        );
    }

    function isDistinctiveClaimToken(token) {
        const normalized = String(token || "").trim().toLowerCase();
        if (!normalized || normalized.length < 7) {
            return false;
        }

        if (/^\d+$/.test(normalized)) {
            return false;
        }

        const genericTokens = new Set([
            "maistas",
            "produktas",
            "produkto",
            "mityba",
            "sudetis",
            "sudėtis",
            "ingredientai",
            "ingredientas",
            "visavertis",
            "support",
            "healthy",
            "food",
            "nutrition",
            "complete",
            "flavour",
            "flavor",
            "natural",
            "product",
            "formula",
            "care",
            "adult",
            "senior",
            "puppy",
            "kitten",
        ]);

        return !genericTokens.has(normalized);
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

            tokens
                .filter((token) => isDistinctiveClaimToken(token))
                .forEach((token) => aliases.add(token));
        }

        return Array.from(aliases)
            .filter((alias) => {
                if (kind !== "claim") {
                    return true;
                }

                const aliasTokens = alias.match(/[A-Za-z0-9%]+/g) || [];
                return alias === rawLabel || aliasTokens.length >= 2 || (aliasTokens.length === 1 && isDistinctiveClaimToken(aliasTokens[0]));
            })
            .sort((left, right) => right.length - left.length);
    }

    function buildHighlightItems() {
        const items = [];
        const highlightResult = highlightBaseline || result;
        const explanationClaims = Array.isArray(result?.claims) ? result.claims : [];

        if (Array.isArray(highlightResult?.claims)) {
            highlightResult.claims.forEach((claim, index) => {
                const label = String(claim?.text || "").trim();
                if (!label) return;

                const currentClaim = explanationClaims.find((candidate) =>
                    highlightTextsLooselyMatch(label, candidate?.text)
                ) || claim;

                items.push({
                    id: `claim-${index}-${label.toLowerCase()}`,
                    kind: "claim",
                    label,
                    aliases: buildAliases(label, "claim"),
                    riskLevel: currentClaim?.risk_level || claim?.risk_level || "low",
                    category: currentClaim?.category || claim?.category || "",
                    reasons: Array.isArray(currentClaim?.reasons)
                        ? currentClaim.reasons.filter(Boolean)
                        : Array.isArray(claim?.reasons)
                            ? claim.reasons.filter(Boolean)
                            : [],
                    source_refs: Array.isArray(currentClaim?.source_refs)
                        ? currentClaim.source_refs.filter(Boolean)
                        : Array.isArray(claim?.source_refs)
                            ? claim.source_refs.filter(Boolean)
                            : [],
                });
            });
        }

        const allergenGroups = new Map();
        const pets = isPersonalizationEnabled && Array.isArray(highlightResult?.allergen_check?.pets)
            ? highlightResult.allergen_check.pets
            : [];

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

            if (item?.kind === "allergen") {
                const seenLooseMatches = new Set();
                const aliasTokens = aliases.flatMap((alias) => tokenizeHighlightText(alias));
                const sourceWordRegex = /[\p{L}\p{N}%]+/gu;
                let sourceWordMatch = sourceWordRegex.exec(source);

                while (sourceWordMatch) {
                    const sourceToken = normalizeHighlightText(sourceWordMatch[0]);
                    const hasLooseMatch = aliasTokens.some((aliasToken) =>
                        allergenTokensLooselyMatch(sourceToken, aliasToken)
                    );

                    if (hasLooseMatch) {
                        const looseKey = `${item.id}-${sourceWordMatch.index}-${sourceWordMatch[0].length}`;
                        if (!seenLooseMatches.has(looseKey)) {
                            seenLooseMatches.add(looseKey);
                            matches.push({
                                start: sourceWordMatch.index,
                                end: sourceWordMatch.index + sourceWordMatch[0].length,
                                text: source.slice(sourceWordMatch.index, sourceWordMatch.index + sourceWordMatch[0].length),
                                item,
                                length: sourceWordMatch[0].length,
                                itemIndex,
                            });
                        }
                    }

                    sourceWordMatch = sourceWordRegex.exec(source);
                }
            }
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

    function toggleHighlight(annotation, sourceKey, event) {
        const anchorRect = event?.currentTarget?.getBoundingClientRect
            ? event.currentTarget.getBoundingClientRect()
            : null;

        setActiveHighlight((current) => {
            if (current?.id === annotation.id && current?.sourceKey === sourceKey) {
                return null;
            }

            return {
                ...annotation,
                sourceKey,
                anchorRect: anchorRect
                    ? {
                        top: anchorRect.top,
                        left: anchorRect.left,
                        right: anchorRect.right,
                        bottom: anchorRect.bottom,
                        width: anchorRect.width,
                        height: anchorRect.height,
                    }
                    : null,
            };
        });
    }

    function renderHighlightedText(text, items, sourceKey) {
        const segments = buildHighlightedSegments(text, items, sourceKey);

        return segments.map((segment, index) => {
            if (!segment.annotation) {
                return <span key={`text-${index}`}>{segment.text}</span>;
            }

            const annotation = segment.annotation;
            const isActive = activeHighlight?.id === annotation.id && activeHighlight?.sourceKey === sourceKey;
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
                    onClick={(event) => toggleHighlight(annotation, sourceKey, event)}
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

    const allergenCheck = isPersonalizationEnabled ? result?.allergen_check : null;
    const petAssessments = isPersonalizationEnabled && Array.isArray(result?.pet_assessments) ? result.pet_assessments : [];
    const petAssessmentLookup = new Map(
        petAssessments.map((assessment) => [
            getPetAssessmentKey(assessment?.name, assessment?.type),
            assessment,
        ])
    );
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
    const canSubmit = !!inputText.trim() || imageFiles.length > 0;
    const showDetailedAnalysisUpgradeHint = !isDetailedAnalysis && !isPaidPlan;

    function getDesktopHighlightCardStyle() {
        if (isMobileHighlightMode || !activeHighlight?.anchorRect || typeof window === "undefined") {
            return undefined;
        }

        const cardWidth = Math.min(380, window.innerWidth - 32);
        const preferredLeft = activeHighlight.anchorRect.left + (activeHighlight.anchorRect.width / 2) - (cardWidth / 2);
        const left = Math.max(16, Math.min(preferredLeft, window.innerWidth - cardWidth - 16));
        const estimatedCardHeight = 340;
        const spaceBelow = window.innerHeight - activeHighlight.anchorRect.bottom;
        const canPlaceBelow = spaceBelow >= 220 || activeHighlight.anchorRect.top < estimatedCardHeight;
        const top = canPlaceBelow
            ? Math.min(activeHighlight.anchorRect.bottom + 12, window.innerHeight - 24)
            : Math.max(16, activeHighlight.anchorRect.top - estimatedCardHeight);

        return {
            position: "fixed",
            top,
            left,
            width: cardWidth,
        };
    }

    function renderHighlightExplanationCard(className = "", style = undefined) {
        if (!activeHighlight) {
            return null;
        }

        return (
            <div
                ref={className.includes("Floating") ? floatingHighlightCardRef : null}
                className={`aiHighlightExplanationCard ${className}`.trim()}
                style={style}
            >
                <div className="aiHighlightExplanationHeader">
                    <div className="aiHighlightExplanationHeaderTop">
                        <div className="aiHighlightExplanationEyebrow">
                        {activeHighlight.kind === "combined"
                            ? "Pažymėtas teiginys ir alergenas"
                            : activeHighlight.kind === "claim"
                                ? "Pažymėtas teiginys"
                                : "Pažymėtas alergenas"}
                        </div>
                        <button
                            type="button"
                            className="aiHighlightExplanationClose"
                            onClick={() => setActiveHighlight(null)}
                            aria-label="Uždaryti paaiškinimą"
                            title="Uždaryti"
                        >
                            ×
                        </button>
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
                                        {riskIcon(claim.riskLevel)} Rizika: {ltRiskLevel(claim.riskLevel)}
                                        {claim.category ? ` • ${ltRiskCategory(claim.category)}` : ""}
                                    </p>
                                    {Array.isArray(claim.reasons) && claim.reasons.length > 0 && (
                                        <ul className="aiHighlightExplanationList">
                                            {claim.reasons.map((reason, index) => (
                                                <li key={index}>{reason}</li>
                                            ))}
                                        </ul>
                                    )}
                                    {renderClaimSources(resolveClaimSources(claim), `${claim.id}-floating`)}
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
                                            {pet.name}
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
        );
    }

    function renderHighlightedBlock(text, items, sourceKey, className = "", showInlineExplanation = true) {
        return (
            <div className={className}>
                {renderHighlightedText(text, items, sourceKey)}
                {showInlineExplanation && isMobileHighlightMode && activeHighlight?.sourceKey === sourceKey && (
                    renderHighlightExplanationCard("aiHighlightExplanationCardInline")
                )}
            </div>
        );
    }

    function renderCollapsibleHighlightedBlock(text, items, sourceKey, className = "") {
        const value = String(text || "");
        const canCollapse = value.length > COLLAPSIBLE_TEXT_LIMIT;
        const isExpanded = !!expandedTextBlocks[sourceKey] || !canCollapse;

        return (
            <div className="aiCollapsibleTextWrap">
                <div className={isExpanded ? "aiCollapsibleText expanded" : "aiCollapsibleText collapsed"}>
                    {renderHighlightedBlock(value, items, sourceKey, className, false)}
                </div>

                {isMobileHighlightMode && activeHighlight?.sourceKey === sourceKey && (
                    renderHighlightExplanationCard("aiHighlightExplanationCardInline")
                )}

                {canCollapse && (
                    <button
                        type="button"
                        className="aiTextExpandBtn"
                        onClick={() => {
                            setExpandedTextBlocks((prev) => ({
                                ...prev,
                                [sourceKey]: !prev[sourceKey],
                            }));
                        }}
                        aria-expanded={isExpanded}
                    >
                        {isExpanded ? "Rodyti mažiau" : "Tekstas sutrumpintas - rodyti visą"}
                    </button>
                )}
            </div>
        );
    }

    return (
        <main className="aiChatPage">
            <div className="aiChatShell">
                <section className="aiChatMessages">
                    {!result && !loading && !submittedMessage && (
                        <div className="aiChatWelcome">
                            <h1>Produkto analizė</h1>
                            <p>
                                Įrašykite produkto sudėtį, jei reikia pridėkite nuotrauką
                                ir paspauskite „Analizuoti“.
                            </p>
                        </div>
                    )}

                    {submittedMessage && (
                        <div className="aiMessage aiMessageUser">
                            <div className={submittedMessage.type === 'image' ? "aiMessageBubble aiMessageBubbleImage" : "aiMessageBubble"}>
                                {submittedMessage.type === 'image' && (
                                    <div className="aiMessage aiMessageUser">
                                        <div className="aiMessageBubble aiMessageBubbleImage" style={{ overflow: 'visible' }}>
                                            <div className="aiStackWrapper" style={{
                                                position: 'relative',
                                                height: '220px',
                                                marginBottom: '20px',
                                                width: '100%',
                                                display: 'block'
                                            }}>
                                                {submittedMessage.imageDataUrls && submittedMessage.imageDataUrls.map((url, idx) => (
                                                    <button
                                                        key={idx}
                                                        type="button"
                                                        className="aiStackItem"
                                                        onClick={() => openImagePreview(url)}
                                                        style={{
                                                            position: 'absolute',
                                                            top: 0,
                                                            left: 0,
                                                            zIndex: 10 + idx,
                                                            transform: `translate(${idx * 35}px, ${idx * 8}px)`,
                                                            width: '180px',
                                                            height: '180px',
                                                            padding: 0,
                                                            border: '3px solid white',
                                                            borderRadius: '16px',
                                                            overflow: 'hidden',
                                                            boxShadow: '0 6px 15px rgba(0,0,0,0.2)',
                                                            cursor: 'pointer'
                                                        }}
                                                    >
                                                        <img
                                                            src={url}
                                                            alt=""
                                                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                                        />
                                                    </button>
                                                ))}
                                            </div>
                                            <div className="aiImageMessageTextContent" style={{ position: 'relative', clear: 'both' }}>
                                                {submittedMessage.ocrText && (
                                                    <div className="aiExtractedTextCard">
                                                        <div className="aiExtractedTextLabel">Atpažintas tekstas</div>
                                                        {renderCollapsibleHighlightedBlock(formatOcrPreview(submittedMessage.ocrText), highlightItems, "ocr-text", "aiExtractedTextValue")}
                                                    </div>
                                                )}
                                                {submittedMessage.extraText && (
                                                    <div className="aiExtractedTextCard aiUserInputTextCard">
                                                        <div className="aiExtractedTextLabel">Papildomas tekstas</div>
                                                        {renderCollapsibleHighlightedBlock(submittedMessage.extraText, highlightItems, "extra-text", "aiUserTextBlock")}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {submittedMessage.type === 'text' && (
                                    <div className="aiExtractedTextCard aiUserInputTextCard">
                                        <div className="aiExtractedTextLabel">Įvestas tekstas</div>
                                        {renderCollapsibleHighlightedBlock(submittedMessage.content, highlightItems, "input-text", "aiUserTextBlock")}
                                    </div>
                                )}

                                {SHOW_INLINE_HIGHLIGHT_CARD && activeHighlight && (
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
                                                                {riskIcon(claim.riskLevel)} Rizika: {ltRiskLevel(claim.riskLevel)}
                                                                {claim.category ? ` • ${ltRiskCategory(claim.category)}` : ""}
                                                            </p>
                                                            {Array.isArray(claim.reasons) && claim.reasons.length > 0 && (
                                                                <ul className="aiHighlightExplanationList">
                                                                    {claim.reasons.map((reason, index) => (
                                                                        <li key={index}>{reason}</li>
                                                                    ))}
                                                                </ul>
                                                            )}
                                                            {renderClaimSources(resolveClaimSources(claim), `${claim.id}-inline`)}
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
                                                                    {pet.name}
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
                            {!isMobileHighlightMode && activeHighlight && renderHighlightExplanationCard("aiHighlightExplanationCardFloating", getDesktopHighlightCardStyle())}
                        </div>
                    )}

                    {loading && submittedMessage && (
                        <div className="aiMessage aiMessageAssistant">
                            <div className="aiAssistantResponseWrap">
                                <div className="aiAssistantAvatarBubble" aria-hidden="true">
                                    <img src={assistantAvatarSrc} alt={assistantAvatarAlt} className="aiAssistantAvatarImage" />
                                </div>
                                <div className="aiMessageBubble aiLoadingBubble" role="status" aria-live="polite">
                                    <span className="aiLoadingText">Analizuojama</span>
                                    <span className="aiLoadingDots" aria-hidden="true">
                                        <span>.</span>
                                        <span>.</span>
                                        <span>.</span>
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}

                    {result && !hasAnalysisError && (
                        <div className="aiMessage aiMessageAssistant">
                            <div className="aiAssistantResponseWrap">
                                <div className="aiAssistantAvatarBubble" aria-hidden="true">
                                    <img src={assistantAvatarSrc} alt={assistantAvatarAlt} className="aiAssistantAvatarImage" />
                                </div>
                                <div className="aiMessageBubble aiAnalysisBubble">
                                    <div className="aiAnalysisHeader">
                                        <div className="aiAnalysisScoreWrap">
                                            <div className="aiAnalysisHeaderLabel">Patikimumo įvertinimas</div>
                                            <div className="aiAnalysisScore">
                                                {typeof result.rating === "number" ? result.rating : "—"}
                                                <span>/10</span>
                                            </div>
                                            <div className="aiAnalysisScoreHint">
                                                Kuo mažesnis balas, tuo daugiau aptikta rizikų ir neaiškumų.
                                            </div>
                                        </div>
                                        {result.confidence && (
                                            <div className="aiAnalysisConfidenceCard">
                                                <div className="aiAnalysisHeaderLabel">Modelio užtikrintumas</div>
                                                <div className="aiAnalysisConfidenceValue">{ltConfidence(result.confidence)}</div>
                                                <div className="aiAnalysisConfidenceHint">{ltConfidenceMeaning(result.confidence)}</div>
                                            </div>
                                        )}
                                    </div>

                                    <div className="aiAnalysisContent">
                                        {result.summary && (
                                            <div className="aiAnalysisSection">
                                                <h3>Santrauka</h3>
                                                <p>{result.summary}</p>
                                            </div>
                                        )}

                                        {Array.isArray(result.claims) && result.claims.length > 0 && (
                                            <div className="aiAnalysisSection">
                                                <h3>Rizikingi teiginiai</h3>
                                                <ul>
                                                    {result.claims.map((c, idx) => (
                                                        <li key={idx}>
                                                            <strong>{riskIcon(c.risk_level)} {c.text}</strong>
                                                            {c.category ? ` (${ltRiskCategory(c.category)})` : ""}
                                                            {Array.isArray(c.reasons) && c.reasons.length > 0 && (
                                                                <ul>
                                                                    {c.reasons.map((r, i) => (
                                                                        <li key={i}>{r}</li>
                                                                    ))}
                                                                </ul>
                                                            )}
                                                            {renderClaimSources(resolveClaimSources(c), `claim-list-${idx}`)}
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
                                                <h3>Tinkamumas pagal jūsų augintinį</h3>
                                                <ul>
                                                    {allergenCheck.pets.map((pet, idx) => {
                                                        const matchingAssessment = petAssessmentLookup.get(
                                                            getPetAssessmentKey(pet?.name, pet?.type)
                                                        );
                                                        const compatibilityScoreRaw = matchingAssessment?.compatibility_score ?? pet?.compatibility_score;
                                                        const compatibilityScore = Number.isFinite(Number(compatibilityScoreRaw))
                                                            ? Number(compatibilityScoreRaw)
                                                            : null;
                                                        const warnings = Array.isArray(pet.warnings) && pet.warnings.length > 0
                                                            ? pet.warnings
                                                            : (Array.isArray(matchingAssessment?.warnings) ? matchingAssessment.warnings : []);

                                                        return (
                                                        <li key={idx}>
                                                            <strong>{pet.name}</strong>
                                                            {compatibilityScore !== null && (
                                                                <p className="aiPetCompatibilityScore">
                                                                    Tinkamumas: <strong>{compatibilityScore}/10</strong>
                                                                </p>
                                                            )}
                                                            {Array.isArray(pet.matched_allergens) && pet.matched_allergens.length > 0 ? (
                                                                <p>Rastas netoleruojamas maistas: {pet.matched_allergens.join(", ")}</p>
                                                            ) : Array.isArray(warnings) && warnings.length > 0 ? (
                                                                <p>Aptiktos galimos su šiuo augintiniu susijusios rizikos.</p>
                                                            ) : (
                                                                <p>Šiam augintiniui aiškių netinkamumo signalų nerasta.</p>
                                                            )}
                                                            {Array.isArray(warnings) && warnings.length > 0 && (
                                                                <ul>
                                                                    {warnings.map((warning, warningIdx) => (
                                                                        <li key={warningIdx}>{warning}</li>
                                                                    ))}
                                                                </ul>
                                                            )}
                                                        </li>
                                                        );
                                                    })}
                                                </ul>
                                            </div>
                                        )}

                                        {!isPersonalizationEnabled && userPets.length > 0 && !hasAnalysisError && !hasUnusableInputIssue && (
                                            <div className="aiAnalysisSection aiPersonalizationUpgradeSection">
                                                <h3>Personalizuotas vertinimas</h3>
                                                <p>
                                                    Su mokamu planu analizė gali įvertinti produktą pagal jūsų augintinio profilį,
                                                    alergijas, netoleravimus ir sveikatos informaciją.{" "}
                                                    <Link to="/plans">Keisti planą</Link>.
                                                </p>
                                            </div>
                                        )}

                                        {isPersonalizationEnabled && result && !hasAnalysisError && !hasUnusableInputIssue && !savedProductExistsInProfile && (
                                            <div className="aiAnalysisSection aiSavedProductSection">
                                                <h3>Mano produktai</h3>
                                                <p>Pridėkite šį produktą prie vieno ar kelių augintinių ir iškart palikite reakcijos įvertinimą.</p>
                                                <div className="aiSavedProductCard">
                                                    <label className="aiSavedProductField">
                                                        <span>Produkto pavadinimas</span>
                                                        <textarea
                                                            rows={2}
                                                            className="aiSavedProductNameInput"
                                                            value={productDraft.name}
                                                            onChange={(e) => setProductDraft((prev) => ({ ...prev, name: e.target.value }))}
                                                            placeholder="Produkto pavadinimas"
                                                        />
                                                    </label>


                                                    <button
                                                        type="button"
                                                        className="newAnalysisBtn"
                                                        onClick={openProductSaveModal}
                                                        disabled={savingProduct}
                                                    >
                                                        {savingProduct ? "Pridedama..." : "Pridėti prie augintinio"}
                                                    </button>

                                                    {productSaveMessage && (
                                                        <p className="aiSavedProductMessage">{productSaveMessage}</p>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    <div className="aiAnalysisActionRow">
                                        <div className="aiSecondaryActionWrap">
                                    {!isDetailedAnalysis && (
                                        <button
                                            type="button"
                                            className="secondaryAnalysisBtn"
                                            onClick={handleGenerateDetailedAnalysis}
                                            disabled={detailLoading || !isPaidPlan}
                                            title={!isPaidPlan ? "Tik mokamo plano vartotojams" : undefined}
                                        >
                                            {detailLoading ? (
                                                <span className="aiInlineLoadingText" role="status" aria-live="polite">
                                                    <span className="aiLoadingText">Generuojama</span>
                                                    <span className="aiLoadingDots" aria-hidden="true">
                                                        <span>.</span>
                                                        <span>.</span>
                                                        <span>.</span>
                                                    </span>
                                                </span>
                                            ) : (
                                                "Sugeneruoti išsamesnę analizę"
                                            )}
                                        </button>
                                    )}

                                    {showDetailedAnalysisUpgradeHint && (
                                        <p className="aiDetailUpgradeHint">
                                            Tik mokamam planui. <Link to="/plans">Keisti planą</Link>.
                                        </p>
                                    )}

                                    {detailError && (
                                        <p className="aiDetailErrorText">{detailError}</p>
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
                            </div>
                        </div>
                    )}

                    {result && hasAnalysisError && (
                        <div className="aiMessage aiMessageAssistant">
                            <div className="aiAssistantResponseWrap">
                                <div className="aiAssistantAvatarBubble" aria-hidden="true">
                                    <img src={assistantAvatarSrc} alt={assistantAvatarAlt} className="aiAssistantAvatarImage" />
                                </div>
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
                        </div>
                    )}
                </section>

                {!submittedMessage && !loading && !result && (
                    <section className="aiChatComposerWrap">
                        <div className="aiChatComposer">
                            <div className="aiComposerMain">
                                <textarea
                                    className="aiChatTextarea"
                                    placeholder="Įrašykite produkto sudėtį arba papildomą informaciją..."
                                    value={inputText}
                                    maxLength={MAX_ANALYSIS_TEXT_LENGTH}
                                    onChange={(e) => setInputText(e.target.value)}
                                    onKeyDown={handleTextareaKey}
                                    rows={3}
                                />

                                {imageDataUrls.length > 0 && (
                                    <div className="aiComposerImagesList">
                                        {imageDataUrls.map((url, idx) => (
                                            <div key={idx} className="aiComposerImagePreview">
                                                <button
                                                    type="button"
                                                    className="aiComposerImagePreviewThumb"
                                                    onClick={() => openImagePreview(url)}
                                                >
                                                    <img src={url} alt={`Preview ${idx}`} />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="aiComposerImagePreviewRemove"
                                                    onClick={() => {
                                                        setImageFiles(imageFiles.filter((_, i) => i !== idx));
                                                        setImageDataUrls(imageDataUrls.filter((_, i) => i !== idx));
                                                    }}
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    onChange={handleImageChange}
                                    style={{ display: 'none' }}
                                />
                                <input
                                    ref={cameraInputRef}
                                    type="file"
                                    accept="image/*"
                                    capture="environment"
                                    onChange={handleImageChange}
                                    style={{ display: 'none' }}
                                />
                            </div>

                            <div className="aiComposerFooter">
                                <div className="aiComposerLeft">
                                    {isMobileHighlightMode && (
                                        <button
                                            type="button"
                                            className="aiAddImageBtn aiCameraBtn"
                                            onClick={() => cameraInputRef.current?.click()}
                                            disabled={imageFiles.length >= 4}
                                            style={{ opacity: imageFiles.length >= 4 ? 0.5 : 1, cursor: imageFiles.length >= 4 ? 'not-allowed' : 'pointer' }}
                                        >
                                            <span className="aiAddImageBtnText">
                                                Fotografuoti
                                            </span>
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        className="aiAddImageBtn"
                                        onClick={() => fileInputRef.current?.click()}
                                        disabled={imageFiles.length >= 4}
                                        style={{ opacity: imageFiles.length >= 4 ? 0.5 : 1, cursor: imageFiles.length >= 4 ? 'not-allowed' : 'pointer' }}
                                    >
                                        <span className="aiAddImageBtnIcon" aria-hidden="true">+</span>
                                            <span className="aiAddImageBtnText">
                                                {imageFiles.length >= 4 ? "Limit pasiektas (4/4)" : "Pridėti nuotrauką"}
                                            </span>
                                    </button>
                                </div>

                                <div className="aiComposerActions">
                                    {!isPersonalizationEnabled && userPets.length > 0 && (
                                        <p className="aiPersonalizationUpgradeHint">
                                            Su mokamu planu analizę galima pritaikyti pagal augintinio profilį.{" "}
                                            <Link to="/plans">Keisti planą</Link>.
                                        </p>
                                    )}

                                    {hasPetPicker && (
                                        <div
                                            ref={petPickerRef}
                                            className="aiPetPicker"
                                            onClick={(event) => event.stopPropagation()}
                                            onPointerDown={stopPetPickerPointerEvent}
                                        >
                                            <button
                                                type="button"
                                                className={`aiPetPickerBtn ${isPetPickerOpen ? "open" : ""}`}
                                                onClick={handlePetPickerToggle}
                                                onPointerDown={stopPetPickerPointerEvent}
                                                title="Pasirinkite, kuriems augintiniams analizuoti"
                                            >
                                                <span className="aiPetPickerBtnLabel">{getPetPickerSummaryLabel()}</span>
                                                <span className={`aiPetPickerChevron ${isPetPickerOpen ? "open" : ""}`} aria-hidden="true" />
                                            </button>

                                            {isPetPickerOpen && (
                                                <div className="aiPetPickerDropdown" onPointerDown={stopPetPickerPointerEvent}>
                                                    <button
                                                        type="button"
                                                        className={`aiPetPickerAllBtn ${normalizedSelectedPetIndexes.length === 0 ? "active" : ""}`}
                                                        onClick={selectNoPets}
                                                        onPointerDown={stopPetPickerPointerEvent}
                                                    >
                                                        Bendras įvertinimas
                                                    </button>

                                                    <button
                                                        type="button"
                                                        className={`aiPetPickerAllBtn ${isAllPetsSelected ? "active" : ""}`}
                                                        onClick={selectAllPets}
                                                        onPointerDown={stopPetPickerPointerEvent}
                                                    >
                                                        Visi augintiniai
                                                    </button>

                                                    <div className="aiPetPickerList">
                                                        {userPets.map((pet, index) => (
                                                            <label key={`${pet.name || "pet"}-${index}`} className="aiPetPickerOption">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={normalizedSelectedPetIndexes.includes(String(index))}
                                                                    onChange={(event) => togglePetSelection(index, event)}
                                                                    onPointerDown={stopPetPickerPointerEvent}
                                                                />
                                                                <span>{petScopeLabelForOption(pet, index)}</span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}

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

            {isProductSaveModalOpen && (
                <div
                    className="aiProductSaveModalOverlay"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Pridėti produktą prie augintinio"
                    onClick={(event) => {
                        if (event.target === event.currentTarget) {
                            closeProductSaveModal();
                        }
                    }}
                >
                    <div className="aiProductSaveModal" onClick={(event) => event.stopPropagation()}>
                        <div className="aiProductSaveModalHeader">
                            <div>
                                <h3>Pridėti produktą</h3>
                                <p>Pasirinkite augintinį ir išsaugokite jo reakciją.</p>
                            </div>
                            <button
                                type="button"
                                className="aiProductSaveCloseBtn"
                                onClick={closeProductSaveModal}
                                disabled={savingProduct}
                                aria-label="Uždaryti"
                                title="Uždaryti"
                            >
                                ×
                            </button>
                        </div>

                        <label className="aiSavedProductField">
                            <span>Produkto pavadinimas</span>
                            <input
                                type="text"
                                className="aiSavedProductNameInput"
                                value={productDraft.name}
                                onChange={(event) => setProductDraft((prev) => ({ ...prev, name: event.target.value }))}
                                placeholder="Produkto pavadinimas"
                            />
                        </label>

                        <div className="aiProductSaveGrid">
                            <label className="aiSavedProductField">
                                <span>Įvertinimas</span>
                                <select
                                    value={productDraft.rating || ""}
                                    onChange={(event) => setProductDraft((prev) => ({ ...prev, rating: event.target.value }))}
                                >
                                    <option value="">Nėra</option>
                                    {Array.from({ length: 10 }, (_, index) => {
                                        const value = String(index + 1);
                                        return (
                                            <option key={value} value={value}>
                                                {value}/10
                                            </option>
                                        );
                                    })}
                                </select>
                            </label>

                            <label className="aiSavedProductField">
                                <span>Kodėl toks įvertinimas?</span>
                                <textarea
                                    rows={3}
                                    value={productDraft.ratingReason || ""}
                                    maxLength={700}
                                    onChange={(event) => setProductDraft((prev) => ({
                                        ...prev,
                                        ratingReason: event.target.value.slice(0, 700),
                                    }))}
                                    placeholder="Pvz., patiko skonis, pagerėjo virškinimas, niežėjo oda..."
                                />
                            </label>
                        </div>

                        <div className="aiProductSavePetSection">
                            <div className="aiProductSaveSectionHeader">
                                <span>Augintiniai</span>
                                <button type="button" onClick={selectAllProductSavePets}>
                                    Visi
                                </button>
                            </div>
                            <div className="aiProductSavePetList">
                                {userPets.map((pet, index) => (
                                    <label
                                        key={`${pet.name || "pet"}-${index}`}
                                        className={`aiProductSavePetOption ${productSaveSelectedPetIndexes.includes(String(index)) ? "selected" : ""}`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={productSaveSelectedPetIndexes.includes(String(index))}
                                            onChange={() => toggleProductSavePet(index)}
                                        />
                                        <span>{petScopeLabelForOption(pet, index)}</span>
                                    </label>
                                ))}
                            </div>
                        </div>

                        <div className="aiProductSaveComponents">
                            <div className="aiProductSaveSectionHeader">
                                <span>Komponentai iš analizės</span>
                            </div>
                            {productComponents.length > 0 ? (
                                <div
                                    className={`aiProductSaveComponentPills ${hasExpandableProductComponents && !areProductComponentsExpanded ? "collapsed" : ""}`}
                                >
                                    {productComponents.map((component, index) => (
                                        <span key={`${component}-${index}`}>{component}</span>
                                    ))}
                                </div>
                            ) : (
                                <p>Komponentų analizėje nerasta.</p>
                            )}
                            {hasExpandableProductComponents && (
                                <button
                                    type="button"
                                    className="aiProductSaveComponentToggle"
                                    onClick={() => setAreProductComponentsExpanded((current) => !current)}
                                    aria-expanded={areProductComponentsExpanded}
                                >
                                    {areProductComponentsExpanded
                                        ? "Rodyti mažiau"
                                        : `Rodyti visus (${productComponents.length})`}
                                </button>
                            )}
                        </div>

                        {productSaveMessage && (
                            <p className="aiSavedProductMessage">{productSaveMessage}</p>
                        )}

                        <div className="aiProductSaveActions">
                            <button
                                type="button"
                                className="secondaryAnalysisBtn"
                                onClick={closeProductSaveModal}
                                disabled={savingProduct}
                            >
                                Atšaukti
                            </button>
                            <button
                                type="button"
                                className="newAnalysisBtn"
                                onClick={handleSaveAnalyzedProduct}
                                disabled={savingProduct || productSaveSelectedPetIndexes.length === 0}
                                title={productSavePetScope === "none" ? "Pasirinkite bent vieną augintinį" : undefined}
                            >
                                {savingProduct ? "Saugoma..." : "Išsaugoti"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {previewImageUrl && (
                <div
                    className="aiImageLightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Įkeltos nuotraukos peržiūra"
                    onClick={(event) => {
                        if (event.target === event.currentTarget) {
                            closeImagePreview();
                        }
                    }}
                >
                    <button
                        type="button"
                        className="aiImageLightboxClose"
                        onClick={closeImagePreview}
                        aria-label="Uždaryti nuotraukos peržiūrą"
                        title="Uždaryti"
                    >
                        ×
                    </button>
                    <div className="aiImageLightboxContent" onClick={(event) => event.stopPropagation()}>
                        <img
                            src={previewImageUrl}
                            alt="Padidinta įkelta produkto nuotrauka"
                            className="aiImageLightboxImage"
                        />
                    </div>
                </div>
            )}
        </main>
    );
}
