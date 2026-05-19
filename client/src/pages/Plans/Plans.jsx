import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../../services/api";

const planOptions = [
    {
        id: "free",
        name: "Nemokamas",
        selectLabel: "nemokamą",
        price: "0 EUR",
        description: "Pradinis planas kasdienėms produkto analizėms.",
        features: [
            "Trumpa produkto analizė",
            "Nuotraukų ir teksto analizė",
            "Išsaugoma analizės istorija prisijungus",
        ],
    },
    {
        id: "paid",
        name: "Mokamas",
        selectLabel: "mokamą",
        price: "5 EUR",
        description: "Pilnas planas su išsamesnės analizės funkcija.",
        features: [
            "Visos nemokamo plano funkcijos",
            "Sugeneruoti išsamesnę analizę",
            "Personalizuotas vertinimas pagal augintinio profilį",
            "Laisvas plano keitimas bet kuriuo metu",
        ],
    },
];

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

export default function Plans() {
    const navigate = useNavigate();
    const [user, setUser] = useState(() => getStoredUser());
    const [savingPlan, setSavingPlan] = useState("");
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [showPaidWelcome, setShowPaidWelcome] = useState(false);
    const [showFreeWelcome, setShowFreeWelcome] = useState(false);

    useEffect(() => {
        setUser(getStoredUser());
    }, []);

    const currentPlan = user?.plan === "paid" ? "paid" : "free";
    const isLoggedIn = !!user && !!localStorage.getItem("token");

    async function handleSelectPlan(planId) {
        setMessage("");
        setError("");

        if (!isLoggedIn) {
            setError("Prisijunkite, kad išsaugotumėte pasirinktą planą.");
            return;
        }

        if (!["free", "paid"].includes(planId)) {
            setError("Nepavyko nustatyti plano.");
            return;
        }

        if (planId === currentPlan) {
            setMessage("Šis planas jau aktyvus.");
            return;
        }

        try {
            setSavingPlan(planId);

            const token = localStorage.getItem("token");
            const res = await apiFetch("/auth/plan", {
                method: "PUT",
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ plan: planId }),
            });

            const data = await res.json();

            if (!res.ok || data.error) {
                setError(data.error || "Nepavyko atnaujinti plano.");
                return;
            }

            localStorage.setItem("user", JSON.stringify(data.user));
            setUser(data.user);
            setMessage((data.message || "Planas atnaujintas.").trim());
            window.dispatchEvent(new Event("user-updated"));

            if (planId === "paid") {
                setShowPaidWelcome(true);
                setShowFreeWelcome(false);
            } else {
                setShowFreeWelcome(true);
                setShowPaidWelcome(false);
            }
        } catch {
            setError("Serverio klaida atnaujinant planą.");
        } finally {
            setSavingPlan("");
        }
    }

    return (
        <main className="subPageContent">
            <div className="subPageContainer">
                <section className="panel subPagePanel plansSection">
                    <div className="plansHeader">
                        <p className="plansEyebrow">Planai</p>
                        <h1>Pasirinkite savo planą</h1>
                        <p className="plansIntro">
                            Jei norite, bet kada galite laisvai persijungti į mokamą planą
                            ir vėl grįžti atgal.
                        </p>
                    </div>

                    <div className="plansStatusCard">
                        <div className="plansStatusContent">
                            <p className="plansStatusLabel">Dabartinis planas</p>
                            <p className="plansStatusValue">
                                {currentPlan === "paid" ? "Mokamas" : "Nemokamas"}
                            </p>
                        </div>
                    </div>

                    <div className="plansGrid">
                        {planOptions.map((plan) => {
                            const isActive = currentPlan === plan.id;
                            const isSaving = savingPlan === plan.id;

                            return (
                                <article
                                    key={plan.id}
                                    className={`planCard ${isActive ? "active" : ""}`}
                                >
                                    <div className="planCardTop">
                                        <div className="planBadgeRow">
                                            <span className="planBadge">{plan.name}</span>
                                            {isActive && <span className="planActiveTag">Aktyvus</span>}
                                        </div>

                                        <div className="planPrice">{plan.price}</div>
                                        <p className="planDescription">{plan.description}</p>
                                    </div>

                                    <ul className="planFeatureList">
                                        {plan.features.map((feature) => (
                                            <li key={feature}>{feature}</li>
                                        ))}
                                    </ul>

                                    <button
                                        type="button"
                                        className={`planSelectBtn ${isActive ? "active" : ""}`}
                                        onClick={() => handleSelectPlan(plan.id)}
                                        disabled={!!savingPlan}
                                    >
                                        {isSaving
                                            ? "Saugoma..."
                                            : isActive
                                                ? "Aktyvus planas"
                                                : `Pasirinkti ${plan.selectLabel} planą`}
                                    </button>
                                </article>
                            );
                        })}
                    </div>

                    {(message || error) && (
                        <div className="plansFeedbackWrap">
                            <div
                                className={`plansFeedback ${error ? "error" : "success"}`}
                                role="status"
                            >
                                {error || message}
                            </div>
                        </div>
                    )}
                </section>
            </div>

            {showPaidWelcome && (
                <div className="plansUpgradeOverlay" onClick={() => setShowPaidWelcome(false)}>
                    <div className="plansUpgradeModal" onClick={(e) => e.stopPropagation()}>
                        <div className="plansUpgradeAnimation" aria-hidden="true">
                            <span className="plansUpgradeRing" />
                            <span className="plansUpgradeCheck" />
                        </div>

                        <h2>Sveikiname, mokamas planas aktyvuotas!</h2>
                        <p>
                            Kad personalizuota analizė galėtų pasakyti, ar produktas tinka jūsų augintiniui,
                            pridėkite arba atnaujinkite augintinio profilį.
                        </p>

                        <div className="plansUpgradeActions">
                            <button
                                type="button"
                                className="planSelectBtn"
                                onClick={() => {
                                    setShowPaidWelcome(false);
                                    navigate("/profile");
                                }}
                            >
                                Pridėti augintinį
                            </button>

                            <button
                                type="button"
                                className="plansUpgradeSkipBtn"
                                onClick={() => setShowPaidWelcome(false)}
                            >
                                Vėliau
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showFreeWelcome && (
                <div className="plansUpgradeOverlay" onClick={() => setShowFreeWelcome(false)}>
                    <div className="plansUpgradeModal" onClick={(e) => e.stopPropagation()}>
                        <div className="plansUpgradeAnimation plansUpgradeAnimationFree" aria-hidden="true">
                            <span className="plansUpgradeRing" />
                            <span className="plansUpgradeCheck" />
                        </div>

                        <h2>Nemokamas planas aktyvuotas</h2>
                        <p>
                            Grįžote į nemokamą planą. Galėsite toliau analizuoti produktus,
                            tačiau išsami ir pagal augintinio profilį pritaikyta analizė nebebus aktyvi.
                        </p>

                        <div className="plansUpgradeActions">
                            <button
                                type="button"
                                className="planSelectBtn"
                                onClick={() => setShowFreeWelcome(false)}
                            >
                                Supratau
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}
