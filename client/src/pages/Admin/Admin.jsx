import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../../services/api";

function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("lt-LT", {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
}

function formatTimestamp(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString("lt-LT", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
    });
}

function formatList(values) {
    return Array.isArray(values) && values.length > 0 ? values.join(", ") : "—";
}

function formatPetWeight(value) {
    if (value === null || value === undefined || value === "") {
        return "—";
    }

    const total = Number(value);
    if (!Number.isFinite(total) || total < 0) {
        return "—";
    }

    const roundedTotal = Math.floor(total);
    const kg = Math.floor(roundedTotal / 1000);
    const grams = roundedTotal % 1000;

    if (kg > 0 && grams > 0) {
        return `${kg} kg ${grams} g`;
    }

    if (kg > 0) {
        return `${kg} kg`;
    }

    return `${grams} g`;
}

function getAnalysisModeLabel(mode) {
    if (mode === "both") return "Tekstas + nuotrauka";
    if (mode === "image") return "Nuotrauka";
    return "Tekstas";
}

function getChartMax(items, key = "count") {
    const values = Array.isArray(items) ? items.map((item) => Number(item?.[key]) || 0) : [];
    return Math.max(1, ...values);
}

function formatChartTickLabel(label) {
    const value = String(label || "");

    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return value.slice(5);
    }

    if (/^\d{4}-W\d{2}$/.test(value)) {
        return value.slice(5);
    }

    return value.length > 8 ? value.slice(-8) : value;
}

function shouldShowChartTick(index, total) {
    if (total <= 8) return true;
    if (index === 0 || index === total - 1) return true;

    return index % 5 === 0;
}

function shouldShowChartValue(index, total) {
    return total <= 16 || shouldShowChartTick(index, total);
}

