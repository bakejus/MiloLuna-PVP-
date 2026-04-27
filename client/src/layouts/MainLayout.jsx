import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import "../styles/App.css";
import Login from "../pages/Login/Login.jsx";
import Register from "../pages/Register/Register.jsx";
import PetProfileModal from "../pages/PetProfile/PetProfile.jsx";
import logo from "../assets/logo.jpg";

const THEMES = ["warm", "pastel", "gray"];

const tabs = [
    { id: "faq", label: "DUK", path: "/faq" },
    { id: "plans", label: "Planai", path: "/plans" },
    { id: "sources", label: "Šaltiniai", path: "/sources" },
    { id: "aboutus", label: "Apie mus", path: "/aboutus" },
];

const panelPages = [
    { id: "faq", label: "DUK", path: "/faq" },
    { id: "plans", label: "Planai", path: "/plans" },
    { id: "aboutus", label: "Apie mus", path: "/aboutus" },
];

function getChatTitle(inputText) {
    if (!inputText || typeof inputText !== "string") return "Be pavadinimo";
    const words = inputText.trim().split(/\s+/).slice(0, 5);
    return words.join(" ") + (inputText.trim().split(/\s+/).length > 5 ? "..." : "");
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

    const navigate = useNavigate();
    const location = useLocation();
    const user = JSON.parse(localStorage.getItem("user") || "null");

    function cycleTheme() {
        setActiveTheme((current) => {
            const idx = THEMES.indexOf(current);
            return THEMES[(idx + 1) % THEMES.length];
        });
    }

    useEffect(() => {
        document.documentElement.setAttribute("data-theme", activeTheme);
        localStorage.setItem("siteTheme", activeTheme);
    }, [activeTheme]);

    useEffect(() => {
        if (user && user.profileCompleted === false) {
            setShowPetProfileModal(true);
        } else {
            setShowPetProfileModal(false);
        }
    }, [user]);

    useEffect(() => {
        const lockScroll = showPetProfileModal || showLoginModal || showRegisterModal || historyOpen;
        document.body.style.overflow = lockScroll ? "hidden" : "auto";
        return () => { document.body.style.overflow = "auto"; };
    }, [showPetProfileModal, showLoginModal, showRegisterModal, historyOpen]);

    useEffect(() => {
        const mq = window.matchMedia("(max-width: 768px)");
        const sync = () => setIsMobile(mq.matches);
        sync();
        mq.addEventListener ? mq.addEventListener("change", sync) : mq.addListener(sync);
        return () => mq.removeEventListener ? mq.removeEventListener("change", sync) : mq.removeListener(sync);
    }, []);

    useEffect(() => {
        setHistoryOpen(false);
    }, [location.pathname]);

    async function fetchHistory() {
        if (!user?.email) { setChatHistory([]); return; }
        try {
            setHistoryLoading(true);
            const token = localStorage.getItem("token");
            const res = await fetch("/analysisHistory", {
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

            const res = await fetch(`/analysisHistory/${id}`, {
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

    useEffect(() => {
        function handleClickOutside() {
            setOpenMenuId(null);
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

    const isBlurred = showLoginModal || showRegisterModal || showPetProfileModal;

    const displayName = user?.name?.trim() || user?.email?.split("@")[0] || "Naudotojas";
    const userInitials = displayName.charAt(0).toUpperCase();

    const filteredHistory = chatHistory.filter((chat) => {
        const query = historySearch.trim().toLowerCase();
        if (!query) return true;

        const title = String(chat.title || "").toLowerCase();
        const ocrText = String(chat.ocrText || "").toLowerCase();

        return title.includes(query) || ocrText.includes(query);
    });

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
                                Nieko nerasta
                            </div>
                        )}
                        {user && !historyLoading && filteredHistory.map((chat) => (
                            <div key={chat._id} className="historyItem historyItemRow">
                                <button
                                    className="historyItemText"
                                    type="button"
                                    onClick={() => {
                                        setHistoryOpen(false);
                                        setOpenMenuId(null);
                                        navigate("/chat", { state: { historyAnalysis: chat } });
                                    }}
                                    title={chat.title || getChatTitle(chat.inputText)}
                                >
                                    {chat.title || getChatTitle(chat.inputText)}
                                </button>

                                <div className="historyItemMenuWrap">
                                    <button
                                        className="historyItemMenuBtn"
                                        type="button"
                                        aria-label="Daugiau veiksmų"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setOpenMenuId((prev) => (prev === chat._id ? null : chat._id));
                                        }}
                                    >
                                        ⋯
                                    </button>

                                    {openMenuId === chat._id && (
                                        <div
                                            className="historyItemDropdown"
                                            onClick={(e) => e.stopPropagation()}
                                        >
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

                    <div className="panelPagesSection">
                        {isMobile && panelPages.map((page) => (
                            <button
                                key={page.id}
                                className={`historyItem panelPageItem ${location.pathname === page.path ? "active" : ""}`}
                                type="button"
                                onClick={() => {
                                    setHistoryOpen(false);
                                    navigate(page.path);
                                }}
                            >
                                {page.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="historyPanelFooter">
                    {user ? (
                        <div className="sidebarAccountRow">
                            <button
                                type="button"
                                className="sidebarProfileCard"
                                onClick={() => {
                                    setHistoryOpen(false);
                                    navigate("/profile");
                                }}
                            >
                                <div className="sidebarProfileAvatar">
                                    {userInitials}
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
                                    setHistoryOpen(false);
                                    navigate("/");
                                    window.location.reload();
                                }}
                            >
                                Atsijungti
                            </button>
                        </div>
                    ) : (
                        <button
                            className="loginBtn panelLoginBtn"
                            type="button"
                            onClick={() => {
                                setHistoryOpen(false);
                                setShowLoginModal(true);
                            }}
                        >
                            Prisijungti
                        </button>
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
                                    onClick={() => navigate("/")}
                                    aria-label="Grįžti į pradžią"
                                >
                                    <img
                                        src={logo}
                                        alt="Logo"
                                        className="navLogoImg"
                                    />
                                </button>
                            </div>

                            <div className="navRight">
                                {!isMobile && (
                                    <nav className="tabs compactTabs">
                                        {tabs.map((tab) => (
                                            <button
                                                key={tab.id}
                                                className={`tabButton compactTabButton ${location.pathname === tab.path ? "active" : ""}`}
                                                onClick={() => navigate(tab.path)}
                                                type="button"
                                            >
                                                {tab.label}
                                            </button>
                                        ))}
                                    </nav>
                                )}

                                {isMobile && (
                                    <button
                                        type="button"
                                        className="themeToggleBtn"
                                        onClick={cycleTheme}
                                        aria-label="Keisti temą"
                                    >
                                        Tema
                                    </button>
                                )}
                            </div>
                        </div>
                    </header>

                    <Outlet />
                </div>
            </div>

            {showLoginModal && (
                <div className="loginModalOverlay" onClick={() => setShowLoginModal(false)}>
                    <Login
                        onClose={() => setShowLoginModal(false)}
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
                    <button
                        type="button"
                        className="themeToggleBtn"
                        onClick={cycleTheme}
                        aria-label="Keisti temą"
                    >
                        Tema
                    </button>
                </div>
            )}
        </div>
    );
}
