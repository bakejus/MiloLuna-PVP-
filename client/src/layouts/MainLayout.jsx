import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import "../styles/App.css";

import Login from "../pages/Login/Login.jsx";
import Register from "../pages/Register/Register.jsx";
import PetProfileModal from "../pages/PetProfile/PetProfile.jsx";

const tabs = [
    { id: "faq", label: "DUK", path: "/faq" },
    { id: "sources", label: "Šaltiniai", path: "/sources" },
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
    const [themeMenuOpen, setThemeMenuOpen] = useState(false);
    const [activeTheme, setActiveTheme] = useState(() => localStorage.getItem("siteTheme") || "warm");

    const navigate = useNavigate();
    const location = useLocation();
    const user = JSON.parse(localStorage.getItem("user") || "null");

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

        if (modalOpen) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "auto";
        }

        return () => {
            document.body.style.overflow = "auto";
        };
    }, [showPetProfileModal, showLoginModal, showRegisterModal]);

    async function fetchHistory() {
        if (!user?.email) {
            setChatHistory([]);
            return;
        }

        try {
            setHistoryLoading(true);

            const token = localStorage.getItem("token");
            const res = await fetch("/analysisHistory", {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });

            const data = await res.json();

            if (!res.ok || data.error) {
                console.error("History fetch error:", data.error || res.status);
                setChatHistory([]);
                return;
            }

            setChatHistory(data.analyses || []);
        } catch (err) {
            console.error("History fetch failed:", err);
            setChatHistory([]);
        } finally {
            setHistoryLoading(false);
        }
    }

    useEffect(() => {
        function handleAnalysisCreated() {
            fetchHistory();
        }

        window.addEventListener("analysis-created", handleAnalysisCreated);

        return () => {
            window.removeEventListener("analysis-created", handleAnalysisCreated);
        };
    }, [user?.email]);

    useEffect(() => {
        fetchHistory();
    }, [user?.email]);

    useEffect(() => {
        setThemeMenuOpen(false);
    }, [location.pathname]);

    return (
        <div className="site homeSite">
            {/* LEFT SIDEBAR */}
            <aside className="leftSidebar">
                <div className="sidebarTop">
                    <div className="profileAvatar">
                        <svg
                            className="profileAvatarIcon"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                        >
                            <path d="M12 12a4.5 4.5 0 1 0-4.5-4.5A4.5 4.5 0 0 0 12 12Zm0 2.25c-4.14 0-7.5 2.52-7.5 5.63 0 .34.28.62.62.62h13.76c.34 0 .62-.28.62-.62 0-3.11-3.36-5.63-7.5-5.63Z" />
                        </svg>
                    </div>

                    <button
                        className="menuToggle"
                        type="button"
                        onClick={() => setHistoryOpen(!historyOpen)}
                    >
                        <span className="menuIcon">☰</span>
                    </button>
                </div>

                <div className="sidebarBottom">
                    {user ? (
                        <button
                            className="loginBtn"
                            onClick={() => {
                                localStorage.removeItem("token");
                                localStorage.removeItem("user");
                                navigate("/");
                                window.location.reload();
                            }}
                            type="button"
                        >
                            Atsijungti
                        </button>
                    ) : (
                        <button
                            className="loginBtn"
                            onClick={() => setShowLoginModal(true)}
                            type="button"
                        >
                            Prisijungti
                        </button>
                    )}
                </div>
            </aside>

            {/* CHAT HISTORY */}
            <div className={`historyPanel ${historyOpen ? "open" : ""}`}>
                <div className="historyPanelHeader">
                    <h3>Senesni pokalbiai</h3>
                    <button
                        type="button"
                        className="closeHistoryBtn"
                        onClick={() => setHistoryOpen(false)}
                    >
                        ✕
                    </button>
                </div>

                <div className="historyList">
                    {!user && (
                        <div className="historyItem" style={{ cursor: "default" }}>
                            Prisijunkite, kad matytumėte analizių istoriją
                        </div>
                    )}

                    {user && historyLoading && (
                        <div className="historyItem" style={{ cursor: "default" }}>
                            Kraunama...
                        </div>
                    )}

                    {user && !historyLoading && chatHistory.length === 0 && (
                        <div className="historyItem" style={{ cursor: "default" }}>
                            Analizių dar nėra
                        </div>
                    )}

                    {user && !historyLoading && chatHistory.map((chat) => (
                        <button
                            key={chat._id}
                            className="historyItem"
                            type="button"
                            onClick={() => {
                                setHistoryOpen(false);
                                navigate("/chat", {
                                    state: {
                                        historyAnalysis: chat,
                                    },
                                });
                            }}
                        >
                            {chat.title || getChatTitle(chat.inputText)}
                        </button>
                    ))}
                </div>
            </div>

            {/* MAIN CONTENT */}
            <div className={`homeMain ${historyOpen ? "shifted" : ""}`}>
                <div className={(showLoginModal || showRegisterModal || showPetProfileModal) ? "pageBlurred" : ""}>
                    <header className="navbar homeNavbar">
                        <div className="navbarInner homeNavbarInner">
                            <div
                                className="brand brandClickable"
                                onClick={() => navigate("/")}
                            >
                                Šunų maisto faktų tikrintojas
                            </div>

                            <div className="navRight">
                                <nav className="tabs compactTabs">
                                    {tabs.map((tab) => (
                                        <button
                                            key={tab.id}
                                            className={`tabButton compactTabButton ${
                                                location.pathname === tab.path ? "active" : ""
                                            }`}
                                            onClick={() => navigate(tab.path)}
                                            type="button"
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </nav>

                                <div className="logoBox">LOGO</div>
                            </div>
                        </div>
                    </header>

                    <Outlet />
                </div>
            </div>

            {/* LOGIN MODAL */}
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

            <div className="themeSwitcher">
                {themeMenuOpen && (
                    <div className="themeSwitcherPanel">
                        <button
                            type="button"
                            className={`themeOption ${activeTheme === "warm" ? "active" : ""}`}
                            onClick={() => setActiveTheme("warm")}
                        >
                            Karamelė
                        </button>
                        <button
                            type="button"
                            className={`themeOption ${activeTheme === "pastel" ? "active" : ""}`}
                            onClick={() => setActiveTheme("pastel")}
                        >
                            Pastelė
                        </button>
                        <button
                            type="button"
                            className={`themeOption ${activeTheme === "gray" ? "active" : ""}`}
                            onClick={() => setActiveTheme("gray")}
                        >
                            Pilka
                        </button>
                    </div>
                )}

                <button
                    type="button"
                    className="themeToggleBtn"
                    onClick={() => setThemeMenuOpen((current) => !current)}
                    aria-expanded={themeMenuOpen}
                    aria-label="Keisti svetainės temą"
                >
                    Tema
                </button>
            </div>
        </div>
    );
}