function formatChartValue(value) {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function getActionLabel(action) {
    const labels = {
        "user.update": "Vartotojas atnaujintas",
        "user.resend_verification": "Patvirtinimo laiškas",
        "user.delete": "Vartotojas ištrintas",
        "user.delete_admin": "Administratorius ištrintas",
    };
    return labels[action] || action || "Veiksmas";
}

function getAuditFieldLabel(field) {
    const labels = {
        role: "Rolė",
        plan: "Planas",
        emailVerified: "El. paštas",
    };
    return labels[field] || field;
}

function formatAuditValue(value) {
    if (typeof value === "boolean") return value ? "patvirtintas" : "nepatvirtintas";
    if (value === null || value === undefined || value === "") return "—";
    return String(value);
}

function getAuditDetailItems(entry) {
    const metadata = entry?.metadata || {};
    if (entry?.action === "user.update") {
        return Object.keys(metadata.updates || {}).map((field) => ({
            label: getAuditFieldLabel(field),
            value: `${formatAuditValue(metadata.previous?.[field])} → ${formatAuditValue(metadata.next?.[field])}`,
        }));
    }

    if (entry?.action === "user.delete" || entry?.action === "user.delete_admin") {
        return [
            { label: "Rolė", value: formatAuditValue(metadata.role) },
            { label: "Pašalintos analizės", value: formatAuditValue(metadata.deletedAnalyses) },
        ];
    }

    if (entry?.action === "user.resend_verification") {
        return [{ label: "Veiksmas", value: "Patvirtinimo laiškas išsiųstas iš naujo" }];
    }

    return [];
}

function getStoredUser() {
    try {
        return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
        return null;
    }
}

async function readApiJson(response) {
    const text = await response.text();
    if (!text) return {};

    try {
        return JSON.parse(text);
    } catch {
        return {};
    }
}

function getAdminAccessMessage(status, fallback) {
    if (status === 401) {
        return "Jūsų prisijungimo sesija baigėsi. Prisijunkite iš naujo ir bandykite dar kartą.";
    }

    if (status === 403) {
        return "Neturite administratoriaus teisių šiam puslapiui.";
    }

    return fallback;
}

export default function Admin() {
    const [user] = useState(() => getStoredUser());
    const [stats, setStats] = useState(null);
    const [charts, setCharts] = useState({});
    const [topActiveUsers, setTopActiveUsers] = useState([]);
    const [commonModelErrors, setCommonModelErrors] = useState([]);
    const [commonMissingInfo, setCommonMissingInfo] = useState([]);
    const [auditLogs, setAuditLogs] = useState([]);
    const [recentUsers, setRecentUsers] = useState([]);
    const [users, setUsers] = useState([]);
    const [analyses, setAnalyses] = useState([]);
    const [analysisFilter, setAnalysisFilter] = useState("recent");
    const [analysisSearch, setAnalysisSearch] = useState("");
    const [selectedUser, setSelectedUser] = useState(null);
    const [selectedUserLoading, setSelectedUserLoading] = useState(false);
    const [search, setSearch] = useState("");
    const [roleFilter, setRoleFilter] = useState("");
    const [planFilter, setPlanFilter] = useState("");
    const [verifiedFilter, setVerifiedFilter] = useState("");
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [deleteDialog, setDeleteDialog] = useState(null);
    const [deleteEmailConfirm, setDeleteEmailConfirm] = useState("");
    const [deleteAdminPhrase, setDeleteAdminPhrase] = useState("");
    const [deleteLoading, setDeleteLoading] = useState(false);
    const [selectedSections, setSelectedSections] = useState({
        statsTrends: true,
        users: true,
        analyses: true,
        recentUsers: true,
        audit: true,
    });
    const detailRequestIdRef = useRef(0);

    const isAdmin = user?.role === "admin";
    const token = useMemo(() => localStorage.getItem("token") || "", []);
    const auditEnabled = true;
    const deleteTargetIsAdmin = deleteDialog?.role === "admin";
    const deleteCanSubmit = deleteDialog
        && deleteEmailConfirm.trim().toLowerCase() === String(deleteDialog.email || "").trim().toLowerCase()
        && (!deleteTargetIsAdmin || deleteAdminPhrase.trim() === "DELETE ADMIN");

    const closeUserDetail = useCallback(() => {
        detailRequestIdRef.current += 1;
        setSelectedUser(null);
        setSelectedUserLoading(false);
    }, []);

    async function fetchStats() {
        const res = await apiFetch("/admin/stats", {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await readApiJson(res);
        if (!res.ok) {
            throw new Error(getAdminAccessMessage(res.status, data.error || "Nepavyko gauti statistikos."));
        }
        setStats(data.stats || null);
        setCharts(data.charts || {});
        setTopActiveUsers(Array.isArray(data.topActiveUsers) ? data.topActiveUsers : []);
        setCommonModelErrors(Array.isArray(data.commonModelErrors) ? data.commonModelErrors : []);
        setCommonMissingInfo(Array.isArray(data.commonMissingInfo) ? data.commonMissingInfo : []);
        setRecentUsers(Array.isArray(data.recentUsers) ? data.recentUsers : []);
    }

    async function fetchAuditLogs() {
        const res = await apiFetch("/admin/audit", {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await readApiJson(res);
        if (!res.ok) {
            throw new Error(getAdminAccessMessage(res.status, data.error || "Nepavyko gauti audito žurnalo."));
        }
        setAuditLogs(Array.isArray(data.logs) ? data.logs : []);
    }

    async function fetchUsers() {
        const params = new URLSearchParams();
        if (search.trim()) params.set("search", search.trim());
        if (roleFilter) params.set("role", roleFilter);
        if (planFilter) params.set("plan", planFilter);
        if (verifiedFilter) params.set("verified", verifiedFilter);

        const query = params.toString();
        const res = await apiFetch(`/admin/users${query ? `?${query}` : ""}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await readApiJson(res);
        if (!res.ok) {
            throw new Error(getAdminAccessMessage(res.status, data.error || "Nepavyko gauti vartotojų."));
        }
        setUsers(Array.isArray(data.users) ? data.users : []);
    }

    async function fetchAnalyses() {
        const params = new URLSearchParams();
        params.set("filter", analysisFilter);
        if (analysisSearch.trim()) params.set("search", analysisSearch.trim());

        const res = await apiFetch(`/admin/analyses?${params.toString()}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await readApiJson(res);
        if (!res.ok) {
            throw new Error(getAdminAccessMessage(res.status, data.error || "Nepavyko gauti analizių."));
        }
        setAnalyses(Array.isArray(data.analyses) ? data.analyses : []);
    }

    async function refreshAdminData() {
        if (!isAdmin) {
            setLoading(false);
            return;
        }

        try {
            setError("");
            setLoading(true);
            await Promise.all([
                fetchStats(),
                fetchUsers(),
                fetchAnalyses(),
                auditEnabled ? fetchAuditLogs() : Promise.resolve(),
            ]);
        } catch (err) {
            setError(err.message || "Serverio klaida.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        refreshAdminData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAdmin]);

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            if (isAdmin) {
                fetchUsers().catch((err) => setError(err.message || "Serverio klaida."));
            }
        }, 250);

        return () => clearTimeout(timeoutId);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search, roleFilter, planFilter, verifiedFilter, isAdmin]);

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            if (isAdmin) {
                fetchAnalyses().catch((err) => setError(err.message || "Serverio klaida."));
            }
        }, 250);

        return () => clearTimeout(timeoutId);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [analysisFilter, analysisSearch, isAdmin]);

    useEffect(() => {
        if (!selectedUser && !selectedUserLoading) return undefined;

        function handleKeyDown(event) {
            if (event.key === "Escape") {
                closeUserDetail();
            }
        }

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [closeUserDetail, selectedUser, selectedUserLoading]);

    async function fetchUserDetail(targetUserId) {
        const requestId = detailRequestIdRef.current + 1;
        detailRequestIdRef.current = requestId;

        try {
            setError("");
            setSelectedUser(null);
            setSelectedUserLoading(true);
            const res = await apiFetch(`/admin/users/${targetUserId}`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            const data = await readApiJson(res);
            if (requestId !== detailRequestIdRef.current) return;

            if (!res.ok) {
                setError(getAdminAccessMessage(res.status, data.error || "Nepavyko gauti vartotojo informacijos."));
                return;
            }

            setSelectedUser(data.user || null);
        } catch {
            if (requestId === detailRequestIdRef.current) {
                setError("Serverio klaida.");
            }
        } finally {
            if (requestId === detailRequestIdRef.current) {
                setSelectedUserLoading(false);
            }
        }
    }

    async function updateUser(targetUserId, updates) {
        try {
            setMessage("");
            setError("");
            const res = await apiFetch(`/admin/users/${targetUserId}`, {
                method: "PATCH",
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                body: JSON.stringify(updates),
            });
            const data = await readApiJson(res);
            if (!res.ok) {
                setError(getAdminAccessMessage(res.status, data.error || "Nepavyko atnaujinti vartotojo."));
                return;
            }

            setMessage("Vartotojas atnaujintas.");
            await refreshAdminData();
        } catch {
            setError("Serverio klaida.");
        }
    }

    async function resendVerification(targetUserId) {
        try {
            setMessage("");
            setError("");
            const res = await apiFetch(`/admin/users/${targetUserId}/resend-verification`, {
                method: "POST",
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            const data = await readApiJson(res);
            if (!res.ok) {
                setError(getAdminAccessMessage(res.status, data.error || "Nepavyko išsiųsti laiško."));
                return;
            }

            setMessage(data.message || "Patvirtinimo laiškas išsiųstas.");
            await refreshAdminData();
        } catch {
            setError("Serverio klaida.");
        }
    }

    function openDeleteDialog(targetUser) {
        setMessage("");
        setError("");
        setDeleteDialog(targetUser);
        setDeleteEmailConfirm("");
        setDeleteAdminPhrase("");
    }

    function closeDeleteDialog() {
        if (deleteLoading) return;
        setDeleteDialog(null);
        setDeleteEmailConfirm("");
        setDeleteAdminPhrase("");
    }

    function toggleSection(sectionId) {
        setSelectedSections((current) => ({
            ...current,
            [sectionId]: !current[sectionId],
        }));
    }

    async function confirmDeleteUser() {
        if (!deleteDialog) return;

        try {
            setMessage("");
            setError("");
            setDeleteLoading(true);
            const res = await apiFetch(`/admin/users/${deleteDialog.id}`, {
                method: "DELETE",
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                body: JSON.stringify({
                    confirmTargetEmail: deleteEmailConfirm,
                    confirmAdminDelete: deleteAdminPhrase,
                }),
            });
            const data = await readApiJson(res);
            if (!res.ok) {
                setError(getAdminAccessMessage(res.status, data.error || "Nepavyko ištrinti vartotojo."));
                return;
            }

            setMessage(data.message || "Vartotojas ištrintas.");
            setDeleteDialog(null);
            setDeleteEmailConfirm("");
            setDeleteAdminPhrase("");
            await refreshAdminData();
        } catch {
            setError("Serverio klaida.");
        } finally {
            setDeleteLoading(false);
        }
    }

    function renderBarChart(items, valueKey = "count") {
        const maxValue = getChartMax(items, valueKey);
        if (!Array.isArray(items) || items.length === 0) {
            return <p>Nėra duomenų.</p>;
        }

        return (
            <div
                className={`adminMiniChart ${items.length > 16 ? "dense" : ""}`}
                role="list"
                style={{ "--chartColumns": items.length }}
            >
                {items.map((item, index) => {
                    const value = Number(item?.[valueKey]) || 0;
                    const height = value > 0 ? Math.max(6, Math.round((value / maxValue) * 82)) : 2;
                    const label = formatChartTickLabel(item.label);
                    const showTick = shouldShowChartTick(index, items.length);
                    const showValue = shouldShowChartValue(index, items.length);

                    return (
                        <div
                            className="adminMiniChartBar"
                            key={`${item.label}-${index}`}
                            role="listitem"
                            title={`${item.label}: ${value}`}
                            aria-label={`${item.label}: ${value}`}
                        >
                            <div
                                className="adminMiniChartPlot"
                                style={{ "--barHeight": `${height}%` }}
                            >
                                {value > 0 && showValue && <em className="adminMiniChartValue">{value}</em>}
                                <span className="adminMiniChartColumn" />
                            </div>
                            {showTick ? (
                                <small className="adminMiniChartTick">
                                    {label}
                                </small>
                            ) : (
                                <span className="adminMiniChartTickSpacer" aria-hidden="true" />
                            )}
                        </div>
                    );
                })}
            </div>
        );
    }

    function renderLineChart(items, valueKey = "count", maxScale) {
        if (!Array.isArray(items) || items.length === 0) {
            return <p>Nėra duomenų.</p>;
        }

        const values = items.map((item) => Number(item?.[valueKey]) || 0);
        const chartWidth = 320;
        const chartHeight = 132;
        const left = 8;
        const right = 8;
        const top = 18;
        const bottom = 18;
        const plotWidth = chartWidth - left - right;
        const plotHeight = chartHeight - top - bottom;
        const scaleMax = Math.max(1, Number(maxScale) || 0, ...values);
        const plotTopPercent = (top / chartHeight) * 100;
        const plotHeightPercent = (plotHeight / chartHeight) * 100;
        const plotLeftPercent = (left / chartWidth) * 100;
        const plotWidthPercent = (plotWidth / chartWidth) * 100;
        const getX = (index) => items.length === 1
            ? chartWidth / 2
            : left + (index / (items.length - 1)) * plotWidth;
        const getY = (value) => top + (1 - Math.min(value, scaleMax) / scaleMax) * plotHeight;
        const getXPercent = (index) => items.length === 1
            ? 50
            : plotLeftPercent + (index / (items.length - 1)) * plotWidthPercent;
        const getYPercent = (value) => plotTopPercent + (1 - Math.min(value, scaleMax) / scaleMax) * plotHeightPercent;
        const linePoints = values.map((value, index) => `${getX(index)},${getY(value)}`).join(" ");
        const areaPoints = `${left},${chartHeight - bottom} ${linePoints} ${chartWidth - right},${chartHeight - bottom}`;

        return (
            <div className="adminLineChart">
                <div className="adminLineChartPlot" role="list">
                    <svg
                        className="adminLineChartSvg"
                        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                        role="img"
                        aria-label="Tendencijos grafikas"
                        preserveAspectRatio="none"
                    >
                        <polyline className="adminLineChartGrid" points={`${left},${top} ${chartWidth - right},${top}`} />
                        <polyline className="adminLineChartGrid" points={`${left},${chartHeight - bottom} ${chartWidth - right},${chartHeight - bottom}`} />
                        <polygon className="adminLineChartArea" points={areaPoints} />
                        <polyline className="adminLineChartLine" points={linePoints} />
                    </svg>
                    {values.map((value, index) => {
                        const showValue = shouldShowChartValue(index, items.length);

                        return (
                            <span
                                className={`adminLineChartPoint ${showValue ? "labeled" : ""}`}
                                key={`${items[index]?.label}-${index}`}
                                role="listitem"
                                title={`${items[index]?.label}: ${formatChartValue(value)}`}
                                aria-label={`${items[index]?.label}: ${formatChartValue(value)}`}
                                style={{
                                    "--pointX": `${getXPercent(index)}%`,
                                    "--pointY": `${getYPercent(value)}%`,
                                }}
                            >
                                {showValue ? (
                                    <em className="adminLineChartValue">
                                        {formatChartValue(value)}
                                    </em>
                                ) : null}
                            </span>
                        );
                    })}
                </div>
                <div
                    className="adminLineChartTicks"
                    style={{ "--chartColumns": items.length }}
                >
                    {items.map((item, index) => {
                        const showTick = shouldShowChartTick(index, items.length);
                        return showTick ? (
                            <small className="adminMiniChartTick" key={`${item.label}-${index}`}>
                                {formatChartTickLabel(item.label)}
                            </small>
                        ) : (
                            <span className="adminMiniChartTickSpacer" key={`${item.label}-${index}`} aria-hidden="true" />
                        );
                    })}
                </div>
            </div>
        );
    }

    function renderSectionHeader(title, description) {
        return (
            <div className="adminSectionHeader">
                <div>
                    <h2>{title}</h2>
                    {description ? <p>{description}</p> : null}
                </div>
            </div>
        );
    }

    function renderSectionTab(sectionId, label, count) {
        const isSelected = !!selectedSections[sectionId];
        return (
            <button
                type="button"
                className={`adminSectionTab ${isSelected ? "active" : ""}`}
                onClick={() => toggleSection(sectionId)}
                aria-pressed={isSelected}
            >
                <span>{label}</span>
                {count !== undefined ? <em>{count}</em> : null}
            </button>
        );
    }

    function renderChartCard(title, meta, content) {
        return (
            <article className="adminChartCard">
                <div className="adminChartHeader">
                    <strong>{title}</strong>
                    {meta ? <span>{meta}</span> : null}
                </div>
                {content}
            </article>
        );
    }

    function renderRankList(items, labelKey = "label") {
        if (!Array.isArray(items) || items.length === 0) {
            return <p>Nėra duomenų.</p>;
        }

        return (
            <div className="adminRankList">
                {items.map((item, index) => (
                    <div key={`${item[labelKey] || item.email}-${index}`} className="adminRankItem">
                        <span>{index + 1}</span>
                        <strong>{item[labelKey] || item.email}</strong>
                        <em>{item.count ?? item.analysisCount}</em>
                    </div>
                ))}
            </div>
        );
    }

    if (!isAdmin) {
        const accessMessage = user
            ? "Neturite administratoriaus teisių šiam puslapiui."
            : "Prisijunkite su administratoriaus paskyra, kad galėtumėte atidaryti admin skydelį.";

        return (
            <main className="adminPage">
                <div className="adminContainer">
                    <section className="adminPanel">
                        <h1>Admin</h1>
                        <p>{accessMessage}</p>
                    </section>
                </div>
            </main>
        );
    }

    return (
        <main className="adminPage">
            <div className="adminContainer">
                <header className="adminHeader">
                    <div>
                        <h1>Admin skydelis</h1>
                        <p>Vartotojų valdymas ir pagrindinė sistemos statistika.</p>
                    </div>
                    <button type="button" className="adminSecondaryBtn" onClick={refreshAdminData}>
                        Atnaujinti
                    </button>
                </header>

                {loading && <div className="adminStatus">Kraunama...</div>}
                {(message || error) && (
                    <div className={`adminStatus ${error ? "error" : "success"}`}>
                        {error || message}
                    </div>
                )}

                {stats && (
                    <section className="adminStatsGrid">
                        <div className="adminStatCard">
                            <span>Vartotojai</span>
                            <strong>{stats.totalUsers}</strong>
                        </div>
                        <div className="adminStatCard">
                            <span>Patvirtinti</span>
                            <strong>{stats.verifiedUsers}</strong>
                        </div>
                        <div className="adminStatCard">
                            <span>Mokamas planas</span>
                            <strong>{stats.paidUsers}</strong>
                        </div>
                        <div className="adminStatCard">
                            <span>Analizės</span>
                            <strong>{stats.totalAnalyses}</strong>
                        </div>
                        <div className="adminStatCard">
                            <span>Vidutinis balas</span>
                            <strong>{stats.averageRating ?? "—"}</strong>
                        </div>
                    </section>
                )}

                <section className="adminSectionTabsPanel" aria-label="Admin skyriaus pasirinkimas">
                    <div className="adminSectionTabs" role="group" aria-label="Pasirinkite rodomus admin skyrius">
                        {stats ? renderSectionTab("statsTrends", "Statistika") : null}
                        {renderSectionTab("users", "Vartotojai", users.length)}
                        {renderSectionTab("analyses", "Analizės", analyses.length)}
                        {recentUsers.length > 0 ? renderSectionTab("recentUsers", "Naujausi", recentUsers.length) : null}
                        {auditEnabled ? renderSectionTab("audit", "Auditas", auditLogs.length) : null}
                    </div>
                </section>

                {stats && selectedSections.statsTrends && (
                    <section className="adminPanel">
                        {renderSectionHeader("Statistikos tendencijos", "Vartotojų, analizių ir modelio kokybės signalai.")}

                        {selectedSections.statsTrends && (
                            <>
                                <div className="adminStatsInsights">
                                    {renderChartCard("Vartotojai per dieną", "30 d.", renderBarChart(charts.usersDaily))}
                                    {renderChartCard("Vartotojai per savaitę", "12 sav.", renderBarChart(charts.usersWeekly))}
                                    {renderChartCard("Analizės per dieną", "30 d.", renderLineChart(charts.analysesDaily))}
                                    {renderChartCard("Analizės per savaitę", "12 sav.", renderBarChart(charts.analysesWeekly))}
                                    {renderChartCard("Vidutinis balas laike", "30 d.", renderLineChart(charts.ratingDaily, "averageRating", 10))}
                                    {renderChartCard("Free / Paid", `${stats.freePaidRatio?.paidPercent ?? 0}% paid`, (
                                        <>
                                            <div className="adminRatioBar">
                                                <span style={{ width: `${stats.freePaidRatio?.paidPercent ?? 0}%` }} />
                                            </div>
                                            <div className="adminRatioLegend">
                                                <span>Free: {stats.freePaidRatio?.free ?? stats.freeUsers}</span>
                                                <span>Paid: {stats.freePaidRatio?.paid ?? stats.paidUsers}</span>
                                            </div>
                                        </>
                                    ))}
                                </div>

                                <div className="adminStatsLists">
                                    {renderChartCard("Aktyviausi vartotojai", "", (
                                        <div className="adminRankList">
                                            {topActiveUsers.length > 0 ? topActiveUsers.map((item, index) => (
                                                <div key={item.email} className="adminRankItem">
                                                    <span>{index + 1}</span>
                                                    <strong>{item.email}</strong>
                                                    <em>{item.analysisCount} analiz.</em>
                                                </div>
                                            )) : <p>Nėra duomenų.</p>}
                                        </div>
                                    ))}
                                    {renderChartCard("Dažniausios modelio klaidos", "", renderRankList(commonModelErrors))}
                                    {renderChartCard("Dažniausiai trūkstama info", "", renderRankList(commonMissingInfo))}
                                </div>
                            </>
                        )}
                    </section>
                )}

                {selectedSections.users && (
                <section className="adminPanel">
                    {renderSectionHeader("Vartotojai", "Paieška, filtrai ir greiti veiksmai.")}

                    {selectedSections.users && (
                        <>
                    <div className="adminFilters">
                        <input
                            className="adminInput"
                            type="search"
                            placeholder="Ieškoti pagal vardą arba el. paštą"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                        <select className="adminSelect" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                            <option value="">Visos rolės</option>
                            <option value="user">User</option>
                            <option value="admin">Admin</option>
                        </select>
                        <select className="adminSelect" value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}>
                            <option value="">Visi planai</option>
                            <option value="free">Free</option>
                            <option value="paid">Paid</option>
                        </select>
                        <select className="adminSelect" value={verifiedFilter} onChange={(e) => setVerifiedFilter(e.target.value)}>
                            <option value="">Visi</option>
                            <option value="true">Patvirtinti</option>
                            <option value="false">Nepatvirtinti</option>
                        </select>
                    </div>

                    <div className="adminTableWrap">
                        <table className="adminTable">
                            <thead>
                                <tr>
                                    <th>Vartotojas</th>
                                    <th>Rolė</th>
                                    <th>Planas</th>
                                    <th>Būsena</th>
                                    <th>Augintiniai</th>
                                    <th>Analizės</th>
                                    <th>Veiksmai</th>
                                </tr>
                            </thead>
                            <tbody>
                                {users.map((item) => (
                                    <tr key={item.id}>
                                        <td>
                                            <strong>{item.name || "Be vardo"}</strong>
                                            <span>{item.email}</span>
                                            <small>Sukurta {formatTimestamp(item.createdAt)}</small>
                                        </td>
                                        <td>
                                            <select
                                                className="adminMiniSelect"
                                                value={item.role}
                                                onChange={(e) => updateUser(item.id, { role: e.target.value })}
                                            >
                                                <option value="user">User</option>
                                                <option value="admin">Admin</option>
                                            </select>
                                        </td>
                                        <td>
                                            <select
                                                className="adminMiniSelect"
                                                value={item.plan}
                                                onChange={(e) => updateUser(item.id, { plan: e.target.value })}
                                            >
                                                <option value="free">Free</option>
                                                <option value="paid">Paid</option>
                                            </select>
                                        </td>
                                        <td>
                                            <button
                                                type="button"
                                                className={`adminBadgeBtn ${item.emailVerified ? "active" : ""}`}
                                                onClick={() => updateUser(item.id, { emailVerified: !item.emailVerified })}
                                            >
                                                {item.emailVerified ? "Patvirtintas" : "Nepatvirtintas"}
                                            </button>
                                        </td>
                                        <td>{item.petCount}</td>
                                        <td>
                                            <strong>{item.analysisCount}</strong>
                                            <span>{item.lastAnalysisAt ? formatTimestamp(item.lastAnalysisAt) : "—"}</span>
                                        </td>
                                        <td>
                                            <div className="adminActionGroup">
                                                <button type="button" className="adminSecondaryBtn" onClick={() => fetchUserDetail(item.id)}>
                                                    Peržiūrėti
                                                </button>
                                                {!item.emailVerified && (
                                                    <button type="button" className="adminSecondaryBtn" onClick={() => resendVerification(item.id)}>
                                                        Laiškas
                                                    </button>
                                                )}
                                                <button type="button" className="adminDangerBtn" onClick={() => openDeleteDialog(item)}>
                                                    Trinti
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {users.length === 0 && (
                                    <tr>
                                        <td colSpan={7}>Vartotojų nerasta.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="adminUserCardList">
                        {users.map((item) => (
                            <article key={item.id} className="adminUserCard">
                                <div className="adminUserCardHeader">
                                    <div>
                                        <strong>{item.name || "Be vardo"}</strong>
                                        <span>{item.email}</span>
                                    </div>
                                    <button
                                        type="button"
                                        className={`adminBadgeBtn ${item.emailVerified ? "active" : ""}`}
                                        onClick={() => updateUser(item.id, { emailVerified: !item.emailVerified })}
                                    >
                                        {item.emailVerified ? "Patvirtintas" : "Nepatvirtintas"}
                                    </button>
                                </div>

                                <div className="adminUserCardMeta">
                                    <div>
                                        <span>Sukurta</span>
                                        <strong>{formatTimestamp(item.createdAt)}</strong>
                                    </div>
                                    <div>
                                        <span>Augintiniai</span>
                                        <strong>{item.petCount}</strong>
                                    </div>
                                    <div>
                                        <span>Analizės</span>
                                        <strong>{item.analysisCount}</strong>
                                        <small>{item.lastAnalysisAt ? formatTimestamp(item.lastAnalysisAt) : "â€”"}</small>
                                    </div>
                                </div>

                                <div className="adminUserCardControls">
                                    <label>
                                        <span>Rolė</span>
                                        <select
                                            className="adminMiniSelect"
                                            value={item.role}
                                            onChange={(e) => updateUser(item.id, { role: e.target.value })}
                                        >
                                            <option value="user">User</option>
                                            <option value="admin">Admin</option>
                                        </select>
                                    </label>
                                    <label>
                                        <span>Planas</span>
                                        <select
                                            className="adminMiniSelect"
                                            value={item.plan}
                                            onChange={(e) => updateUser(item.id, { plan: e.target.value })}
                                        >
                                            <option value="free">Free</option>
                                            <option value="paid">Paid</option>
                                        </select>
                                    </label>
                                </div>

                                <div className="adminActionGroup">
                                    <button type="button" className="adminSecondaryBtn" onClick={() => fetchUserDetail(item.id)}>
                                        Peržiūrėti
                                    </button>
                                    {!item.emailVerified && (
                                        <button type="button" className="adminSecondaryBtn" onClick={() => resendVerification(item.id)}>
                                            Laiškas
                                        </button>
                                    )}
                                    <button type="button" className="adminDangerBtn" onClick={() => openDeleteDialog(item)}>
                                        Trinti
                                    </button>
                                </div>
                            </article>
                        ))}
                        {users.length === 0 && <p>Vartotojų nerasta.</p>}
                    </div>
                        </>
                    )}
                </section>
                )}

                {selectedSections.analyses && (
                <section className="adminPanel">
                    {renderSectionHeader("Analizių peržiūra", "Naujausios analizės, žemi balai ir modelio klaidos.")}

                    {selectedSections.analyses && (
                        <>
                    <div className="adminFilters">
                        <input
                            className="adminInput"
                            type="search"
                            placeholder="Ieškoti pagal el. paštą, tekstą ar pavadinimą"
                            value={analysisSearch}
                            onChange={(e) => setAnalysisSearch(e.target.value)}
                        />
                        <select className="adminSelect" value={analysisFilter} onChange={(e) => setAnalysisFilter(e.target.value)}>
                            <option value="recent">Naujausios</option>
                            <option value="low">Žemas balas</option>
                            <option value="errors">Klaidos</option>
                            <option value="both">Tekstas + nuotrauka</option>
                            <option value="image">Nuotraukos</option>
                            <option value="text">Tekstas</option>
                        </select>
                    </div>

                    <div className="adminAnalysisList">
                        {analyses.map((analysis) => (
                            <article key={analysis.id} className="adminAnalysisItem">
                                <div className="adminAnalysisHeader">
                                    <strong>{analysis.title || analysis.inputPreview || "Be pavadinimo"}</strong>
                                    <span>{analysis.userEmail || "Be vartotojo"}{" \u00b7 "}{formatTimestamp(analysis.createdAt)}</span>
                                </div>
                                <div className="adminAnalysisMeta">
                                    <span>{getAnalysisModeLabel(analysis.displayInputMode || analysis.inputMode)}</span>
                                    <span>{analysis.rating ?? "—"}/10</span>
                                    <span>{analysis.confidence || "—"}</span>
                                    <span>{analysis.errorCount || 0} klaid.</span>
                                    <span>{analysis.claimCount || 0} teig.</span>
                                </div>
                                {analysis.userQueryPreview && (
                                    <div className="adminAnalysisPreview">
                                        <span>Vartotojo užklausa</span>
                                        <p>{analysis.userQueryPreview}</p>
                                    </div>
                                )}
                                {analysis.ocrPreview && (
                                    <div className="adminAnalysisPreview">
                                        <span>OCR tekstas</span>
                                        <p>{analysis.ocrPreview}</p>
                                    </div>
                                )}
                                {analysis.summary && <p>{analysis.summary}</p>}
                            </article>
                        ))}
                        {analyses.length === 0 && <p>Analizių nerasta.</p>}
                    </div>
                        </>
                    )}
                </section>
                )}

                {recentUsers.length > 0 && selectedSections.recentUsers && (
                    <section className="adminPanel">
                        {renderSectionHeader("Naujausi vartotojai")}
                        {selectedSections.recentUsers && (
                            <div className="adminRecentList">
                                {recentUsers.map((item) => (
                                    <div key={item.id} className="adminRecentItem">
                                        <strong>{item.email}</strong>
                                        <span>{formatTimestamp(item.createdAt)}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {auditEnabled && selectedSections.audit && (
                <section className="adminPanel">
                    {renderSectionHeader("Audito žurnalas", "Paskutiniai administratoriaus veiksmai.")}
                    {selectedSections.audit && (
                        <div className="adminAuditList">
                            {auditLogs.map((entry) => (
                                <article key={entry.id} className="adminAuditItem">
                                    <div>
                                        <strong>{getActionLabel(entry.action)}</strong>
                                        <span className="adminAuditRoute">
                                            {entry.actorEmail || "Nežinomas admin"}
                                            <span aria-hidden="true">→</span>
                                            {entry.targetEmail || "Nežinomas objektas"}
                                        </span>
                                        {getAuditDetailItems(entry).length > 0 && (
                                            <div className="adminAuditDetails">
                                                {getAuditDetailItems(entry).map((detail) => (
                                                    <span key={`${detail.label}-${detail.value}`}>
                                                        <strong>{detail.label}</strong>
                                                        {detail.value}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <time>{formatTimestamp(entry.createdAt)}</time>
                                </article>
                            ))}
                            {auditLogs.length === 0 && <p>Audito įrašų nėra.</p>}
                        </div>
                    )}
                </section>
                )}
            </div>

            {deleteDialog && (
                <div className="adminModalOverlay" onClick={closeDeleteDialog}>
                    <section className="adminConfirmModal" onClick={(event) => event.stopPropagation()}>
                        <div className="adminConfirmHeader">
                            <div>
                                <h2>{deleteTargetIsAdmin ? "Trinti administratorių" : "Trinti vartotoją"}</h2>
                                <p>Šis veiksmas pašalins paskyrą ir jos analizes.</p>
                            </div>
                        </div>

                        <div className="adminConfirmTarget">
                            <strong>{deleteDialog.email}</strong>
                            <span>{deleteDialog.role} · {deleteDialog.analysisCount || 0} analiz.</span>
                        </div>

                        <label className="adminConfirmField">
                            <span>Įveskite vartotojo el. paštą</span>
                            <input
                                className="adminInput"
                                value={deleteEmailConfirm}
                                onChange={(event) => setDeleteEmailConfirm(event.target.value)}
                                autoFocus
                            />
                        </label>

                        {deleteTargetIsAdmin && (
                            <label className="adminConfirmField">
                                <span>Administratoriaus trynimui įveskite DELETE ADMIN</span>
                                <input
                                    className="adminInput"
                                    value={deleteAdminPhrase}
                                    onChange={(event) => setDeleteAdminPhrase(event.target.value)}
                                />
                            </label>
                        )}

                        <div className="adminConfirmActions">
                            <button type="button" className="adminSecondaryBtn" onClick={closeDeleteDialog} disabled={deleteLoading}>
                                Atšaukti
                            </button>
                            <button
                                type="button"
                                className="adminDangerBtn"
                                onClick={confirmDeleteUser}
                                disabled={!deleteCanSubmit || deleteLoading}
                            >
                                {deleteLoading ? "Trinama..." : "Trinti"}
                            </button>
                        </div>
                    </section>
                </div>
            )}

            {(selectedUser || selectedUserLoading) && (
                <div className="adminDrawerOverlay" onClick={closeUserDetail}>
                    <aside className="adminDrawer" onClick={(event) => event.stopPropagation()}>
                        <div className="adminSectionHeader adminDrawerHeader">
                            <div>
                                <h2>Vartotojo detalės</h2>
                                <p>Išsamesnė paskyros, augintinių ir paskutinių analizių peržiūra.</p>
                            </div>
                            <button type="button" className="adminSecondaryBtn" onClick={closeUserDetail}>
                                Uždaryti
                            </button>
                        </div>

                        <div className="adminDrawerBody">
                            {selectedUserLoading && <div className="adminStatus">Kraunama...</div>}

                            {selectedUser && !selectedUserLoading && (
                                <>
                                <div className="adminDetailGrid">
                                    <div>
                                        <span>El. paštas</span>
                                        <strong>{selectedUser.email}</strong>
                                    </div>
                                    <div>
                                        <span>Vardas</span>
                                        <strong>{selectedUser.name || "Be vardo"}</strong>
                                    </div>
                                    <div>
                                        <span>Rolė</span>
                                        <strong>{selectedUser.role}</strong>
                                    </div>
                                    <div>
                                        <span>Planas</span>
                                        <strong>{selectedUser.plan}</strong>
                                    </div>
                                    <div>
                                        <span>El. paštas</span>
                                        <strong>{selectedUser.emailVerified ? "Patvirtintas" : "Nepatvirtintas"}</strong>
                                    </div>
                                    <div>
                                        <span>Analizės</span>
                                        <strong>{selectedUser.analysisCount || selectedUser.recentAnalyses?.length || 0}</strong>
                                    </div>
                                </div>

                                <div className="adminSubsection">
                                    <h3>Augintiniai</h3>
                                    <div className="adminCardGrid">
                                        {Array.isArray(selectedUser.pets) && selectedUser.pets.length > 0 ? (
                                            selectedUser.pets.map((pet, index) => (
                                                <article key={`${pet.name || "pet"}-${index}`} className="adminInfoCard">
                                                    <strong>{pet.name || `Augintinis ${index + 1}`}</strong>
                                                    <span>{pet.type || "—"} · {pet.breed || "Veislė nenurodyta"}</span>
                                                    <span>Gimimo data: {formatDate(pet.birthDate)}</span>
                                                    <span>Svoris: {formatPetWeight(pet.weight)}</span>
                                                    <span>Alergijos: {formatList(pet.allergies)}</span>
                                                    <span>Netoleravimai: {formatList(pet.intolerances)}</span>
                                                    <span>Produktai: {Array.isArray(pet.products) ? pet.products.length : 0}</span>
                                                </article>
                                            ))
                                        ) : (
                                            <p>Augintinių nėra.</p>
                                        )}
                                    </div>
                                </div>

                                <div className="adminSubsection">
                                    <h3>Paskutinės vartotojo analizės</h3>
                                    <div className="adminAnalysisList">
                                        {Array.isArray(selectedUser.recentAnalyses) && selectedUser.recentAnalyses.length > 0 ? (
                                            selectedUser.recentAnalyses.map((analysis) => (
                                                <article key={analysis.id} className="adminAnalysisItem">
                                                    <div className="adminAnalysisHeader">
                                                        <strong>{analysis.title || analysis.inputPreview || "Be pavadinimo"}</strong>
                                                        <span>{analysis.userEmail || selectedUser.email}{" \u00b7 "}{formatTimestamp(analysis.createdAt)}</span>
                                                    </div>
                                                    <div className="adminAnalysisMeta">
                                                        <span>{getAnalysisModeLabel(analysis.displayInputMode || analysis.inputMode)}</span>
                                                        <span>{analysis.rating ?? "—"}/10</span>
                                                        <span>{analysis.confidence || "—"}</span>
                                                    </div>
                                                    {analysis.userQueryPreview && (
                                                        <div className="adminAnalysisPreview">
                                                            <span>Vartotojo užklausa</span>
                                                            <p>{analysis.userQueryPreview}</p>
                                                        </div>
                                                    )}
                                                    {analysis.ocrPreview && (
                                                        <div className="adminAnalysisPreview">
                                                            <span>OCR tekstas</span>
                                                            <p>{analysis.ocrPreview}</p>
                                                        </div>
                                                    )}
                                                    {analysis.summary && <p>{analysis.summary}</p>}
                                                </article>
                                            ))
                                        ) : (
                                            <p>Analizių nėra.</p>
                                        )}
                                    </div>
                                </div>
                                </>
                            )}
                        </div>
                    </aside>
                </div>
            )}
        </main>
    );
}
