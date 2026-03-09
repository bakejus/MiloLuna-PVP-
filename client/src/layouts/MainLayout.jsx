import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useState } from "react";
import "../styles/App.css";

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
    const navigate = useNavigate();
    const location = useLocation();

    return (
        <div className="site homeSite">

            {/* LEFT SIDEBAR */}
            <aside className="leftSidebar">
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
                        <button key={index} className="historyItem">
                            {chat}
                        </button>
                    ))}
                </div>
            </div>

            {/* MAIN CONTENT */}
            <div className={`homeMain ${historyOpen ? "shifted" : ""}`}>

                {/* NAVBAR */}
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
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </nav>

                            <div className="logoBox">LOGO</div>
                        </div>
                    </div>
                </header>

                {/* ČIA BUS VISI PUSLAPIAI */}
                <Outlet />

            </div>
        </div>
    );
}
