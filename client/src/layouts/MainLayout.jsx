import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import "../styles/App.css";
import { AUTH_EXPIRED_EVENT, apiFetch, getApiAssetUrl } from "../services/api";
import Login from "../pages/Login/Login.jsx";
import Register from "../pages/Register/Register.jsx";
import PetProfileModal from "../pages/PetProfile/PetProfile.jsx";
import PrivacyPolicyModal from "../components/PrivacyPolicyModal";
import logo from "../assets/logo.jpg";

const THEMES = [
    { id: "warm", label: "Tamsi" },
    { id: "pastel", label: "Šviesi" },
    { id: "gray", label: "Pilka" },
];

const tabs = [
    { id: "faq", label: "DUK", path: "/faq" },
    { id: "plans", label: "Planai", path: "/plans" },
    { id: "sources", label: "Šaltiniai", path: "/sources" },
    { id: "aboutus", label: "Apie mus", path: "/aboutus" },
    { id: "privacy-policy", label: "Privatumas", path: "/privacy-policy" },
];

const panelPages = [
    { id: "faq", label: "DUK", path: "/faq" },
    { id: "plans", label: "Planai", path: "/plans" },
    { id: "sources", label: "Šaltiniai", path: "/sources" },
    { id: "aboutus", label: "Apie mus", path: "/aboutus" },
    { id: "privacy-policy", label: "Privatumas", path: "/privacy-policy" },
];

const adminTab = { id: "admin", label: "Admin", path: "/admin" };

function getVisibleTabs(user) {
    return user?.role === "admin" ? [...tabs, adminTab] : tabs;
}

function getVisiblePanelPages(user) {
    return user?.role === "admin" ? [...panelPages, adminTab] : panelPages;
}

function getChatTitle(inputText) {
    if (!inputText || typeof inputText !== "string") return "Be pavadinimo";
    const words = inputText.trim().split(/\s+/).slice(0, 5);
    return words.join(" ") + (inputText.trim().split(/\s+/).length > 5 ? "..." : "");
}

const CHAT_HISTORY_ANALYSIS_STORAGE_KEY = "chatHistoryAnalysis";
const CHAT_HISTORY_SELECTED_EVENT = "history-analysis-selected";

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

function getHistoryAnalysisDisplayTitle(chat) {
    const explicitTitle = String(chat?.title || "").trim();
    if (explicitTitle) {
        return explicitTitle;
    }

    const textTitle = getChatTitle(chat?.inputText);
    if (textTitle !== "Be pavadinimo") {
        return textTitle;
    }

    const ocrTitle = getChatTitle(chat?.ocrText);
    if (ocrTitle !== "Be pavadinimo") {
        return ocrTitle;
    }

    const summaryTitle = getChatTitle(chat?.result?.summary);
    if (summaryTitle !== "Be pavadinimo") {
        return summaryTitle;
    }

    return "Be pavadinimo";
}

function buildHistoryAnalysisUrl(chat) {
    const chatId = encodeURIComponent(String(chat?._id || "history"));
    return `/chat?analysis=${chatId}&ts=${Date.now()}`;
}

