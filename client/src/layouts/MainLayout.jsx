import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import "../styles/App.css";
import Login from "../pages/Login/Login.jsx";
import Register from "../pages/Register/Register.jsx";
import PetProfileModal from "../pages/PetProfile/PetProfile.jsx";
import logo from "../assets/logo.png";

const THEMES = ["warm", "pastel", "gray"];

const tabs = [
    { id: "faq", label: "DUK", path: "/faq" },
    { id: "sources", label: "Šaltiniai", path: "/sources" },
    { id: "aboutus", label: "Apie mus", path: "/aboutus" },
];

const panelPages = [
    { id: "faq", label: "DUK", path: "/faq" },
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
        const modalOpen = showPetProfileModal || showLoginModal || showRegisterModal;
        document.body.style.overflow = modalOpen ? "hidden" : "auto";
        return () => { document.body.style.overflow = "auto"; };
    }, [showPetProfileModal, showLoginModal, showRegisterModal]);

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
        } catch (err) {
            setChatHistory([]);
        } finally {
            setHistoryLoading(false);
        }
    }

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

    const isBlurred = showLoginModal || showRegisterModal || showPetProfileModal;

    return (
        <div className="site homeSite">

            <div className={`historyPanel ${historyOpen ? "open" : ""}`}>
                <div className="historyPanelHeader">
                    <h3>Senesni pokalbiai</h3>
                    <button type="button" className="closeHistoryBtn" onClick={() => setHistoryOpen(false)}>
                        ✕
                    </button>
                </div>
                <div className="historyPanelContent">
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
                        {user && !historyLoading && chatHistory.map((chat) => (
                            <button
                                key={chat._id}
                                className="historyItem"
                                type="button"
                                onClick={() => {
                                    setHistoryOpen(false);
                                    navigate("/chat", { state: { historyAnalysis: chat } });
                                }}
                            >
                                {chat.title || getChatTitle(chat.inputText)}
                            </button>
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
                        <button
                            className="loginBtn panelLoginBtn"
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

            <div className={`homeMain ${historyOpen ? "shifted" : ""}`}>
                <div className={isBlurred ? "pageBlurred" : ""}>

                    <header className={`navbar homeNavbar ${isNavbarHidden ? "hidden" : ""}`}>
                        <div className="navbarInner homeNavbarInner">
                            <div className={`navLeft ${historyOpen && !isMobile ? "shifted" : ""}`}>
                                <button
                                    className="menuToggle navMenuToggle"
                                    type="button"
                                    onClick={() => setHistoryOpen(!historyOpen)}
                                    aria-label="Atidaryti istoriją"
                                >
                                    <span className="menuIcon">☰</span>
                                </button>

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
