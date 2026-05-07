import { useEffect, useMemo, useState } from "react";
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

function getStoredUser() {
    try {
        return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
        return null;
    }
}

export default function Admin() {
    const [user] = useState(() => getStoredUser());
    const [stats, setStats] = useState(null);
    const [recentUsers, setRecentUsers] = useState([]);
    const [users, setUsers] = useState([]);
    const [search, setSearch] = useState("");
    const [roleFilter, setRoleFilter] = useState("");
    const [planFilter, setPlanFilter] = useState("");
    const [verifiedFilter, setVerifiedFilter] = useState("");
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const isAdmin = user?.role === "admin";
    const token = useMemo(() => localStorage.getItem("token") || "", []);

    async function fetchStats() {
        const res = await apiFetch("/admin/stats", {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Nepavyko gauti statistikos.");
        setStats(data.stats || null);
        setRecentUsers(Array.isArray(data.recentUsers) ? data.recentUsers : []);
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
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Nepavyko gauti vartotojų.");
        setUsers(Array.isArray(data.users) ? data.users : []);
    }

    async function refreshAdminData() {
        if (!isAdmin) {
            setLoading(false);
            return;
        }

        try {
            setError("");
            setLoading(true);
            await Promise.all([fetchStats(), fetchUsers()]);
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

    async function updateUser(targetUserId, updates) {
        try {
            setMessage("");
            setError("");
            const res = await apiFetch(`/admin/users/${targetUserId}`, {
                method: "PATCH",
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                body: JSON.stringify(updates),
            });
            const data = await res.json();
            if (!res.ok) {
                setError(data.error || "Nepavyko atnaujinti vartotojo.");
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
            const data = await res.json();
            if (!res.ok) {
                setError(data.error || "Nepavyko išsiųsti laiško.");
                return;
            }

            setMessage(data.message || "Patvirtinimo laiškas išsiųstas.");
        } catch {
            setError("Serverio klaida.");
        }
    }

    async function deleteUser(targetUser) {
        const confirmed = window.confirm(`Ištrinti vartotoją ${targetUser.email}?`);
        if (!confirmed) return;

        try {
            setMessage("");
            setError("");
            const res = await apiFetch(`/admin/users/${targetUser.id}`, {
                method: "DELETE",
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            const data = await res.json();
            if (!res.ok) {
                setError(data.error || "Nepavyko ištrinti vartotojo.");
                return;
            }

            setMessage(data.message || "Vartotojas ištrintas.");
            await refreshAdminData();
        } catch {
            setError("Serverio klaida.");
        }
    }

    if (!isAdmin) {
        return (
            <main className="adminPage">
                <div className="adminContainer">
                    <section className="adminPanel">
                        <h1>Admin</h1>
                        <p>Ši sritis prieinama tik administratoriams.</p>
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

                <section className="adminPanel">
                    <div className="adminSectionHeader">
                        <div>
                            <h2>Vartotojai</h2>
                            <p>Paieška, filtrai ir greiti veiksmai.</p>
                        </div>
                    </div>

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
                                            <small>Sukurta {formatDate(item.createdAt)}</small>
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
                                            <span>{item.lastAnalysisAt ? formatDate(item.lastAnalysisAt) : "—"}</span>
                                        </td>
                                        <td>
                                            <div className="adminActionGroup">
                                                {!item.emailVerified && (
                                                    <button type="button" className="adminSecondaryBtn" onClick={() => resendVerification(item.id)}>
                                                        Laiškas
                                                    </button>
                                                )}
                                                <button type="button" className="adminDangerBtn" onClick={() => deleteUser(item)}>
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
                </section>

                {recentUsers.length > 0 && (
                    <section className="adminPanel">
                        <div className="adminSectionHeader">
                            <h2>Naujausi vartotojai</h2>
                        </div>
                        <div className="adminRecentList">
                            {recentUsers.map((item) => (
                                <div key={item.id} className="adminRecentItem">
                                    <strong>{item.email}</strong>
                                    <span>{formatDate(item.createdAt)}</span>
                                </div>
                            ))}
                        </div>
                    </section>
                )}
            </div>
        </main>
    );
}
