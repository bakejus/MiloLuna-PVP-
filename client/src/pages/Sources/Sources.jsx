import { useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

export default function Sources() {
    const [sources, setSources] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let isActive = true;

        async function fetchSources() {
            try {
                setLoading(true);
                setError("");

                const res = await apiFetch("/api/sources");
                const data = await res.json();

                if (!res.ok || data.error) {
                    throw new Error(data.error || "Nepavyko gauti šaltinių sąrašo.");
                }

                if (isActive) {
                    setSources(Array.isArray(data.sources) ? data.sources : []);
                }
            } catch (fetchError) {
                if (isActive) {
                    setError(fetchError.message || "Nepavyko gauti šaltinių sąrašo.");
                    setSources([]);
                }
            } finally {
                if (isActive) {
                    setLoading(false);
                }
            }
        }

        fetchSources();
        return () => {
            isActive = false;
        };
    }, []);

    return (
        <main className="subPageContent">
            <div className="subPageContainer">
                <section className="panel subPagePanel">
                    <div className="sourcesHeader">
                        <h1>Šaltiniai</h1>
                        <p className="sourcesIntro">
                            Čia pateikiamas bendras visų šiuo metu sistemoje naudojamų šaltinių
                            sąrašas. Metodologija ir kita svarbi informacija apie vertinimo
                            logiką dar bus papildyta.
                        </p>
                    </div>

                    {loading && <p className="sourcesState">Kraunama...</p>}
                    {!loading && error && <p className="sourcesState">{error}</p>}

                    {!loading && !error && (
                        <div className="sourcesList">
                            {sources.map((source) => {
                                const details = [
                                    ...(Array.isArray(source.authors) ? source.authors : []),
                                    source.published_at || "",
                                ].filter(Boolean).join(" • ");

                                return (
                                    <article key={source.key} className="sourcesCard">
                                        <h2>{source.title || "Neįvardytas šaltinis"}</h2>

                                        <div className="sourcesCardFooter">
                                            {details ? <p className="sourcesDetails">{details}</p> : null}

                                            {source.source_link ? (
                                                <a
                                                    className="sourcesLink"
                                                    href={source.source_link}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                >
                                                    Atidaryti viešą šaltinį
                                                </a>
                                            ) : (
                                                <p className="sourcesNote">
                                                    Vieša nuoroda šiam šaltiniui dar nepridėta.
                                                </p>
                                            )}
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}
