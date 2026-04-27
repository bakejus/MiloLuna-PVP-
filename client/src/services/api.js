const API_URL = import.meta.env.VITE_API_URL || "";

export async function apiFetch(path, options = {}) {
    const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
    const headers = {
        ...(!isFormData ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
    };

    return fetch(`${API_URL}${path}`, {
        ...options,
        headers,
    });
}