export default function MainLayout() {
    const [historyOpen, setHistoryOpen] = useState(false);
    const [showLoginModal, setShowLoginModal] = useState(false);
    const [showRegisterModal, setShowRegisterModal] = useState(false);
    const [showPetProfileModal, setShowPetProfileModal] = useState(false);
    const [chatHistory, setChatHistory] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [activeTheme, setActiveTheme] = useState(() => localStorage.getItem("siteTheme") || "warm");
    const [isMobile, setIsMobile] = useState(
        typeof window !== "undefined" ? window.innerWidth <= 768 : false
    );
    const [isNavbarHidden, setIsNavbarHidden] = useState(false);
    const [lastScrollY, setLastScrollY] = useState(0);
    const [historySearch, setHistorySearch] = useState("");
    const [openMenuId, setOpenMenuId] = useState(null);
    const [renamingChatId, setRenamingChatId] = useState(null);
    const [renameValue, setRenameValue] = useState("");
    const [renameSaving, setRenameSaving] = useState(false);
    const [themeMenuOpen, setThemeMenuOpen] = useState(false);
    const [loginNotice, setLoginNotice] = useState("");
    const [user, setUser] = useState(() => getStoredUser());
    const [historyFiltersOpen, setHistoryFiltersOpen] = useState(false);
    const [historySelectedPetIndexes, setHistorySelectedPetIndexes] = useState([]);
    const [historyDateFilter, setHistoryDateFilter] = useState("all");
    const [historyExactDate, setHistoryExactDate] = useState("");
    const [openMenuPosition, setOpenMenuPosition] = useState({ top: 0, left: 0 });
    const [privacyPolicyAccepting, setPrivacyPolicyAccepting] = useState(false);
    const [privacyPolicyError, setPrivacyPolicyError] = useState("");
    const [mobileProfileMenuOpen, setMobileProfileMenuOpen] = useState(false);
    const [sidebarImageError, setSidebarImageError] = useState(false);

    const navigate = useNavigate();
    const location = useLocation();
    const needsPrivacyPolicyAcceptance = !!user && !user.privacyPolicyAccepted;

    function navigateWithChatEscape(nextPath, options = {}) {
        const targetPath = String(nextPath || "").trim();
        if (!targetPath) return;

        const historyAnalysis = options?.state?.historyAnalysis;
        if (historyAnalysis && typeof window !== "undefined") {
            try {
                sessionStorage.setItem(
                    CHAT_HISTORY_ANALYSIS_STORAGE_KEY,
                    JSON.stringify(historyAnalysis)
                );
            } catch {
                // Ignore storage failures and fall back to route state when possible.
            }
        }

        navigate(targetPath, options);
    }

    function openHistoryAnalysis(chat) {
        if (!chat) {
            return;
        }

        setHistoryOpen(false);
        setOpenMenuId(null);
        setRenamingChatId(null);
        setRenameValue("");
        setRenameSaving(false);

        if (typeof window !== "undefined") {
            try {
                sessionStorage.setItem(
                    CHAT_HISTORY_ANALYSIS_STORAGE_KEY,
                    JSON.stringify(chat)
                );
            } catch {
                // Ignore storage failures and fall back to route state if needed.
            }

            navigate(buildHistoryAnalysisUrl(chat), { state: { historyAnalysis: chat } });
            return;
        }

        navigate(buildHistoryAnalysisUrl(chat), { state: { historyAnalysis: chat } });
    }

    function selectTheme(themeId) {
        setActiveTheme(themeId);
        setThemeMenuOpen(false);
    }

    useEffect(() => {
        document.documentElement.setAttribute("data-theme", activeTheme);
        localStorage.setItem("siteTheme", activeTheme);
    }, [activeTheme]);

    useEffect(() => {
        if (user && !needsPrivacyPolicyAcceptance && user.profileCompleted === false) {
            setShowPetProfileModal(true);
        } else {
            setShowPetProfileModal(false);
        }
    }, [user, needsPrivacyPolicyAcceptance]);

    useEffect(() => {
        const lockScroll = needsPrivacyPolicyAcceptance || showPetProfileModal || showLoginModal || showRegisterModal || historyOpen;
        document.body.style.overflow = lockScroll ? "hidden" : "auto";
        return () => { document.body.style.overflow = "auto"; };
    }, [needsPrivacyPolicyAcceptance, showPetProfileModal, showLoginModal, showRegisterModal, historyOpen]);

    useEffect(() => {
        const mq = window.matchMedia("(max-width: 768px)");
        const sync = () => setIsMobile(mq.matches);
        sync();
        mq.addEventListener ? mq.addEventListener("change", sync) : mq.addListener(sync);
        return () => mq.removeEventListener ? mq.removeEventListener("change", sync) : mq.removeListener(sync);
    }, []);

    useEffect(() => {
        setHistoryOpen(false);
        setOpenMenuId(null);
        setRenamingChatId(null);
        setRenameValue("");
        setRenameSaving(false);
        setThemeMenuOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        if (!historyOpen) {
            setOpenMenuId(null);
            setRenamingChatId(null);
            setRenameValue("");
            setRenameSaving(false);
            setMobileProfileMenuOpen(false);
        }
    }, [historyOpen]);

    useEffect(() => {
        function handleAuthExpired() {
            setUser(null);
            setChatHistory([]);
            setHistoryOpen(false);
            setOpenMenuId(null);
            setRenamingChatId(null);
            setRenameValue("");
            setRenameSaving(false);
            setShowPetProfileModal(false);
            setShowRegisterModal(false);
            setLoginNotice("J\u016bs\u0173 sesija baig\u0117si. Prisijunkite i\u0161 naujo.");
            setShowLoginModal(true);
        }

        window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
        return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    }, []);

    useEffect(() => {
        function handleUserUpdated() {
            setUser(getStoredUser());
            setSidebarImageError(false);
        }

        window.addEventListener("user-updated", handleUserUpdated);
        window.addEventListener("storage", handleUserUpdated);

        return () => {
            window.removeEventListener("user-updated", handleUserUpdated);
            window.removeEventListener("storage", handleUserUpdated);
        };
    }, []);

    useEffect(() => {
        const token = localStorage.getItem("token");
        if (!token) return;

        let ignore = false;

        async function syncProfile() {
            try {
                const res = await apiFetch("/auth/profile", {
                    headers: { Authorization: `Bearer ${token}` },
                });
                const data = await res.json();

                if (!ignore && res.ok && data.user) {
                    localStorage.setItem("user", JSON.stringify(data.user));
                    setUser(data.user);
                }
            } catch {
                // Auth expiry is handled by apiFetch when the server returns 401.
            }
        }

        syncProfile();

        return () => {
            ignore = true;
        };
    }, []);

    async function handleAcceptPrivacyPolicy() {
        setPrivacyPolicyError("");
        const token = localStorage.getItem("token");

        if (!token) {
            setPrivacyPolicyError("Prisijunkite iš naujo, kad galėtumėte patvirtinti privatumo politiką.");
            return;
        }

        try {
            setPrivacyPolicyAccepting(true);
            const res = await apiFetch("/auth/accept-privacy-policy", {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
            });
            const data = await res.json();

            if (!res.ok || data.error) {
                setPrivacyPolicyError(data.error || "Nepavyko patvirtinti privatumo politikos.");
                return;
            }

            localStorage.setItem("user", JSON.stringify(data.user));
            setUser(data.user);
            setPrivacyPolicyError("");
        } catch {
            setPrivacyPolicyError("Serverio klaida.");
        } finally {
            setPrivacyPolicyAccepting(false);
        }
    }

    async function fetchHistory() {
        if (!user?.email) { setChatHistory([]); return; }

        const token = localStorage.getItem("token");
        if (!token) {
            setUser(null);
            setChatHistory([]);
            return;
        }

        try {
            setHistoryLoading(true);
            const res = await apiFetch("/analysisHistory", {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            const data = await res.json();
            if (!res.ok || data.error) { setChatHistory([]); return; }
            setChatHistory(data.analyses || []);
        } catch {
            setChatHistory([]);
        } finally {
            setHistoryLoading(false);
        }
    }

    async function handleDeleteAnalysis(id) {
        const confirmed = window.confirm("Ar tikrai norite ištrinti šią analizę?");
        if (!confirmed) return;

        try {
            const token = localStorage.getItem("token");

            const res = await apiFetch(`/analysisHistory/${id}`, {
                method: "DELETE",
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });

            const data = await res.json();

            if (!res.ok || data.error) {
                alert(data.error || "Nepavyko ištrinti analizės.");
                return;
            }

            setChatHistory((prev) => prev.filter((item) => item._id !== id));
            setOpenMenuId(null);
        } catch {
            alert("Nepavyko ištrinti analizės.");
        }
    }

    function startRenamingChat(chat) {
        setOpenMenuId(null);
        setRenamingChatId(chat._id);
        setRenameValue(getHistoryAnalysisDisplayTitle(chat));
    }

    function cancelRenamingChat() {
        setRenamingChatId(null);
        setRenameValue("");
        setRenameSaving(false);
    }

    async function handleRenameAnalysis(id) {
            const nextTitle = renameValue.trim().slice(0, 120);

        try {
            setRenameSaving(true);
            const token = localStorage.getItem("token");

            const res = await apiFetch(`/analysisHistory/${id}/title`, {
                method: "POST",
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ title: nextTitle }),
            });

            const data = await res.json();

            if (!res.ok || data.error) {
                setRenameSaving(false);
                alert(data.error || "Nepavyko pervadinti analizės.");
                return;
            }

            setChatHistory((prev) => prev.map((item) => (
                item._id === id
                    ? { ...item, title: data.analysis?.title ?? nextTitle }
                    : item
            )));
            cancelRenamingChat();
        } catch {
            alert("Nepavyko pervadinti analizės.");
            setRenameSaving(false);
        }
    }

    useEffect(() => {
        function handleClickOutside() {
            setOpenMenuId(null);
            setThemeMenuOpen(false);
        }

        window.addEventListener("click", handleClickOutside);
        return () => window.removeEventListener("click", handleClickOutside);
    }, []);

    useEffect(() => {
        function handleAnalysisCreated() { fetchHistory(); }
        window.addEventListener("analysis-created", handleAnalysisCreated);
        return () => window.removeEventListener("analysis-created", handleAnalysisCreated);
    }, [user?.email]);

    useEffect(() => { fetchHistory(); }, [user?.email]);

    useEffect(() => {
        if (!isMobile) {
            setIsNavbarHidden(false);
            return undefined;
        }

        function handleScroll() {
            const currentScrollY = window.scrollY;
            if (currentScrollY > lastScrollY && currentScrollY > 60) {
                setIsNavbarHidden(true);
            } else {
                setIsNavbarHidden(false);
            }
            setLastScrollY(currentScrollY);
        }
        window.addEventListener("scroll", handleScroll);
        return () => window.removeEventListener("scroll", handleScroll);
    }, [isMobile, lastScrollY]);

    useEffect(() => {
        if (historyOpen) {
            document.body.classList.add("history-open");
            document.documentElement.classList.add("history-open");
        } else {
            document.body.classList.remove("history-open");
            document.documentElement.classList.remove("history-open");
        }

        return () => {
            document.body.classList.remove("history-open");
            document.documentElement.classList.remove("history-open");
        };
    }, [historyOpen]);

    const isBlurred = needsPrivacyPolicyAcceptance || showLoginModal || showRegisterModal || showPetProfileModal;

    const displayName = user?.name?.trim() || user?.email?.split("@")[0] || "Naudotojas";
    const userInitials = displayName.charAt(0).toUpperCase();
    const profileImage = user?.profileImage || "";
    const hasSidebarProfileImage = !!profileImage && !sidebarImageError;
    const activeThemeLabel = THEMES.find((theme) => theme.id === activeTheme)?.label || "Tamsi";

    const filteredHistory = chatHistory.filter((chat) => {
        const query = historySearch.trim().toLowerCase();

        const title = getHistoryAnalysisDisplayTitle(chat).toLowerCase();
        const inputText = String(chat.inputText || "").toLowerCase();
        const ocrText = String(chat.ocrText || "").toLowerCase();

        const matchesSearch =
            !query ||
            title.includes(query) ||
            inputText.includes(query) ||
            ocrText.includes(query);

        return matchesSearch && matchesPetFilter(chat) && matchesDateFilter(chat);
    });

    function renderThemePicker(extraClassName = "") {
        return (
            <div
                className={`themeMenuWrap ${extraClassName}`.trim()}
                onClick={(e) => e.stopPropagation()}
            >
                <button
                    type="button"
                    className={`themeToggleBtn ${themeMenuOpen ? "active" : ""}`}
                    onClick={() => setThemeMenuOpen((prev) => !prev)}
                    aria-label="Keisti temą"
                    aria-expanded={themeMenuOpen}
                >
                    <span>Tema: {activeThemeLabel}</span>
                    <span className={`themeToggleChevron ${themeMenuOpen ? "open" : ""}`} aria-hidden="true" />
                </button>

                {themeMenuOpen && (
                    <div className="themeDropdown">
                        {THEMES.map((theme) => (
                            <button
                                key={theme.id}
                                type="button"
                                className={`themeOption ${activeTheme === theme.id ? "active" : ""}`}
                                onClick={() => selectTheme(theme.id)}
                            >
                                {theme.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        );
    }

    const userPets = Array.isArray(user?.pets) ? user.pets : [];

    function petTypeLabel(type) {
        if (type === "suo") return "šuo";
        if (type === "kate") return "katė";
        return type || "augintinis";
    }

    function petFilterLabel(pet, index) {
        const name = String(pet?.name || "").trim() || `Augintinis ${index + 1}`;
        return `${name} (${petTypeLabel(pet?.type)})`;
    }

    function toggleHistoryPetFilter(index) {
        const indexKey = String(index);

        setHistorySelectedPetIndexes((prev) => {
            if (prev.includes(indexKey)) {
                return prev.filter((value) => value !== indexKey);
            }

            return [...prev, indexKey];
        });
    }

    function clearHistoryFilters() {
        setHistorySelectedPetIndexes([]);
        setHistoryDateFilter("all");
        setHistoryExactDate("");
    }

    function matchesDateFilter(chat) {
        if (historyDateFilter === "all") return true;

        const createdAt = new Date(chat.createdAt);
        if (Number.isNaN(createdAt.getTime())) return false;

        const now = new Date();
        const start = new Date();

        if (historyDateFilter === "today") {
            return createdAt.toDateString() === now.toDateString();
        }

        if (historyDateFilter === "week") {
            start.setDate(now.getDate() - 7);
            return createdAt >= start;
        }

        if (historyDateFilter === "month") {
            start.setMonth(now.getMonth() - 1);
            return createdAt >= start;
        }

        if (historyDateFilter === "exact") {
            if (!historyExactDate) return true;

            const selectedDate = new Date(historyExactDate);
            return createdAt.toDateString() === selectedDate.toDateString();
        }

        return true;
    }

    function matchesPetFilter(chat) {
        if (historySelectedPetIndexes.length === 0) return true;

        if (chat.petScope === "all") return true;

        const selectedIndexes = Array.isArray(chat.selectedPetIndexes)
            ? chat.selectedPetIndexes.map((value) => String(value))
            : [];

        return historySelectedPetIndexes.some((index) => selectedIndexes.includes(String(index)));
    }

    const hasActiveHistoryFilters =
        historySelectedPetIndexes.length > 0 ||
        historyDateFilter !== "all" ||
        !!historyExactDate;

    return (
        <div className="site homeSite">

            <div className={`historyPanel ${historyOpen ? "open" : ""}`}>
                <div className="historyPanelHeader">
                    <h3>Senesni pokalbiai</h3>

                    <button
                        type="button"
                        className="menuToggle historyPanelToggle"
                        onClick={() => setHistoryOpen(false)}
                        aria-label="Uždaryti istoriją"
                    >
                        <span className="menuIcon">☰</span>
                    </button>
                </div>
                <div className="historyPanelContent">
                    {user && !historyLoading && chatHistory.length > 0 && (
                        <div className="historySearchWrap">
                            <input
                                type="text"
                                className="historySearchInput"
                                placeholder="Ieškoti..."
                                value={historySearch}
                                onChange={(e) => setHistorySearch(e.target.value)}
                            />

                            {(
                                <button
                                    type="button"
                                    className="historySearchClear"
                                    onClick={() => setHistorySearch("")}
                                    aria-label="Išvalyti paiešką"
                                >
                                    ✕
                                </button>
                            )}
                        </div>
                    )}
                    {user && !historyLoading && chatHistory.length > 0 && (
                        <div className="historyFiltersWrap">
                            <button
                                type="button"
                                className={`historyFilterToggle ${historyFiltersOpen ? "open" : ""} ${hasActiveHistoryFilters ? "active" : ""}`}
                                onClick={() => setHistoryFiltersOpen((prev) => !prev)}
                            >
                                <span>Filtruoti</span>
                                {hasActiveHistoryFilters && (
                                    <span className="historyFilterBadge">
                    {historySelectedPetIndexes.length + (historyDateFilter !== "all" ? 1 : 0)}
                                    </span>
                                )}
                            </button>

                            {historyFiltersOpen && (
                                <div className="historyFiltersPanel">
                                    <div className="historyFilterGroup">
                                        <div className="historyFilterTitle">Pagal datą</div>

                                        <select
                                            className="historyFilterSelect"
                                            value={historyDateFilter}
                                            onChange={(e) => {
                                                setHistoryDateFilter(e.target.value);

                                                if (e.target.value !== "exact") {
                                                    setHistoryExactDate("");
                                                }
                                            }}
                                        >
                                            <option value="all">Visos datos</option>
                                            <option value="today">Šiandien</option>
                                            <option value="week">Paskutinės 7 dienos</option>
                                            <option value="month">Paskutinis mėnuo</option>
                                            <option value="exact">Tiksli data</option>
                                        </select>

                                        {historyDateFilter === "exact" && (
                                            <div className="dateInputWrap">
                                                {!historyExactDate && (
                                                    <span className="datePlaceholder">dd/mm/yyyy</span>
                                                )}

                                                <input
                                                    type="date"
                                                    className="historyFilterDateInput"
                                                    value={historyExactDate}
                                                    onChange={(e) => setHistoryExactDate(e.target.value)}
                                                />
                                            </div>
                                        )}
                                    </div>

                                    {userPets.length > 0 && (
                                        <div className="historyFilterGroup">
                                            <div className="historyFilterTitle">Pagal augintinį</div>

                                            <div className="historyPetFilterList">
                                                {userPets.map((pet, index) => (
                                                    <label
                                                        key={`${pet?.name || "pet"}-${index}`}
                                                        className="historyPetFilterOption"
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={historySelectedPetIndexes.includes(String(index))}
                                                            onChange={() => toggleHistoryPetFilter(index)}
                                                        />
                                                        <span>{petFilterLabel(pet, index)}</span>
                                                    </label>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {hasActiveHistoryFilters && (
                                        <button
                                            type="button"
                                            className="historyFilterClearBtn"
                                            onClick={clearHistoryFilters}
                                        >
                                            Išvalyti filtrus
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                    <div className="historyList">
                        {!user && (
                            <div className="historyItem" style={{ cursor: "default" }}>
                                Prisijunkite, kad matytumėte analizių istoriją
                            </div>
                        )}
                        {user && historyLoading && (
                            <div className="historyItem" style={{ cursor: "default" }}>Kraunama...</div>
                        )}
                        {user && !historyLoading && chatHistory.length === 0 && (
                            <div className="historyItem" style={{ cursor: "default" }}>Analizių dar nėra</div>
                        )}
                        {user && !historyLoading && filteredHistory.length === 0 && chatHistory.length > 0 && (
                            <div className="historyItem" style={{ cursor: "default" }}>
                                Nėra analizių, atitinkančių paieškos kriterijus ar filtrus
                            </div>
                        )}
                        {user && !historyLoading && filteredHistory.map((chat) => (
                            <div key={chat._id} className="historyItem historyItemRow">
                                {renamingChatId === chat._id ? (
                                    <div
                                        className="historyItemRenameWrap"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        <input
                                            type="text"
                                            className="historyItemRenameInput"
                                            value={renameValue}
                                            onChange={(e) => setRenameValue(e.target.value)}
                                            maxLength={120}
                                            autoFocus
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter") {
                                                    e.preventDefault();
                                                    handleRenameAnalysis(chat._id);
                                                }

                                                if (e.key === "Escape") {
                                                    e.preventDefault();
                                                    cancelRenamingChat();
                                                }
                                            }}
                                        />

                                        <div className="historyItemRenameActions">
                                            <button
                                                type="button"
                                                className="historyItemRenameBtn"
                                                onClick={() => handleRenameAnalysis(chat._id)}
                                                disabled={renameSaving}
                                            >
                                                Išsaugoti
                                            </button>

                                            <button
                                                type="button"
                                                className="historyItemRenameBtn secondary"
                                                onClick={cancelRenamingChat}
                                                disabled={renameSaving}
                                            >
                                                Atšaukti
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <button
                                        className="historyItemText"
                                        type="button"
                                        onClick={() => openHistoryAnalysis(chat)}
                                        title={getHistoryAnalysisDisplayTitle(chat)}
                                    >
                                        {getHistoryAnalysisDisplayTitle(chat)}
                                    </button>
                                )}

                                <div className="historyItemMenuWrap">
                                    <button
                                        className="historyItemMenuBtn"
                                        type="button"
                                        aria-label="Daugiau veiksmų"
                                        disabled={renamingChatId === chat._id}
                                        onClick={(e) => {
                                            e.stopPropagation();

                                            const rect = e.currentTarget.getBoundingClientRect();
                                            const dropdownHeight = 96;
                                            const dropdownWidth = 150;
                                            const spaceBelow = window.innerHeight - rect.bottom;

                                            const shouldOpenUp = spaceBelow < dropdownHeight + 20;

                                            setOpenMenuPosition({
                                                top: shouldOpenUp
                                                    ? rect.top - dropdownHeight - 8
                                                    : rect.bottom + 8,
                                                left: rect.right - dropdownWidth,
                                            });

                                            setOpenMenuId((prev) => (prev === chat._id ? null : chat._id));
                                        }}
                                    >
                                        ⋯
                                    </button>

                                    {openMenuId === chat._id && (
                                        <div
                                            className="historyItemDropdown"
                                            style={{
                                                top: openMenuPosition.top,
                                                left: openMenuPosition.left,
                                            }}
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <button
                                                type="button"
                                                className="historyItemDropdownBtn"
                                                onClick={() => startRenamingChat(chat)}
                                            >
                                                Pervadinti
                                            </button>

                                            <button
                                                type="button"
                                                className="historyItemDropdownBtn danger"
                                                onClick={() => handleDeleteAnalysis(chat._id)}
                                            >
                                                Ištrinti
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>


                </div>

                <div className="historyPanelFooter">
                    {user ? (
                        <div className="sidebarAccountSection">
                            <div className="sidebarAccountRow">
                                <button
                                    type="button"
                                    className="sidebarProfileCard"
                                    onClick={() => {
                                        if (isMobile) {
                                            setMobileProfileMenuOpen((prev) => !prev);
                                            return;
                                        }

                                        setHistoryOpen(false);
                                        navigateWithChatEscape("/profile");
                                    }}
                                >
                                    <div className="sidebarProfileAvatar">
                                        {hasSidebarProfileImage ? (
                                            <img
                                                src={getApiAssetUrl(user.profileImage)}
                                                alt="Profilio nuotrauka"
                                                className="sidebarProfileAvatarImage"
                                                onError={() => setSidebarImageError(true)}
                                            />
                                        ) : (
                                            userInitials
                                        )}
                                    </div>

                                    <div className="sidebarProfileInfo">
                                        <div className="sidebarProfileName">{displayName}</div>
                                        <div className="sidebarProfileEmail">{user.email}</div>
                                    </div>
                                </button>

                                <button
                                    className="loginBtn sidebarLogoutBtn"
                                    type="button"
                                    onClick={() => {
                                        localStorage.removeItem("token");
                                        localStorage.removeItem("user");
                                        setUser(null);
                                        setChatHistory([]);
                                        setHistoryOpen(false);
                                        setLoginNotice("");
                                        navigateWithChatEscape("/");
                                        window.location.reload();
                                    }}
                                >
                                    Atsijungti
                                </button>
                            </div>

                            {isMobile && mobileProfileMenuOpen && (
                                <div className="mobileProfileMenu">

                                    <button
                                        className={`mobileProfileMenuItem ${location.pathname === "/profile" ? "active" : ""}`}
                                        type="button"
                                        onClick={() => {
                                            setHistoryOpen(false);
                                            setMobileProfileMenuOpen(false);
                                            navigateWithChatEscape("/profile");
                                        }}
                                    >
                                        Profilis
                                    </button>

                                    <button
                                        className={`mobileProfileMenuItem ${location.pathname === "/plans" ? "active" : ""}`}
                                        type="button"
                                        onClick={() => {
                                            setHistoryOpen(false);
                                            setMobileProfileMenuOpen(false);
                                            navigateWithChatEscape("/plans");
                                        }}
                                    >
                                        Planai
                                    </button>

                                    <div className="mobileProfileMenuDivider" />

                                    {getVisiblePanelPages(user)
                                        .filter((page) => page.path !== "/plans")
                                        .sort((a, b) => {
                                            if (a.path === "/admin") return 1;
                                            if (b.path === "/admin") return -1;
                                            return 0;
                                        })
                                        .map((page) => (
                                            <button
                                                key={page.id}
                                                className={`mobileProfileMenuItem ${location.pathname === page.path ? "active" : ""}`}
                                                type="button"
                                                onClick={() => {
                                                    setHistoryOpen(false);
                                                    setMobileProfileMenuOpen(false);
                                                    navigateWithChatEscape(page.path);
                                                }}
                                            >
                                                {page.label}
                                            </button>
                                        ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="panelAuthActions">
                            <button
                                className="loginBtn panelLoginBtn"
                                type="button"
                                onClick={() => {
                                    setHistoryOpen(false);
                                    setLoginNotice("");
                                    setShowLoginModal(true);
                                }}
                            >
                                Prisijungti
                            </button>
                            <button
                                className="loginBtn panelLoginBtn panelRegisterBtn"
                                type="button"
                                onClick={() => {
                                    setHistoryOpen(false);
                                    setLoginNotice("");
                                    setShowRegisterModal(true);
                                }}
                            >
                                Registruotis
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {historyOpen && (
                <div
                    className="historyOverlay"
                    onClick={() => setHistoryOpen(false)}
                />
            )}

            <div className={`homeMain ${historyOpen ? "shifted" : ""}`}>
                <div className={isBlurred ? "pageBlurred" : ""}>

                    <header className={`navbar homeNavbar ${isNavbarHidden ? "hidden" : ""}`}>
                        <div className="navbarInner homeNavbarInner">
                            <div className={`navLeft ${historyOpen && !isMobile ? "shifted" : ""}`}>
                                {!historyOpen && (
                                    <button
                                        className={`menuToggle navMenuToggle ${historyOpen ? "isHidden" : ""}`}
                                        type="button"
                                        onClick={() => setHistoryOpen((prev) => !prev)}
                                        aria-label="Atidaryti istoriją"
                                    >
                                        <span className="menuIcon">☰</span>
                                    </button>
                                )}

                                <button
                                    className="navLogo"
                                    type="button"
                                    onClick={() => navigateWithChatEscape("/")}
                                    aria-label="Grįžti į pradžią"
                                >
                                    <img
                                        src={logo}
                                        alt="Logo"
                                        className="navLogoImg"
                                    />

                                    <span className="navBrandName">Milo&amp;Luna</span>
                                </button>
                            </div>

                            <div className="navRight">
                                {!isMobile && (
                                    <nav className="tabs compactTabs">
                                        {getVisibleTabs(user).map((tab) => (
                                            <button
                                                key={tab.id}
                                                className={`tabButton compactTabButton ${location.pathname === tab.path ? "active" : ""}`}
                                                onClick={() => navigateWithChatEscape(tab.path)}
                                                type="button"
                                            >
                                                {tab.label}
                                            </button>
                                        ))}
                                    </nav>
                                )}

                                {isMobile && (
                                    renderThemePicker("themeMenuMobile")
                                )}
                            </div>
                        </div>
                    </header>

                    <Outlet />
                </div>
            </div>

            {needsPrivacyPolicyAcceptance && (
                <div className="loginModalOverlay privacyPolicyBlockingOverlay">
                    <PrivacyPolicyModal
                        title="Privatumo politikos patvirtinimas"
                        intro="Jūsų paskyra buvo sukurta anksčiau, todėl prieš tęsiant reikia susipažinti su privatumo politika ir ją patvirtinti."
                        required
                        canClose={false}
                        onAccept={handleAcceptPrivacyPolicy}
                        accepting={privacyPolicyAccepting}
                        error={privacyPolicyError}
                    />
                </div>
            )}

            {showLoginModal && (
                <div
                    className="loginModalOverlay"
                    onClick={() => {
                        setLoginNotice("");
                        setShowLoginModal(false);
                    }}
                >
                    <Login
                        onClose={() => {
                            setUser(getStoredUser());
                            setLoginNotice("");
                            setShowLoginModal(false);
                        }}
                        notice={loginNotice}
                        onOpenRegister={() => setShowRegisterModal(true)}
                    />
                </div>
            )}

            {showPetProfileModal && user && (
                <div className="loginModalOverlay petModalOverlay">
                    <PetProfileModal
                        user={user}
                        onComplete={(updatedUser) => {
                            localStorage.setItem("user", JSON.stringify(updatedUser));
                            setShowPetProfileModal(false);
                            window.location.reload();
                        }}
                    />
                </div>
            )}

            {showRegisterModal && (
                <div className="loginModalOverlay" onClick={() => setShowRegisterModal(false)}>
                    <Register
                        onClose={() => setShowRegisterModal(false)}
                        onOpenLogin={() => setShowLoginModal(true)}
                    />
                </div>
            )}

            {}
            {!isMobile && (
                <div className="themeSwitcher">
                    {renderThemePicker()}
                </div>
            )}
        </div>
    );
}
