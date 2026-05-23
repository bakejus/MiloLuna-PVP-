const DISPLAY_NAME_MAX_LENGTH = 60;
const DISPLAY_NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}\s'.-]*$/u;
const DISPLAY_NAME_ERROR = "Varde gali būti tik raidės, tarpai, apostrofai, taškai ir brūkšneliai (iki 60 simbolių).";
const DISPLAY_NAME_REQUIRED_ERROR = "Vardas yra privalomas.";

function normalizeDisplayName(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
}

function validateDisplayName(value, { required = false } = {}) {
    const name = normalizeDisplayName(value);

    if (!name) {
        return required ? DISPLAY_NAME_REQUIRED_ERROR : null;
    }

    if (name.length > DISPLAY_NAME_MAX_LENGTH || !DISPLAY_NAME_PATTERN.test(name)) {
        return DISPLAY_NAME_ERROR;
    }

    return null;
}

module.exports = {
    DISPLAY_NAME_ERROR,
    DISPLAY_NAME_MAX_LENGTH,
    DISPLAY_NAME_REQUIRED_ERROR,
    normalizeDisplayName,
    validateDisplayName,
};
