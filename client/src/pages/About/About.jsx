function TargetIcon() {
    return (
        <svg viewBox="0 0 96 96" aria-hidden="true">
            <circle cx="40" cy="52" r="28" fill="none" stroke="currentColor" strokeWidth="4" />
            <circle cx="40" cy="52" r="18" fill="none" stroke="currentColor" strokeWidth="4" />
            <circle cx="40" cy="52" r="7" fill="currentColor" />
            <path
                d="M46 46 70 22m0 0-3 14m3-14-14 3m-10 21 10 10"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="4"
            />
        </svg>
    );
}

function EyeIcon() {
    return (
        <svg viewBox="0 0 96 96" aria-hidden="true">
            <path
                d="M10 48s13-20 38-20 38 20 38 20-13 20-38 20S10 48 10 48Z"
                fill="none"
                stroke="currentColor"
                strokeLinejoin="round"
                strokeWidth="4"
            />
            <circle cx="48" cy="48" r="13" fill="none" stroke="currentColor" strokeWidth="4" />
        </svg>
    );
}

function SearchIcon() {
    return (
        <svg viewBox="0 0 96 96" aria-hidden="true">
            <circle cx="38" cy="38" r="23" fill="none" stroke="currentColor" strokeWidth="4" />
            <path
                d="M54 54 77 77M27 38a11 11 0 0 0 11 11"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="4"
            />
        </svg>
    );
}

function PawIcon() {
    return (
        <svg viewBox="0 0 96 96" aria-hidden="true">
            <ellipse cx="23" cy="31" rx="9" ry="12" fill="currentColor" />
            <ellipse cx="41" cy="20" rx="9" ry="12" fill="currentColor" />
            <ellipse cx="60" cy="20" rx="9" ry="12" fill="currentColor" />
            <ellipse cx="78" cy="31" rx="9" ry="12" fill="currentColor" />
            <path
                d="M50 44c-7 0-13 3-18 8-5 6-8 13-8 20 0 8 6 13 13 13 5 0 9-2 13-5 3 3 7 5 12 5 7 0 13-5 13-13 0-7-3-14-8-20-5-5-11-8-17-8Z"
                fill="currentColor"
            />
        </svg>
    );
}

function ShieldIcon() {
    return (
        <svg viewBox="0 0 96 96" aria-hidden="true">
            <path
                d="M48 12c12 10 24 14 34 16v24c0 20-14 30-34 38C28 82 14 72 14 52V28c10-2 22-6 34-16Z"
                fill="none"
                stroke="currentColor"
                strokeLinejoin="round"
                strokeWidth="4"
            />
            <path
                d="m31 49 12 12 22-25"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="5"
            />
        </svg>
    );
}

export default function About() {
    return (
        <main className="subPageContent">
            <div className="subPageContainer">
                <section className="panel subPagePanel aboutSection">
                    <div className="aboutIntro">
                        <h1>Kas mes esame?</h1>
                        <p className="aboutCopy">
                            Svetainės pavadinimas - dirbtiniu intelektu grįsta svetainė,
                            kurios tikslas padėti augintinių savininkams geriau suprasti
                            gyvūnų maisto produktus ir paskatinti kritiškai vertinti ant
                            augintinių maisto pakuočių pateikiamus teiginius. Šiais laikais
                            gyvūnų šeimininkai susiduria su daugybe tokių teiginių kaip
                            „premium“, „natural“, „grain free“, kurie ne visada aiškiai
                            apibrėžia produkto kokybę ar naudą. Dėl šios priežasties tampa
                            vis sunkiau pasirinkti tinkamiausią maistą savo augintiniui.
                            Mūsų kuriama svetainė siekia tai pakeisti, suteikiant aiškią,
                            suprantamą ir pagrįstą informaciją, kuri padėtų augintinių
                            savininkams įvertinti produktus ne tik pagal teiginius ant
                            pakuotės, bet ir pagal realią jų vertę. Svetainėje naudojamas
                            dirbtinis intelektas analizuoja produktų informaciją,
                            identifikuoja klaidinančius teiginius ir pateikia paaiškinimus
                            lengvai suprantama kalba. Asistentas taip pat gali padėti
                            pasirinkti maistą pagal augintinio savybes.
                        </p>
                    </div>
                </section>

                <section className="panel subPagePanel aboutSection">
                    <div className="aboutMissionLayout">
                        <div className="aboutMissionList">
                            <article className="aboutFeature">
                                <div className="aboutFeatureIcon">
                                    <TargetIcon />
                                </div>
                                <div>
                                    <h2>Misija</h2>
                                    <p>
                                        Padėti augintinių savininkams priimti informuotus ir
                                        pagrįstus sprendimus renkantis maistą savo augintiniui.
                                    </p>
                                </div>
                            </article>

                            <article className="aboutFeature">
                                <div className="aboutFeatureIcon">
                                    <EyeIcon />
                                </div>
                                <div>
                                    <h2>Vizija</h2>
                                    <p>
                                        Tapti patikimu įrankiu, skatinančiu skaidrumą gyvūnų
                                        maisto rinkoje ir didinančiu vartotojų kritinį
                                        mąstymą.
                                    </p>
                                </div>
                            </article>
                        </div>

                        <aside className="aboutVisualCard" aria-label="Būsima About Us iliustracija">
                            <p className="aboutVisualNote">
                                Čia vėliau galima įdėti galutinę šuns ir katės nuotrauką ar
                                kitą komandos vizualą.
                            </p>
                            <div className="aboutVisualFrame">
                                <div className="aboutVisualSun" />
                                <div className="aboutVisualLandscape" />
                            </div>
                        </aside>
                    </div>
                </section>

                <section className="panel subPagePanel aboutSection">
                    <div className="aboutValues">
                        <h2 className="aboutSectionTitle">Vertybės</h2>
                        <div className="aboutValuesGrid">
                            <article className="aboutValueCard">
                                <div className="aboutValueIcon">
                                    <SearchIcon />
                                </div>
                                <h3>Skaidrumas</h3>
                                <p>
                                    Siekiame pateikti aiškią, suprantamą ir neklaidinančią
                                    informaciją apie gyvūnų maisto produktus.
                                </p>
                            </article>

                            <article className="aboutValueCard">
                                <div className="aboutValueIcon">
                                    <PawIcon />
                                </div>
                                <h3>Gyvūnų gerovė</h3>
                                <p>
                                    Norime padėti užtikrinti tinkamiausią augintinių mitybą,
                                    kad visi gyvūnai jaustųsi gerai.
                                </p>
                            </article>

                            <article className="aboutValueCard">
                                <div className="aboutValueIcon">
                                    <ShieldIcon />
                                </div>
                                <h3>Patikimumas</h3>
                                <p>
                                    Remiamės informacija iš mokslinių straipsnių ir
                                    veterinarų, kad pateikiama informacija būtų kuo labiau
                                    pagrįsta ir patikima.
                                </p>
                            </article>
                        </div>
                    </div>
                </section>

                <section className="panel subPagePanel aboutSection">
                    <div className="aboutContact">
                        <h2 className="aboutSectionTitle">Kontaktai</h2>
                        <p className="aboutContactIntro">
                            Jei turite klausimų, pasiūlymų dėl projekto, parašykite mums el.
                            paštu.
                        </p>
                        <p className="aboutContactEmail">test@gmail.com</p>
                    </div>
                </section>
            </div>
        </main>
    );
}
