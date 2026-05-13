import "../../styles/App.css";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function Home() {
    const navigate = useNavigate();
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);

    const visualPreview = (
        <div className="visualPlaceholderContent">
            <video
                className="assistantDemoVideo"
                src="/introduction.mp4"
                autoPlay
                muted
                loop
                playsInline
            />
        </div>
    );

    return (
        <main className="homeContent">
            <div className="homeContainer">

                <section className="homeHero">
                    <div className="homeVisual">
                        <button
                            type="button"
                            className="visualPlaceholder visualPreviewButton"
                            onClick={() => setIsPreviewOpen(true)}
                            aria-label="Atidaryti AI asistento demonstraciją didesniame lange"
                        >
                            {visualPreview}
                            <span className="visualPreviewHint">Padidinti</span>
                        </button>
                    </div>

                    <div className="homeInstructions">
                        <h2>Instrukcijos</h2>
                        <p>1. Paspauskite „Pradėti“, kad pereitumėte į pokalbio langą.</p>
                        <p>2. Įkelkite gyvūnų maisto pakuotės tekstą arba nuotrauką.</p>
                        <p>3. AI asistentas išanalizuos sudėtį ir pateiks įvertinimą.</p>
                        <p>4. Matysite santrauką, rizikingus teiginius ir trūkstamą informaciją.</p>
                    </div>
                </section>

                <div className="startButtonWrap">
                    <button
                        type="button"
                        className="startBtn"
                        onClick={() => navigate("/chat?new=1", { replace: false })}
                    >
                        Pradėti
                    </button>
                </div>

            </div>

            {isPreviewOpen && (
                <div
                    className="visualModal"
                    role="dialog"
                    aria-modal="true"
                    aria-label="AI asistento demonstracija"
                    onClick={() => setIsPreviewOpen(false)}
                >
                    <div className="visualModalPanel" onClick={(event) => event.stopPropagation()}>
                        <button
                            type="button"
                            className="visualModalClose"
                            onClick={() => setIsPreviewOpen(false)}
                            aria-label="Uždaryti"
                        >
                            ×
                        </button>
                        {visualPreview}
                    </div>
                </div>
            )}
        </main>
    );
}
