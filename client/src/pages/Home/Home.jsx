import { useNavigate, useLocation } from 'react-router-dom';
import "../../styles/App.css";
import packageJson from "../../../package.json";

export default function Home() {
    const navigate = useNavigate();
    const appVersion = packageJson.version || "0.0.0";

    return (
        <main className="homeContent">
            <div className="homeContainer">

                <section className="homeHero">
                    <div className="homeVisual">
                        <div className="visualPlaceholder">
                            <div className="visualCircle">GIF / foto</div>
                            <p>
                                Čia vėliau bus galima įdėti GIF arba kelias nuotraukas,
                                kurios parodys kaip naudotis AI asistentu ir kokias
                                nuotraukas ar tekstą galima įkelti.
                            </p>
                        </div>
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
                        onClick={() => navigate("/chat")}
                    >
                        Pradėti
                    </button>
                </div>

            </div>

            <div className="homeVersionBadge" aria-label={`Programos versija ${appVersion}`}>
                v{appVersion}
            </div>
        </main>
    );
}
