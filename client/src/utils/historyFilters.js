function matchesSearch(chat, query) {
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) return true;

    const title = String(chat.title || "").toLowerCase();
    const inputText = String(chat.inputText || "").toLowerCase();
    const ocrText = String(chat.ocrText || "").toLowerCase();

    return (
        title.includes(normalizedQuery) ||
        inputText.includes(normalizedQuery) ||
        ocrText.includes(normalizedQuery)
    );
}

function matchesPetFilter(chat, selectedPets) {
    if (selectedPets.length === 0) return true;

    if (chat.petScope === "all") return true;

    const selectedIndexes = Array.isArray(chat.selectedPetIndexes)
        ? chat.selectedPetIndexes.map(String)
        : [];

    return selectedPets.some((pet) =>
        selectedIndexes.includes(String(pet))
    );
}

function matchesDateFilter(chat, filterType) {
    if (filterType === "all") return true;

    const createdAt = new Date(chat.createdAt);

    if (Number.isNaN(createdAt.getTime())) {
        return false;
    }

    const now = new Date();
    const start = new Date();

    if (filterType === "today") {
        return createdAt.toDateString() === now.toDateString();
    }

    if (filterType === "week") {
        start.setDate(now.getDate() - 7);
        return createdAt >= start;
    }

    return true;
}

module.exports = {
    matchesSearch,
    matchesPetFilter,
    matchesDateFilter,
};
