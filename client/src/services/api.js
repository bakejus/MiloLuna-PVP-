const API_URL = import.meta.env.VITE_API_URL || "";
export const AUTH_EXPIRED_EVENT = "auth-expired";

export function getApiAssetUrl(path) {
    const assetPath = String(path || "").trim();

    if (!assetPath) {
        return "";
    }

    if (/^(https?:)?\/\//i.test(assetPath) || assetPath.startsWith("data:")) {
        return assetPath;
    }

    if (!API_URL) {
        return assetPath;
    }

    return `${API_URL.replace(/\/$/, "")}/${assetPath.replace(/^\//, "")}`;
}

function clearStoredAuth() {
    if (typeof window === "undefined") {
        return false;
    }

    const hadToken = !!localStorage.getItem("token");
    const hadUser = !!localStorage.getItem("user");

    localStorage.removeItem("token");
    localStorage.removeItem("user");

    return hadToken || hadUser;
}

export async function apiFetch(path, options = {}) {
    const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
    const headers = {
        ...(!isFormData ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
    };
    const hasAuthHeader = Object.keys(headers).some(
        (headerName) => headerName.toLowerCase() === "authorization"
    );

    const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers,
    });

    if (response.status === 401 && hasAuthHeader && clearStoredAuth() && typeof window !== "undefined") {
        window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }

    return response;
}
