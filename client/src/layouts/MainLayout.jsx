import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import "../styles/App.css";

import Login from "../pages/Login/Login.jsx";
import Register from "../pages/Register/Register.jsx";
import PetProfileModal from "../pages/PetProfile/PetProfile.jsx"

const tabs = [
    { id: "faq", label: "DUK", path: "/faq" },
    { id: "sources", label: "Šaltiniai", path: "/sources" },
    { id: "aboutus", label: "Apie mus", path: "/aboutus" },
];

const mockChatHistory = [
    "Analizė #1",
    "Konservų sudėties tikrinimas",
    "Sauso maisto palyginimas",
    "Natūralaus maisto claim analizė",
];

export default function MainLayout() {
    const [historyOpen, setHistoryOpen] = useState(false);
    const [showLoginModal, setShowLoginModal] = useState(false);
    const [showRegisterModal, setShowRegisterModal] = useState(false);
    const [showPetProfileModal, setShowPetProfileModal] = useState(false);

    const navigate = useNavigate();
    const location = useLocation();
    const user = JSON.parse(localStorage.getItem("user") || "null");

    // tikrina, ar uzpildyta gyvunu anketa, jeigu ne - rodo modala
    useEffect(() => {
        if (user && user.profileCompleted === false) {
            setShowPetProfileModal(true);
        } else {
            setShowPetProfileModal(false);
        }
    }, [user]);

    // kai atidarytas modalas, uzblokuoti scrolla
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

    return (
        <div className="site homeSite">
            {/* LEFT SIDEBAR */}
            <aside className="leftSidebar">
                <div className="sidebarTop">
                    <div className="profileAvatar">
                        <span>👤</span>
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
                    {mockChatHistory.map((chat, index) => (
                        <button key={index} className="historyItem" type="button">
                            {chat}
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
                    <Login onClose={() => setShowLoginModal(false)}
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
                    <Register onClose={() => setShowRegisterModal(false)}
                                onOpenLogin={() => setShowLoginModal(true)}
                    />
                </div>
            )}
        </div>
    );
}
