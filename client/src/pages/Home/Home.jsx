import { useState } from 'react';
import "../../styles/App.css"; //stiliai

const tabs = [
    { id: "aboutus", label: "Apie Mus" },
    { id: "faq", label: "DUK" },
    { id: "sources", label: "Šaltiniai" },
];

export default function Home() {
    const [activeTab, setActiveTab] = useState("overview");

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
                                onClick={() => setActiveTab(tab.id)}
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
                    {activeTab === "aboutus" && (
                        <section className="panel">
                            <h2>Apie mus</h2>
                            <p>Cia apie mus aprasyta.</p>
                        </section>
                    )}

                    {activeTab === "faq" && (
                        <section className="panel">
                            <h2>DUK</h2>
                            <p>Cia dazniausiai uzduodami klausimai.</p>
                        </section>
                    )}

                    {activeTab === "sources" && (
                        <section className="panel">
                            <h2>Šaltiniai</h2>
                            <p>Cia musu naudojami saltiniai.</p>
                        </section>
                    )}
                </div>
            </main>
        </div>
    );
}
