const express = require("express");
const router = express.Router();
const Analysis = require("../models/analysis");
const { attachUserIfPresent, getUserPlan } = require("../middleware/auth");
const MAX_STABLE_CLAIMS = 5;
const MAX_ANALYSIS_TEXT_LENGTH = 20000;

function normalizeText(value) {
    return String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function toBoolean(value, fallback = false) {
    if (typeof value === "boolean") {
        return value;
    }

    if (typeof value === "string") {
        const normalizedValue = value.trim().toLowerCase();
        if (normalizedValue === "true") return true;
        if (normalizedValue === "false") return false;
    }

    return fallback;
}

function normalizeAnalysisId(value) {
    const id = String(value || "").trim();
    return /^[a-f\d]{24}$/i.test(id) ? id : "";
}

function parseSelectedPetIndexes(requestedPetIndexes) {
    if (Array.isArray(requestedPetIndexes)) {
        return requestedPetIndexes;
    }

    if (typeof requestedPetIndexes === "string") {
        const trimmedValue = requestedPetIndexes.trim();
        if (!trimmedValue) {
            return [];
        }

        try {
            const parsed = JSON.parse(trimmedValue);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    return [];
}

function getValidSelectedPetIndexes(requestedPetIndexes, petsLength) {
    return Array.from(new Set(
        parseSelectedPetIndexes(requestedPetIndexes)
            .map((value) => Number.parseInt(String(value), 10))
            .filter((value) => Number.isInteger(value) && value >= 0 && value < petsLength)
            .map((value) => String(value))
    ));
}

function normalizePetScopeForHistory(requestedPetScope, selectedPetIndexes, petsLength) {
    const normalizedScope = String(requestedPetScope || "all").trim().toLowerCase();

    if (normalizedScope === "none") {
        return "none";
    }

    if (selectedPetIndexes.length > 0 && selectedPetIndexes.length < petsLength) {
        return "custom";
    }

    return "all";
}

function resolvePetInfoForRequest(req, requestedPetScope = "all", requestedPetIndexes = []) {
    const userPets = Array.isArray(req.user?.pets) ? req.user.pets : [];

    if (!req.user?.hasPets || userPets.length === 0) {
        return null;
    }

    const normalizedScope = String(requestedPetScope || "all").trim().toLowerCase();
    if (normalizedScope === "none") {
        return null;
    }

    const parsedSelectedIndexes = getValidSelectedPetIndexes(requestedPetIndexes, userPets.length)
        .map((value) => Number.parseInt(value, 10));

    if (parsedSelectedIndexes.length > 0) {
        return {
            hasPets: true,
            pets: parsedSelectedIndexes.map((index) => userPets[index]),
        };
    }

    if (normalizedScope === "all") {
        return { hasPets: true, pets: userPets };
    }

    if (normalizedScope === "custom") {
        return null;
    }

    const selectedIndex = Number.parseInt(normalizedScope, 10);
    if (Number.isInteger(selectedIndex) && selectedIndex >= 0 && selectedIndex < userPets.length) {
        return { hasPets: true, pets: [userPets[selectedIndex]] };
    }

    return { hasPets: true, pets: userPets };
}

function tokenizeText(value) {
    return normalizeText(value)
        .replace(/[^a-z0-9]+/g, " ")
        .split(/\s+/)
        .map((token) => token.trim())
        .filter(Boolean);
}

function hasLongConsonantRun(token) {
    return /[bcdfghjklmnpqrstvwxz]{5,}/i.test(token);
}

function getInputQualityIssue(value) {
    const rawText = String(value || "").trim();
    const normalized = normalizeText(rawText);
    const tokens = tokenizeText(rawText);
    const alphaTokens = tokens.filter((token) => /[a-z]/.test(token));
    const joinedAlpha = alphaTokens.join("");
    const vowelCount = (joinedAlpha.match(/[aeiouy]/g) || []).length;
    const suspiciousTokens = alphaTokens.filter((token) => {
        const vowelRatio = (token.match(/[aeiouy]/g) || []).length / Math.max(1, token.length);
        return token.length >= 7 && (vowelRatio < 0.18 || hasLongConsonantRun(token));
    });
    const hasProductSignal = /(\d+\s?%|\b(sudetis|ingredient|ingredients|composition|analitin|protein|baltymai|riebalai|fat|fiber|skaidul|ash|pelenai|moisture|dregme|vitamin|mineral|chicken|vistiena|beef|jautiena|lamb|eriena|salmon|lasisa|tuna|tunas|turkey|kalakutiena|duck|antis|rice|ryziai|grain|grud|free|natural|premium|complete|visavertis|adult|puppy|kitten|cat|dog|suo|kate|maistas|pasaras)\b)/i.test(normalized);

    if (rawText.length < 12 || tokens.length < 2) {
        return "insufficient";
    }

    if (alphaTokens.length > 0 && vowelCount === 0) {
        return "gibberish";
    }

    if (suspiciousTokens.length > 0 && alphaTokens.length <= 3) {
        return "gibberish";
    }

    if (suspiciousTokens.length / Math.max(1, alphaTokens.length) >= 0.5 && !hasProductSignal) {
        return "gibberish";
    }

    if (!hasProductSignal && tokens.length < 4) {
        return "insufficient";
    }

    return "";
}

function buildUnusableInputAnalysis(detailLevel, issue) {
    const isGibberish = issue === "gibberish";

    const data = {
        rating: 1,
        confidence: "low",
        detail_level: detailLevel,
        title: isGibberish ? "Neatpažintas tekstas" : "Nepakanka produkto informacijos",
        summary: isGibberish
            ? "Pateiktas tekstas neatrodo kaip suprantama gyvūnų maisto etiketė ar produkto aprašymas, todėl patikimai įvertinti produkto negalima."
            : "Pateikta per mažai informacijos gyvūnų maisto produkto analizei, todėl aukšto patikimumo balo skirti negalima.",
        claims: [],
        pet_assessments: [],
        sources: [],
        missing_info: [
            "Produkto sudėtis arba ingredientų sąrašas.",
            "Analitinės sudedamosios dalys arba maistingumo informacija.",
            "Aiškūs etiketės teiginiai, kuriuos reikia įvertinti.",
        ],
        errors: [isGibberish ? "GIBBERISH_INPUT" : "INSUFFICIENT_PRODUCT_TEXT"],
        allergen_check: {
            checked: false,
            has_matches: false,
            pets: [],
        },
    };

    const resultForDb = {
        ...data,
        model_errors: data.errors,
    };
    delete resultForDb.errors;

    return {
        data,
        resultForDb,
    };
}

function sharedPrefixLength(left, right) {
    const maxLength = Math.min(left.length, right.length);
    let index = 0;

    while (index < maxLength && left[index] === right[index]) {
        index += 1;
    }

    return index;
}

function tokensLooselyMatch(sourceToken, allergyToken) {
    if (!sourceToken || !allergyToken) {
        return false;
    }

    if (sourceToken === allergyToken) {
        return true;
    }

    if (
        (sourceToken.includes(allergyToken) || allergyToken.includes(sourceToken)) &&
        Math.min(sourceToken.length, allergyToken.length) >= 4
    ) {
        return true;
    }

    return (
        sourceToken.length >= 4 &&
        allergyToken.length >= 4 &&
        sharedPrefixLength(sourceToken, allergyToken) >= 3
    );
}

function collectMatchedAllergens(sourceText, allergies) {
    const normalizedSourceText = normalizeText(sourceText);
    const sourceTokens = tokenizeText(sourceText);
    const matches = [];
    const seen = new Set();

    (Array.isArray(allergies) ? allergies : []).forEach((allergy) => {
        const normalizedAllergy = normalizeText(allergy).trim();
        if (!normalizedAllergy) {
            return;
        }

        if (normalizedSourceText.includes(normalizedAllergy)) {
            if (!seen.has(normalizedAllergy)) {
                seen.add(normalizedAllergy);
                matches.push(allergy);
            }
            return;
        }

        const allergyTokens = tokenizeText(allergy);
        const matchedToken = sourceTokens.find((sourceToken) =>
            allergyTokens.some((allergyToken) => tokensLooselyMatch(sourceToken, allergyToken))
        );

        if (matchedToken && !seen.has(normalizedAllergy)) {
            seen.add(normalizedAllergy);
            matches.push(allergy);
        }
    });

    return matches;
}

function getPetKeywords(pet) {
    return [
        pet?.name,
        pet?.breed,
        ...(Array.isArray(pet?.allergies) ? pet.allergies : []),
        ...(Array.isArray(pet?.intolerances) ? pet.intolerances : []),
        ...(Array.isArray(pet?.diseases) ? pet.diseases : []),
    ]
        .map((value) => normalizeText(value).trim())
        .filter(Boolean);
}

function textContainsAnyPattern(text, patterns) {
    return patterns.some((pattern) => pattern.test(text));
}

function detectTargetPetTypes(text) {
    const normalizedText = ` ${normalizeText(text)} `;
    const detectedTypes = new Set();

    const catPatterns = [
        /\bcat\b/,
        /\bcats\b/,
        /\bkitten\b/,
        /\bkittens\b/,
        /\bfeline\b/,
        /\bkate\b/,
        /\bkates\b/,
        /\bkatems\b/,
        /\bkaciu\b/,
    ];
    const dogPatterns = [
        /\bdog\b/,
        /\bdogs\b/,
        /\bpuppy\b/,
        /\bpuppies\b/,
        /\bcanine\b/,
        /\bsuo\b/,
        /\bsunims\b/,
        /\bsunu\b/,
    ];
    const otherPetTypePatterns = [
        {
            type: "triusis",
            patterns: [
                /\brabbit\b/,
                /\brabbits\b/,
                /\bbunny\b/,
                /\bbunnies\b/,
                /\btriusis\b/,
                /\btriusiai\b/,
                /\btriusiu\b/,
                /\btriusiam\b/,
                /\btriusiams\b/,
            ],
        },
        {
            type: "grauzikas",
            patterns: [
                /\bhamster\b/,
                /\bhamsters\b/,
                /\bguinea pig\b/,
                /\bguinea pigs\b/,
                /\bchinchilla\b/,
                /\bchinchillas\b/,
                /\bgerbil\b/,
                /\bgerbils\b/,
                /\bdegu\b/,
                /\bdegus\b/,
                /\bmouse\b/,
                /\bmice\b/,
                /\brat\b/,
                /\brats\b/,
                /\bgrauzikas\b/,
                /\bgrauzikai\b/,
                /\bgrauzikams\b/,
                /\bziurkenas\b/,
                /\bziurkenai\b/,
                /\bziurkenams\b/,
                /\bjuros kiaulyte\b/,
                /\bjuros kiaulytes\b/,
                /\bsinsila\b/,
                /\bsinsilos\b/,
            ],
        },
        {
            type: "paukstis",
            patterns: [
                /\bbird\b/,
                /\bbirds\b/,
                /\bparrot\b/,
                /\bparrots\b/,
                /\bcanary\b/,
                /\bcanaries\b/,
                /\bparakeet\b/,
                /\bparakeets\b/,
                /\bpaukstis\b/,
                /\bpauksciai\b/,
                /\bpauksciams\b/,
                /\bpapuga\b/,
                /\bpapugos\b/,
                /\bpapugoms\b/,
                /\bkanarele\b/,
                /\bkanareles\b/,
            ],
        },
        {
            type: "zuvis",
            patterns: [
                /\bfish\b/,
                /\bfishes\b/,
                /\baquarium\b/,
                /\bpond fish\b/,
                /\bzuvis\b/,
                /\bzuvys\b/,
                /\bzuvims\b/,
                /\bakvariumo\b/,
            ],
        },
        {
            type: "vezlys",
            patterns: [
                /\bturtle\b/,
                /\bturtles\b/,
                /\btortoise\b/,
                /\btortoises\b/,
                /\bvezlys\b/,
                /\bvezliai\b/,
                /\bvezliams\b/,
            ],
        },
        {
            type: "reptilija",
            patterns: [
                /\breptile\b/,
                /\breptiles\b/,
                /\blizard\b/,
                /\blizards\b/,
                /\bbearded dragon\b/,
                /\bsnake\b/,
                /\bsnakes\b/,
                /\breptilija\b/,
                /\breptilijos\b/,
                /\breptilijoms\b/,
                /\bdriezas\b/,
                /\bdriezai\b/,
                /\bgyvate\b/,
                /\bgyvates\b/,
            ],
        },
        {
            type: "arklys",
            patterns: [
                /\bhorse\b/,
                /\bhorses\b/,
                /\bpony\b/,
                /\bponies\b/,
                /\barklys\b/,
                /\barkliai\b/,
                /\barkliams\b/,
                /\bponis\b/,
                /\bponiai\b/,
            ],
        },
    ];

    if (textContainsAnyPattern(normalizedText, catPatterns)) {
        detectedTypes.add("kate");
    }

    if (textContainsAnyPattern(normalizedText, dogPatterns)) {
        detectedTypes.add("suo");
    }

    otherPetTypePatterns.forEach(({ type, patterns }) => {
        if (textContainsAnyPattern(normalizedText, patterns)) {
            detectedTypes.add(type);
        }
    });

    return detectedTypes;
}

function normalizeRequestString(value) {
    if (typeof value !== "string") {
        return "";
    }

    return value.trim();
}

function getProductTargetTypeLabel(type) {
    const normalizedType = normalizeText(type).trim();
    if (normalizedType === "kate") return "katėms";
    if (normalizedType === "suo") return "šunims";
    if (normalizedType === "triusis") return "triušiams";
    if (normalizedType === "grauzikas") return "graužikams";
    if (normalizedType === "paukstis") return "paukščiams";
    if (normalizedType === "zuvis") return "žuvims";
    if (normalizedType === "vezlys") return "vėžliams";
    if (normalizedType === "reptilija") return "reptilijoms";
    if (normalizedType === "arklys") return "arkliams";
    return "kitai gyvūnų rūšiai";
}

function getPetDativeLabel(type) {
    const normalizedType = normalizeText(type).trim();
    if (normalizedType === "kate") return "katei";
    if (normalizedType === "suo") return "šuniui";
    return "šiam augintiniui";
}

function buildSpeciesMismatchWarning(productTargetTypes, petType) {
    const normalizedPetType = normalizeText(petType).trim();
    if (!normalizedPetType || productTargetTypes.size === 0 || productTargetTypes.size > 1) {
        return null;
    }

    if (!productTargetTypes.has(normalizedPetType)) {
        const productType = Array.from(productTargetTypes)[0];
        if (productType && !["kate", "suo"].includes(productType)) {
            return `Produktas skirtas ${getProductTargetTypeLabel(productType)}, todėl yra visiškai netinkamas ${getPetDativeLabel(normalizedPetType)}.`;
        }

        if (productTargetTypes.has("kate") && normalizedPetType === "suo") {
            return "Produktas skirtas katėms, todėl jo maistinė sudėtis gali neatitikti šuns fiziologinių poreikių.";
        }

        if (productTargetTypes.has("suo") && normalizedPetType === "kate") {
            return "Produktas skirtas šunims, todėl jo maistinė sudėtis gali neatitikti katės fiziologinių poreikių.";
        }
    }

    return null;
}

function classifyPetWarning(message) {
    const normalizedMessage = normalizeText(message);

    if (
        normalizedMessage.includes("visiskai netink") ||
        (
            normalizedMessage.includes("produktas skirtas") &&
            (
                normalizedMessage.includes("rabbit") ||
                normalizedMessage.includes("bunny") ||
                normalizedMessage.includes("trius") ||
                normalizedMessage.includes("grauz") ||
                normalizedMessage.includes("hamster") ||
                normalizedMessage.includes("guinea") ||
                normalizedMessage.includes("chinchilla") ||
                normalizedMessage.includes("bird") ||
                normalizedMessage.includes("paukst") ||
                normalizedMessage.includes("parrot") ||
                normalizedMessage.includes("fish") ||
                normalizedMessage.includes("zuv") ||
                normalizedMessage.includes("turtle") ||
                normalizedMessage.includes("vezl") ||
                normalizedMessage.includes("reptil") ||
                normalizedMessage.includes("lizard") ||
                normalizedMessage.includes("snake") ||
                normalizedMessage.includes("horse") ||
                normalizedMessage.includes("arkl")
            )
        )
    ) {
        return "fatal_species_mismatch";
    }

    if (
        normalizedMessage.includes("produktas skirtas katems") ||
        normalizedMessage.includes("produktas skirtas sunims") ||
        normalizedMessage.includes("neatitinka suns") ||
        normalizedMessage.includes("neatitinka kates") ||
        normalizedMessage.includes("suns fiziologiniu poreikiu") ||
        normalizedMessage.includes("kates fiziologiniu poreikiu")
    ) {
        return "species_mismatch";
    }

    if (
        normalizedMessage.includes("kaciuk") ||
        normalizedMessage.includes("menes") ||
        normalizedMessage.includes("amzi") ||
        normalizedMessage.includes("met") ||
        normalizedMessage.includes("suaug")
    ) {
        return "age";
    }

    if (
        normalizedMessage.includes("alerg") ||
        normalizedMessage.includes("alergen") ||
        normalizedMessage.includes("vist") ||
        normalizedMessage.includes("kviec")
    ) {
        return "allergy";
    }

    if (
        normalizedMessage.includes("diabet") ||
        normalizedMessage.includes("baltym") ||
        normalizedMessage.includes("sutrik") ||
        normalizedMessage.includes("speciali dieta")
    ) {
        return "disease";
    }

    if (
        normalizedMessage.includes("netink") ||
        normalizedMessage.includes("pavoj") ||
        normalizedMessage.includes("rizik") ||
        normalizedMessage.includes("neatit")
    ) {
        return "overall";
    }

    return "other";
}

function compressPetWarnings(warnings, pet) {
    if (!Array.isArray(warnings) || warnings.length === 0) {
        return [];
    }

    const matchedAllergens = new Set(
        (Array.isArray(pet?.matched_allergens) ? pet.matched_allergens : [])
            .map((value) => normalizeText(value).trim())
            .filter(Boolean)
    );

    const filteredWarnings = warnings.filter((warning) => {
        const normalizedWarning = normalizeText(warning);

        if (
            matchedAllergens.size > 0 &&
            (normalizedWarning.includes("alerg") ||
                normalizedWarning.includes("alergen") ||
                normalizedWarning.includes("vist") ||
                normalizedWarning.includes("kviec"))
        ) {
            for (const allergen of matchedAllergens) {
                if (normalizedWarning.includes(allergen)) {
                    return false;
                }
            }
        }

        return true;
    });

    const seenBuckets = new Set();
    const uniqueWarnings = [];

    for (const warning of filteredWarnings) {
        const normalizedWarning = normalizeText(warning);
        if (uniqueWarnings.some((existing) => normalizeText(existing) === normalizedWarning)) {
            continue;
        }

        const bucket = classifyPetWarning(warning);
        if (seenBuckets.has(bucket)) {
            continue;
        }

        seenBuckets.add(bucket);
        uniqueWarnings.push(warning);
    }

    return uniqueWarnings.slice(0, 3);
}

function normalizePetAssessments(petAssessments, petInfo) {
    const pets = Array.isArray(petInfo?.pets) ? petInfo.pets : [];
    if (pets.length === 0) {
        return [];
    }

    const safeAssessments = Array.isArray(petAssessments) ? petAssessments : [];
    const usedAssessmentIndexes = new Set();

    return pets.map((pet, petIndex) => {
        const normalizedPetName = normalizeText(pet?.name).trim();
        const normalizedPetType = normalizeText(pet?.type).trim();

        let matchedAssessmentIndex = safeAssessments.findIndex((assessment, assessmentIndex) => {
            if (usedAssessmentIndexes.has(assessmentIndex)) {
                return false;
            }

            const normalizedAssessmentName = normalizeText(assessment?.name).trim();
            const normalizedAssessmentType = normalizeText(assessment?.type).trim();

            return (
                normalizedPetName &&
                normalizedAssessmentName &&
                normalizedPetName === normalizedAssessmentName &&
                normalizedPetType === normalizedAssessmentType
            );
        });

        if (matchedAssessmentIndex < 0) {
            matchedAssessmentIndex = safeAssessments.findIndex((assessment, assessmentIndex) => {
                if (usedAssessmentIndexes.has(assessmentIndex)) {
                    return false;
                }

                const normalizedAssessmentType = normalizeText(assessment?.type).trim();
                return normalizedPetType && normalizedPetType === normalizedAssessmentType;
            });
        }

        if (matchedAssessmentIndex < 0 && petIndex < safeAssessments.length && !usedAssessmentIndexes.has(petIndex)) {
            matchedAssessmentIndex = petIndex;
        }

        const matchedAssessment = matchedAssessmentIndex >= 0 ? safeAssessments[matchedAssessmentIndex] : null;
        if (matchedAssessmentIndex >= 0) {
            usedAssessmentIndexes.add(matchedAssessmentIndex);
        }

        return {
            name: String(pet?.name || matchedAssessment?.name || "").trim(),
            type: String(pet?.type || matchedAssessment?.type || "").trim(),
            warnings: uniqueStringList(matchedAssessment?.warnings),
        };
    });
}

function addDeterministicPetWarnings(petAssessments, petInfo, sourceText) {
    const productTargetTypes = detectTargetPetTypes(sourceText);
    const pets = Array.isArray(petInfo?.pets) ? petInfo.pets : [];

    return (Array.isArray(petAssessments) ? petAssessments : []).map((assessment, index) => {
        const pet = pets[index] || assessment;
        const speciesMismatchWarning = buildSpeciesMismatchWarning(productTargetTypes, pet?.type || assessment?.type);

        return {
            ...assessment,
            warnings: uniqueStringList([
                ...(Array.isArray(assessment?.warnings) ? assessment.warnings : []),
                ...(speciesMismatchWarning ? [speciesMismatchWarning] : []),
            ]),
        };
    });
}

function petKey(name, type) {
    return `${normalizeText(name).trim()}::${normalizeText(type).trim()}`;
}

function calculatePetCompatibilityScore(petAssessment, allergenCheckPet) {
    const warnings = Array.isArray(petAssessment?.warnings) ? petAssessment.warnings : [];
    const matchedAllergens = Array.isArray(allergenCheckPet?.matched_allergens)
        ? allergenCheckPet.matched_allergens
        : [];
    const warningBuckets = new Set(
        warnings
            .map((warning) => classifyPetWarning(warning))
            .filter(Boolean)
    );

    let penalty = 0;

    if (matchedAllergens.length > 0) {
        penalty += 4 + Math.max(0, matchedAllergens.length - 1) * 1.5;
    }

    if (warningBuckets.has("fatal_species_mismatch")) penalty += 8.0;
    if (warningBuckets.has("species_mismatch")) penalty += 4.0;
    if (warningBuckets.has("allergy")) penalty += 2.5;
    if (warningBuckets.has("disease")) penalty += 2.25;
    if (warningBuckets.has("age")) penalty += 1.75;
    if (warningBuckets.has("overall")) penalty += 1.5;
    if (warningBuckets.has("other")) penalty += 0.75;

    return clampScore(Math.round(10 - penalty));
}

function enrichPetAssessmentsWithCompatibility(petAssessments, allergenCheck) {
    const allergenPets = Array.isArray(allergenCheck?.pets) ? allergenCheck.pets : [];
    const allergenLookup = new Map(
        allergenPets.map((pet) => [petKey(pet?.name, pet?.type), pet])
    );

    return (Array.isArray(petAssessments) ? petAssessments : []).map((assessment) => {
        const matchedAllergenPet = allergenLookup.get(petKey(assessment?.name, assessment?.type));
        const matchedAllergens = Array.isArray(matchedAllergenPet?.matched_allergens)
            ? matchedAllergenPet.matched_allergens.filter(Boolean)
            : [];

        return {
            ...assessment,
            matched_allergens: matchedAllergens,
            compatibility_score: calculatePetCompatibilityScore(assessment, matchedAllergenPet),
        };
    });
}

function enrichAllergenCheckPetsWithCompatibility(allergenCheck, petAssessments) {
    if (!allergenCheck || !Array.isArray(allergenCheck.pets)) {
        return allergenCheck;
    }

    const assessmentLookup = new Map(
        (Array.isArray(petAssessments) ? petAssessments : [])
            .map((assessment) => [petKey(assessment?.name, assessment?.type), assessment])
    );

    return {
        ...allergenCheck,
        pets: allergenCheck.pets.map((pet) => {
            const matchedAssessment = assessmentLookup.get(petKey(pet?.name, pet?.type));

            return {
                ...pet,
                compatibility_score: matchedAssessment?.compatibility_score ?? 10,
            };
        }),
    };
}

function buildAllergenCheck(text, petInfo, petAssessments = []) {
    if (!petInfo?.hasPets || !Array.isArray(petInfo.pets) || petInfo.pets.length === 0) {
        return {
            checked: false,
            has_matches: false,
            pets: [],
        };
    }

    const pets = petInfo.pets.map((pet, index) => {
        const assessmentWarnings = Array.isArray(petAssessments[index]?.warnings)
            ? petAssessments[index].warnings
            : [];
        const sourceText = [text, ...assessmentWarnings].filter(Boolean).join(" ");
        const matchedAllergens = collectMatchedAllergens(sourceText, [
            ...(Array.isArray(pet?.allergies) ? pet.allergies : []),
            ...(Array.isArray(pet?.intolerances) ? pet.intolerances : []),
        ]);

        return {
            name: pet.name,
            type: pet.type,
            matched_allergens: matchedAllergens,
            warnings: compressPetWarnings(uniqueStringList(assessmentWarnings), {
                matched_allergens: matchedAllergens,
            }),
        };
    });

    return {
        checked: true,
        has_matches: pets.some((pet) => pet.matched_allergens.length > 0),
        pets,
    };
}

function claimTextsLooselyMatch(left, right) {
    const normalizedLeft = normalizeText(left).trim();
    const normalizedRight = normalizeText(right).trim();

    if (!normalizedLeft || !normalizedRight) {
        return false;
    }

    if (normalizedLeft === normalizedRight) {
        return true;
    }

    if (normalizedLeft.includes(normalizedRight) || normalizedRight.includes(normalizedLeft)) {
        return true;
    }

    const leftTokens = tokenizeText(left);
    const rightTokens = tokenizeText(right);
    const sharedTokenCount = leftTokens.filter((token) => rightTokens.includes(token)).length;

    return sharedTokenCount >= Math.min(2, leftTokens.length, rightTokens.length);
}

function claimRiskWeight(level) {
    if (level === "high") return 3;
    if (level === "medium") return 2;
    if (level === "low") return 1;
    return 0;
}

function clampScore(value, min = 1, max = 10) {
    return Math.min(max, Math.max(min, value));
}

function normalizeAnalysisScore(value) {
    const score = Number(value);
    if (!Number.isFinite(score)) {
        return null;
    }

    return clampScore(Math.round(score));
}

function normalizeScoreBaseline(scoreBaseline) {
    let parsedBaseline = scoreBaseline;

    if (typeof parsedBaseline === "string") {
        try {
            parsedBaseline = JSON.parse(parsedBaseline);
        } catch {
            parsedBaseline = null;
        }
    }

    if (!parsedBaseline || typeof parsedBaseline !== "object") {
        return null;
    }

    const normalizePetScores = (pets) => (Array.isArray(pets) ? pets : [])
        .map((pet) => ({
            name: String(pet?.name || "").trim(),
            type: String(pet?.type || "").trim(),
            compatibility_score: normalizeAnalysisScore(pet?.compatibility_score),
        }))
        .filter((pet) => pet.compatibility_score !== null);

    return {
        rating: normalizeAnalysisScore(parsedBaseline.rating),
        pet_assessments: normalizePetScores(parsedBaseline.pet_assessments),
        allergen_check: {
            pets: normalizePetScores(parsedBaseline.allergen_check?.pets),
        },
    };
}

function applyScoreBaselineToDetailedAnalysis(analysisResult, scoreBaseline) {
    const baseline = normalizeScoreBaseline(scoreBaseline);
    if (!analysisResult || !baseline) {
        return analysisResult;
    }

    const assessmentScores = baseline.pet_assessments;
    const allergenScores = baseline.allergen_check.pets;
    const scoreLookup = new Map(
        [...assessmentScores, ...allergenScores]
            .map((pet) => [petKey(pet?.name, pet?.type), pet.compatibility_score])
            .filter(([, score]) => score !== null)
    );

    function resolvePetScore(pet, index) {
        const keyedScore = scoreLookup.get(petKey(pet?.name, pet?.type));
        if (keyedScore !== undefined) {
            return keyedScore;
        }

        return assessmentScores[index]?.compatibility_score
            ?? allergenScores[index]?.compatibility_score
            ?? normalizeAnalysisScore(pet?.compatibility_score)
            ?? 10;
    }

    if (baseline.rating !== null) {
        analysisResult.rating = baseline.rating;
    }

    if (Array.isArray(analysisResult.pet_assessments)) {
        analysisResult.pet_assessments = analysisResult.pet_assessments.map((assessment, index) => ({
            ...assessment,
            compatibility_score: resolvePetScore(assessment, index),
        }));
    }

    if (Array.isArray(analysisResult.allergen_check?.pets)) {
        analysisResult.allergen_check = {
            ...analysisResult.allergen_check,
            pets: analysisResult.allergen_check.pets.map((pet, index) => ({
                ...pet,
                compatibility_score: resolvePetScore(pet, index),
            })),
        };
    }

    return analysisResult;
}

function calculateOverallReliabilityRating(analysisResult) {
    const claims = Array.isArray(analysisResult?.claims) ? analysisResult.claims : [];
    const missingInfo = Array.isArray(analysisResult?.missing_info) ? analysisResult.missing_info : [];
    const errors = Array.isArray(analysisResult?.errors) ? analysisResult.errors : [];
    const hasFatalAnalysisError = errors.some((error) => {
        const text = String(error || "").toUpperCase();
        return (
            text.includes("EMPTY_INPUT") ||
            text.includes("GIBBERISH_INPUT") ||
            text.includes("INSUFFICIENT_PRODUCT_TEXT") ||
            text.includes("UNAVAILABLE") ||
            text.includes("SERVERERROR") ||
            text.includes("MODEL") ||
            text.includes("FILE SEARCH")
        );
    });

    if (hasFatalAnalysisError) {
        return 1;
    }

    const claimPenalty = claims.reduce((total, claim) => {
        if (claim?.risk_level === "high") return total + 2.0;
        if (claim?.risk_level === "medium") return total + 1.1;
        if (claim?.risk_level === "low") return total + 0.5;
        return total;
    }, 0);
    const errorPenalty = Math.min(3, errors.length) * 0.9;
    const missingInfoPenalty = Math.min(4, missingInfo.length) * 0.35;

    return clampScore(Math.round(10 - claimPenalty - errorPenalty - missingInfoPenalty));
}

function uniqueStringList(values) {
    return [...new Set(
        (Array.isArray(values) ? values : [])
            .map((value) => String(value || "").trim())
            .filter(Boolean)
    )];
}

function buildAnalysisTitle(...candidates) {
    const sourceText = candidates
        .map((value) => String(value || "").trim())
        .find(Boolean);

    if (!sourceText) {
        return "";
    }

    const words = sourceText.split(/\s+/).filter(Boolean);
    let shortTitle = words.slice(0, 12).join(" ");

    while (/\b(ir|su|bei|and|with)$/i.test(shortTitle) && shortTitle.split(/\s+/).length > 1) {
        shortTitle = shortTitle.split(/\s+/).slice(0, -1).join(" ");
    }

    if ((shortTitle.match(/\(/g) || []).length > (shortTitle.match(/\)/g) || []).length) {
        shortTitle = shortTitle.replace(/\s*\([^()]*$/g, "").trim();
    }

    return shortTitle.replace(/\s+[,;/(-]*$/g, "").trim();
}

function cleanExtractedComponent(value) {
    return String(value || "")
        .replace(/^(sudėtis|sudetis|sudedamosios dalys|ingredients|composition|constituents|additives|priedai)\s*[:.-]?\s*/i, "")
        .replace(/\b(\d{1,3})\s*([,.])\s*(\d+)\s*%/g, "$1,$3%")
        .replace(/\b(\d{1,2})\s+(\d)\s*%/g, "$1,$2%")
        .replace(/\b(\d{1,3})\s*%/g, "$1%")
        .replace(/^including\s+\d{1,3}(?:[,.]\d+)?%$/i, "")
        .replace(/^including\s+(\d{1,3}(?:[,.]\d+)?)%\s+(.+)$/i, "$2 $1%")
        .replace(/^(\d{1,3}(?:[,.]\d+)?)%\s+(.+)$/i, "$2 $1%")
        .replace(/\s+/g, " ")
        .replace(/^[\s:;,.•*-]+|[\s:;,.•*-]+$/g, "")
        .trim();
}

function foldComponentText(value) {
    return String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function coalesceSplitPercentageComponents(values) {
    const result = [];
    const components = (Array.isArray(values) ? values : [])
        .map(cleanExtractedComponent)
        .filter(Boolean);

    for (let index = 0; index < components.length; index += 1) {
        const current = components[index];
        const next = components[index + 1];
        const splitMatch = current.match(/^(.+?\D)\s+(\d{1,2})$/);
        const fractionMatch = next?.match(/^(\d)\s*%$/);

        if (splitMatch && fractionMatch) {
            result.push(cleanExtractedComponent(`${splitMatch[1]} ${splitMatch[2]},${fractionMatch[1]}%`));
            index += 1;
            continue;
        }

        if (/^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/i.test(next || "") && /\b(copper|vario|rame|iron|zinc|manganese)\b/i.test(foldComponentText(current))) {
            result.push(cleanExtractedComponent(`${current} ${next}`));
            index += 1;
            continue;
        }

        result.push(current);
    }

    return result;
}

function expandComponentCandidates(values) {
    const result = [];

    (Array.isArray(values) ? values : []).forEach((value) => {
        const component = cleanExtractedComponent(value);
        const parentheticalMatch = component.match(/^(.+?)\s*\(([^()]*)\)\s*$/);

        if (!parentheticalMatch) {
            result.push(component);
            return;
        }

        const [, baseComponent, parentheticalText] = parentheticalMatch;
        result.push(cleanExtractedComponent(baseComponent));

        if (/%/.test(parentheticalText)) {
            parentheticalText
                .split(/,(?!\d)/)
                .map(cleanExtractedComponent)
                .filter(Boolean)
                .forEach((nestedComponent) => result.push(nestedComponent));
        }
    });

    return result;
}

function componentNameKey(value) {
    const folded = foldComponentText(value)
        .replace(/\b\d{1,3}(?:[,.]\d+)?\s*(?:mg|g|kg|mcg|iu|tv)\b/g, " ")
        .replace(/\b\d{1,3}(?:[,.]\d+)?\s*%?\b/g, " ")
        .replace(/\b(?:of which|including|includes|incl|min|max)\b/g, " ")
        .replace(/\b(?:in chunks|chunks|in gravy|in jelly|fresh|dried|dehydrated|ground|powdered)\b/g, " ")
        .replace(/[^a-z\s-]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    return folded
        .replace(/\b(?:meat|mesa)\b(?:\s+\w+){0,4}\s+\b(?:animal|gyvuniniai|gyvunines|mesos)\b(?:\s+\w+){0,4}\s+\b(?:derivatives|by-products|products|produktai)\b/g, "animal origin")
        .replace(/\b(?:fish|zuvis|zuvies)\b(?:\s+\w+){0,4}\s+\b(?:derivatives|by-products|products|produktai)\b/g, "fish derivatives")
        .replace(/\b(?:vegetable|vegetables|darzoviu)\b(?:\s+\w+){0,4}\s+\b(?:derivatives|by-products|products|produktai)\b/g, "vegetable derivatives")
        .replace(/\bderivatives\s+of\s+vegetable\s+origin\b/g, "vegetable derivatives")
        .replace(/\b(?:products?|produktai)\s+(?:from\s+)?(?:the\s+)?processing\s+of\s+(?:vegetables?|darzoviu)\b/g, "vegetable derivatives")
        .replace(/\b(?:copper|vario|rame)\b\s*(?:ii|)?\s*(?:sulfate|sulphate|sulfatas|solfato)\b/g, "copper ii sulfate")
        .replace(/\bsolfato\s+di\s+rame\s*(?:ii)?\b/g, "copper ii sulfate")
        .replace(/\b(?:zinc|cinko)\b\s*(?:oxide|oksidas)\b/g, "zinc oxide")
        .replace(/\b(?:manganese|mangano)\b\s*(?:sulfate|sulphate|sulfatas)\b/g, "manganese sulfate")
        .replace(/\b(?:calcium|kalcio)\b\s*(?:iodate|jodatas)\b/g, "calcium iodate")
        .replace(/\b(?:vit|vitamin)\s*[a-z0-9]+\b/g, " ")
        .replace(/\bvanduo\b/g, "water")
        .replace(/\bvistienos?\s+(?:karkasas|skerdena)\b/g, "chicken frame")
        .replace(/\bchicken\s+(?:frame|carcass)\b/g, "chicken frame")
        .replace(/\btuno\s+salutiniai\s+produktai\b/g, "tuna by-products")
        .replace(/\btuna\s+by-products?\b/g, "tuna by-products")
        .replace(/\bskumbres\s+salutiniai\s+produktai\b/g, "mackerel by-products")
        .replace(/\bmackerel\s+by-products?\b/g, "mackerel by-products")
        .replace(/\bkvietiniai\s+miltai\b/g, "wheat flour")
        .replace(/\bzoleles\b/g, "herb processing products")
        .replace(/\bsugar\s+beet\s+pulp\b/g, "beet pulp")
        .replace(/\bmesa ir mesos perdirbimo produktai\b/g, "animal origin")
        .replace(/\bmeat and animal derivatives\b/g, "animal origin")
        .replace(/\bzuvis ir zuvies perdirbimo produktai\b/g, "fish derivatives")
        .replace(/\bfish and fish derivatives\b/g, "fish derivatives")
        .replace(/\bdarzoviu perdirbimo produktai\b/g, "vegetable derivatives")
        .replace(/\bivairus cukrus\b/g, "various sugars")
        .replace(/\bvarious sugars\b/g, "various sugars")
        .replace(/\bmineralai\b/g, "minerals")
        .replace(/\bmėsa ir šalutiniai gyvūniniai produktai\b/g, "animal origin")
        .replace(/\bmesa ir salutiniai gyvuniniai produktai\b/g, "animal origin")
        .replace(/\bmeat and animal by-products\b/g, "animal origin")
        .replace(/\bingredients of animal origin in chunks\b/g, "animal origin")
        .replace(/\bof animal origin in chunks\b/g, "animal origin")
        .replace(/\banimal origin in chunks\b/g, "animal origin")
        .replace(/\bof animal origin\b/g, "animal origin")
        .replace(/\bproducts? of animal origin\b/g, "animal origin")
        .replace(/\bjautiena\b/g, "beef")
        .replace(/\btriusiena\b/g, "rabbit")
        .replace(/\blasis(?:a|os)\b/g, "salmon")
        .replace(/\bsultinys\b/g, "broth")
        .replace(/\bryziu miltai\b/g, "rice flour")
        .replace(/\bcukriniu runkeliu grieziniai\b/g, "beet pulp")
        .replace(/\bkvieciu glitimas\b/g, "wheat gluten")
        .replace(/\bzoleliu perdirbimo produktai\b/g, "herb processing products")
        .replace(/\bproducts from (the )?processing of herbs\b/g, "herb processing products")
        .replace(/\bkalcio jodatas\b/g, "calcium iodate")
        .replace(/\bvario ii sulfatas\b/g, "copper ii sulfate")
        .replace(/\bsolfato di rame\b/g, "copper ii sulfate")
        .replace(/\bsolfato di rame ii\b/g, "copper ii sulfate")
        .replace(/\bmangano sulfatas\b/g, "manganese sulfate")
        .replace(/\bcinko oksidas\b/g, "zinc oxide")
        .replace(/\bgalviju odos?\b/g, "rawhide")
        .replace(/\bbovine hides?\b/g, "rawhide")
        .replace(/\bbeef hides?\b/g, "rawhide")
        .replace(/\bvistien(?:a|os)\b/g, "chicken")
        .replace(/\bkrakmolas\b/g, "starch")
        .replace(/\bglicerinas\b/g, "glycerin")
        .replace(/\bglycerine\b/g, "glycerin")
        .replace(/\bdruska\b/g, "salt")
        .replace(/\s+/g, " ")
        .trim();
}

function normalizeComponentKeyForComparison(key) {
    return String(key || "")
        .split(/\s+/)
        .filter(Boolean)
        .map((token) => {
            if (token.length > 4 && token.endsWith("ies")) {
                return `${token.slice(0, -3)}y`;
            }
            if (token.length > 4 && token.endsWith("es")) {
                return token.slice(0, -2);
            }
            if (token.length > 4 && token.endsWith("s") && !token.endsWith("ss")) {
                return token.slice(0, -1);
            }
            return token;
        })
        .join(" ");
}

function getSortedComponentKey(value) {
    return normalizeComponentKeyForComparison(value)
        .split(/\s+/)
        .filter(Boolean)
        .sort()
        .join(" ");
}

function levenshteinDistance(left, right) {
    const a = String(left || "");
    const b = String(right || "");

    if (a === b) return 0;
    if (!a) return b.length;
    if (!b) return a.length;

    const previous = Array.from({ length: b.length + 1 }, (_, index) => index);

    for (let i = 1; i <= a.length; i += 1) {
        let diagonal = previous[0];
        previous[0] = i;

        for (let j = 1; j <= b.length; j += 1) {
            const above = previous[j];
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            previous[j] = Math.min(
                previous[j] + 1,
                previous[j - 1] + 1,
                diagonal + cost
            );
            diagonal = above;
        }
    }

    return previous[b.length];
}

function hasSingleAdjacentTransposition(left, right) {
    const a = String(left || "");
    const b = String(right || "");

    if (a.length !== b.length || a.length < 4) {
        return false;
    }

    const differingIndexes = [];
    for (let index = 0; index < a.length; index += 1) {
        if (a[index] !== b[index]) {
            differingIndexes.push(index);
        }
    }

    return differingIndexes.length === 2 &&
        differingIndexes[1] === differingIndexes[0] + 1 &&
        a[differingIndexes[0]] === b[differingIndexes[1]] &&
        a[differingIndexes[1]] === b[differingIndexes[0]];
}

function areComponentKeysNearDuplicate(leftKey, rightKey) {
    if (!leftKey || !rightKey) {
        return false;
    }

    if (leftKey === rightKey) {
        return true;
    }

    const left = normalizeComponentKeyForComparison(leftKey);
    const right = normalizeComponentKeyForComparison(rightKey);

    if (left === right) {
        return true;
    }

    const leftTokens = left.split(/\s+/).filter(Boolean);
    const rightTokens = right.split(/\s+/).filter(Boolean);

    if (leftTokens.length >= 2 && rightTokens.length >= 2 && getSortedComponentKey(left) === getSortedComponentKey(right)) {
        return true;
    }

    if (left[0] !== right[0]) {
        return false;
    }

    const minLength = Math.min(left.length, right.length);
    const distance = levenshteinDistance(left, right);

    if (minLength >= 7 && distance <= 1) {
        return true;
    }

    if (hasSingleAdjacentTransposition(left, right)) {
        return true;
    }

    return minLength >= 12 &&
        leftTokens.length === rightTokens.length &&
        distance <= 2;
}

function findExistingComponentKey(byKey, nameKey) {
    if (byKey.has(nameKey)) {
        return nameKey;
    }

    for (const existingKey of byKey.keys()) {
        if (areComponentKeysNearDuplicate(existingKey, nameKey)) {
            return existingKey;
        }
    }

    return "";
}

function isHerbSubcomponentKey(nameKey) {
    return /^(thyme|sage|parsley|oregano|basil|rosemary|dill|mint|chamomile|tarragon|marjoram)$/.test(nameKey);
}

function componentQualityScore(value) {
    const folded = foldComponentText(value);
    let score = 0;

    if (/\d{1,3}(?:[,.]\d+)?%/.test(value)) score += 4;
    if (/\d{1,3}[,.]\d+%/.test(value)) score += 1;
    if (!/\b\D+\s+0\b(?![,.%])/.test(value)) score += 1;
    if (/\b(vistien|galviju|krakmolas|glicerinas|druska)\b/.test(folded)) score += 1;
    if (value.length <= 55) score += 1;

    return score;
}

function isUsableComponent(component) {
    const normalized = component.toLowerCase();
    const nameKey = componentNameKey(component);

    return component.length >= 2 &&
        component.length <= 90 &&
        !/^(ir|and|with|su|bei)$/i.test(component) &&
        !/^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/i.test(component) &&
        !/^\d+(?:[,.]\d+)?\s*%?$/.test(component) &&
        !/^(including|includes|of which)$/.test(nameKey) &&
        !/^(crude )?(protein|fat|fiber|fibre|ash|moisture)$/.test(nameKey) &&
        !/\bvit\.?\s*[a-z0-9]+\b/i.test(normalized) &&
        !/\b(analitin|constituent|baltymai|riebalai|ląsteliena|lasteliena|pelenai|drėgmė|dregme|kcal|vitaminas|vitamin)\b/i.test(normalized);
}

function normalizeComponentList(values) {
    const byKey = new Map();

    coalesceSplitPercentageComponents(expandComponentCandidates(values))
        .map(cleanExtractedComponent)
        .filter(isUsableComponent)
        .forEach((component) => {
            const nameKey = componentNameKey(component);
            if (!nameKey) {
                return;
            }

            const existingKey = findExistingComponentKey(byKey, nameKey);
            const existing = existingKey ? byKey.get(existingKey) : null;
            if (!existing || componentQualityScore(component) > componentQualityScore(existing)) {
                byKey.set(existingKey || nameKey, component);
            }
        });

    const hasHerbBlend = Array.from(byKey.keys()).some((key) => key === "herb processing products");

    if (hasHerbBlend) {
        Array.from(byKey.keys()).forEach((key) => {
            if (isHerbSubcomponentKey(key)) {
                byKey.delete(key);
            }
        });
    }

    return Array.from(byKey.values());
}

function extractPercentageComponentPairs(text) {
    const source = String(text || "").replace(/\r/g, "\n");
    const matches = [];
    const nameFirstPattern = /([A-Za-zÀ-ž][A-Za-zÀ-ž \t-]{1,55}?)\s+(\d{1,3}(?:\s*[,.]\s*\d+|\s+\d)?\s*%)/g;
    const percentFirstPattern = /(\d{1,3}(?:\s*[,.]\s*\d+|\s+\d)?\s*%)\s+([A-Za-zÀ-ž][A-Za-zÀ-ž \t-]{1,55}?)(?=$|[\n,;()])/g;

    source.split(/\n/).forEach((line) => {
        let match;

        while ((match = nameFirstPattern.exec(line)) !== null) {
            matches.push(cleanExtractedComponent(`${match[1]} ${match[2]}`));
        }

        while ((match = percentFirstPattern.exec(line)) !== null) {
            matches.push(cleanExtractedComponent(`${match[1]} ${match[2]}`));
        }
    });

    return matches;
}

function findCompositionMarkerIndex(text, marker) {
    const escapedMarker = marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const markerPattern = new RegExp(`(^|\\n)\\s*${escapedMarker}\\b`, "i");
    const match = markerPattern.exec(text);

    if (!match) {
        return -1;
    }

    return match.index + match[0].toLowerCase().indexOf(marker);
}

function extractComponentsFromLabelText(text) {
    const normalizedText = String(text || "")
        .replace(/\r/g, "\n")
        .replace(/[|•·]/g, "\n")
        .replace(/[ \t\f\v]+/g, " ")
        .replace(/\n{2,}/g, "\n")
        .trim();

    if (!normalizedText) {
        return [];
    }

    const lowerText = normalizedText.toLowerCase();
    const startMatches = [
        "sudedamosios dalys",
        "sudėtis",
        "sudetis",
        "ingredients",
        "composition",
    ]
        .map((marker) => ({ marker, index: findCompositionMarkerIndex(lowerText, marker) }))
        .filter((item) => item.index >= 0)
        .sort((left, right) => left.index - right.index);

    const startIndex = startMatches[0]?.index ?? -1;
    if (startIndex < 0) {
        return normalizeComponentList(extractPercentageComponentPairs(normalizedText)).slice(0, 18);
    }

    const endMarkers = [
        "analitinės sudedamosios",
        "analitines sudedamosios",
        "analytical constituents",
        "maistiniai priedai",
        "technologiniai priedai",
        "additives",
        "šėrimo rekomendacijos",
        "serimo rekomendacijos",
        "feeding guide",
        "best before",
        "laikyti",
    ];
    const afterStart = normalizedText.slice(startIndex);
    const lowerAfterStart = afterStart.toLowerCase();
    const endIndex = endMarkers
        .map((marker) => lowerAfterStart.indexOf(marker, 8))
        .filter((index) => index > 0)
        .sort((left, right) => left - right)[0];
    const compositionText = afterStart.slice(0, endIndex > 0 ? endIndex : Math.min(afterStart.length, 1400));

    const candidates = [
        ...extractPercentageComponentPairs(compositionText),
        ...compositionText
            .replace(/[()]/g, ", ")
            .split(/[;\n]|,(?!\d)/),
    ];

    return normalizeComponentList(candidates).slice(0, 18);
}

function mergeAnalysisComponents(modelComponents, text) {
    return normalizeComponentList([
        ...(Array.isArray(modelComponents) ? modelComponents : []),
        ...extractComponentsFromLabelText(text),
    ]).slice(0, 18);
}

function collectRatedProductsFromPets(pets, selectedPetIndexes = []) {
    const selectedSet = new Set(
        Array.isArray(selectedPetIndexes)
            ? selectedPetIndexes.map((value) => String(value))
            : []
    );
    const restrictToSelected = selectedSet.size > 0;
    const result = [];

    (Array.isArray(pets) ? pets : []).forEach((pet, index) => {
        if (restrictToSelected && !selectedSet.has(String(index))) {
            return;
        }

        const petProducts = Array.isArray(pet?.products) ? pet.products : [];
        petProducts.forEach((product) => {
            const name = String(product?.name || "").trim();
            if (!name) {
                return;
            }
            const rating = Number(product?.rating);
            const ratingOutcome = !Number.isFinite(rating)
                ? "unrated"
                : rating >= 7
                    ? "good"
                    : rating <= 4
                        ? "bad"
                        : "neutral";

            result.push({
                name,
                ratingOutcome,
                ratingReason: String(product?.ratingReason || "").trim().slice(0, 300),
                components: Array.isArray(product?.components)
                    ? product.components.map((component) => String(component || "").trim()).filter(Boolean)
                    : [],
                addedAt: product?.addedAt || null,
                petName: String(pet?.name || "").trim(),
                petType: String(pet?.type || "").trim(),
            });
        });
    });

    return result;
}

function findClaimPosition(sourceText, claimText) {
    const normalizedSource = normalizeText(sourceText);
    const normalizedClaim = normalizeText(claimText).trim();

    if (!normalizedSource || !normalizedClaim) {
        return Number.MAX_SAFE_INTEGER;
    }

    const directIndex = normalizedSource.indexOf(normalizedClaim);
    if (directIndex >= 0) {
        return directIndex;
    }

    const claimTokens = tokenizeText(claimText);
    if (claimTokens.length === 0) {
        return Number.MAX_SAFE_INTEGER;
    }

    const sourceTokens = tokenizeText(sourceText);
    const firstSharedToken = claimTokens.find((token) => sourceTokens.includes(token));
    if (!firstSharedToken) {
        return Number.MAX_SAFE_INTEGER;
    }

    return normalizedSource.indexOf(firstSharedToken);
}

function pickStrongerClaim(left, right) {
    const leftReasons = Array.isArray(left?.reasons) ? left.reasons.filter(Boolean) : [];
    const rightReasons = Array.isArray(right?.reasons) ? right.reasons.filter(Boolean) : [];
    const leftWeight = claimRiskWeight(left?.risk_level);
    const rightWeight = claimRiskWeight(right?.risk_level);
    const mergedSourceRefs = uniqueStringList([
        ...(Array.isArray(left?.source_refs) ? left.source_refs : []),
        ...(Array.isArray(right?.source_refs) ? right.source_refs : []),
    ]);

    function withMergedSourceRefs(claim) {
        return {
            ...claim,
            source_refs: mergedSourceRefs,
        };
    }

    if (leftWeight !== rightWeight) {
        return leftWeight > rightWeight ? withMergedSourceRefs(left) : withMergedSourceRefs(right);
    }

    if (leftReasons.length !== rightReasons.length) {
        return leftReasons.length > rightReasons.length ? withMergedSourceRefs(left) : withMergedSourceRefs(right);
    }

    return String(left?.text || "").length >= String(right?.text || "").length
        ? withMergedSourceRefs(left)
        : withMergedSourceRefs(right);
}

function normalizeSources(sources) {
    if (!Array.isArray(sources) || sources.length === 0) {
        return [];
    }

    const normalizedSources = [];
    const seenKeys = new Set();

    sources.forEach((source, index) => {
        const normalizedSource = {
            id: String(source?.id || `src_${index + 1}`).trim(),
            title: String(source?.title || "").trim(),
            uri: String(source?.uri || "").trim(),
            source_link: String(source?.source_link || "").trim(),
            domain: String(source?.domain || "").trim(),
            snippet: String(source?.snippet || "").trim(),
            authors: uniqueStringList(source?.authors),
            published_at: String(source?.published_at || "").trim(),
            source_type: String(source?.source_type || "unknown").trim() || "unknown",
        };
        const dedupeKey = Object.values(normalizedSource).join("::").toLowerCase();

        if (!normalizedSource.id || seenKeys.has(dedupeKey)) {
            return;
        }

        seenKeys.add(dedupeKey);
        normalizedSources.push(normalizedSource);
    });

    return normalizedSources;
}

function normalizeClaims(claims, sourceText, maxClaims = Infinity) {
    if (!Array.isArray(claims) || claims.length === 0) {
        return [];
    }

    const normalizedClaims = [];

    claims.forEach((claim) => {
        const text = String(claim?.text || "").trim();
        if (!text) {
            return;
        }

        const reasons = Array.isArray(claim?.reasons)
            ? claim.reasons.map((reason) => String(reason || "").trim()).filter(Boolean)
            : [];
        const source_refs = uniqueStringList(claim?.source_refs);

        const cleanedClaim = {
            text,
            category: claim?.category || "other",
            risk_level: claim?.risk_level || "low",
            reasons,
            source_refs,
        };

        const duplicateIndex = normalizedClaims.findIndex((existingClaim) =>
            claimTextsLooselyMatch(existingClaim.text, cleanedClaim.text)
        );

        if (duplicateIndex >= 0) {
            normalizedClaims[duplicateIndex] = pickStrongerClaim(normalizedClaims[duplicateIndex], cleanedClaim);
            return;
        }

        normalizedClaims.push(cleanedClaim);
    });

    return normalizedClaims
        .sort((left, right) =>
            claimRiskWeight(right.risk_level) - claimRiskWeight(left.risk_level) ||
            findClaimPosition(sourceText, left.text) - findClaimPosition(sourceText, right.text) ||
            (Array.isArray(right.reasons) ? right.reasons.length : 0) -
                (Array.isArray(left.reasons) ? left.reasons.length : 0)
        )
        .slice(0, maxClaims);
}

function stabilizeClaims(generatedClaims, existingClaims, sourceText, maxClaims) {
    if (!Array.isArray(existingClaims) || existingClaims.length === 0) {
        return normalizeClaims(generatedClaims, sourceText, maxClaims);
    }

    const safeGeneratedClaims = normalizeClaims(generatedClaims, sourceText, maxClaims);
    const stableClaims = [];
    const usedGeneratedIndexes = new Set();

    existingClaims.forEach((existingClaim) => {
        const matchedIndex = safeGeneratedClaims.findIndex((generatedClaim, index) =>
            !usedGeneratedIndexes.has(index) &&
            claimTextsLooselyMatch(existingClaim?.text, generatedClaim?.text)
        );

        if (matchedIndex >= 0) {
            usedGeneratedIndexes.add(matchedIndex);
            const matchedClaim = safeGeneratedClaims[matchedIndex];
            stableClaims.push({
                ...matchedClaim,
                text: existingClaim?.text || matchedClaim?.text || "",
                category: matchedClaim?.category || existingClaim?.category || "other",
                risk_level: matchedClaim?.risk_level || existingClaim?.risk_level || "low",
                source_refs: uniqueStringList([
                    ...(Array.isArray(matchedClaim?.source_refs) ? matchedClaim.source_refs : []),
                    ...(Array.isArray(existingClaim?.source_refs) ? existingClaim.source_refs : []),
                ]),
            });
            return;
        }

        stableClaims.push({
            text: existingClaim?.text || "",
            category: existingClaim?.category || "other",
            risk_level: existingClaim?.risk_level || "low",
            reasons: Array.isArray(existingClaim?.reasons) ? existingClaim.reasons : [],
            source_refs: uniqueStringList(existingClaim?.source_refs),
        });
    });

    return normalizeClaims(stableClaims, sourceText, maxClaims);
}

async function analyzeText(text, petInfo, options = {}) {
    const {
        detailLevel = "brief",
        existingClaims = [],
        savedProducts = [],
        scoreBaseline = null,
    } = options;
    const maxClaims = MAX_STABLE_CLAIMS;
    const inputQualityIssue = getInputQualityIssue(text);

    if (inputQualityIssue) {
        return buildUnusableInputAnalysis(detailLevel, inputQualityIssue);
    }

    // Limit savedProducts to the most recent 5 entries to avoid sending too much data to the model.
    // Numeric user ratings are intentionally omitted; compact reaction outcomes keep the model context small.
    const limitedSavedProducts = (Array.isArray(savedProducts) ? savedProducts.slice() : [])
        .map((p) => {
            return {
                name: String(p?.name || "").trim(),
                ratingOutcome: ["good", "bad", "neutral", "unrated"].includes(p?.ratingOutcome)
                    ? p.ratingOutcome
                    : "unrated",
                ratingReason: String(p?.ratingReason || "").trim().slice(0, 300),
                components: Array.isArray(p?.components)
                    ? p.components.map((c) => String(c || "").trim()).filter(Boolean)
                    : [],
                addedAt: p?.addedAt || null,
                petName: String(p?.petName || "").trim(),
                petType: String(p?.petType || "").trim(),
            };
        })
        .filter((p) => p.name)
        .sort((a, b) => {
            const ta = a.addedAt ? new Date(a.addedAt).getTime() : 0;
            const tb = b.addedAt ? new Date(b.addedAt).getTime() : 0;
            return tb - ta;
        })
        .slice(0, 5);

    const response = await fetch("http://model:8000/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
            petInfo
                ? { text, petInfo, detailLevel, existingClaims, savedProducts: limitedSavedProducts }
                : { text, detailLevel, existingClaims, savedProducts: limitedSavedProducts }
        ),
    });

    const modelText = await response.text();

    if (!response.ok) {
        console.error("Model /analyze error status:", response.status);
        console.error("Model /analyze error body:", modelText);
        throw new Error("Model error");
    }

    const data = JSON.parse(modelText);

    data.components = mergeAnalysisComponents(data.components, text);
    data.claims = stabilizeClaims(data.claims, existingClaims, text, maxClaims);
    data.sources = normalizeSources(data.sources);
    data.pet_assessments = normalizePetAssessments(data.pet_assessments, petInfo);
    data.pet_assessments = addDeterministicPetWarnings(data.pet_assessments, petInfo, text);
    const baseAllergenCheck = buildAllergenCheck(text, petInfo, data.pet_assessments);
    data.pet_assessments = enrichPetAssessmentsWithCompatibility(data.pet_assessments, baseAllergenCheck);
    const allergenCheck = enrichAllergenCheckPetsWithCompatibility(baseAllergenCheck, data.pet_assessments);

    data.allergen_check = allergenCheck;
    data.rating = calculateOverallReliabilityRating(data);
    if (detailLevel === "full") {
        applyScoreBaselineToDetailedAnalysis(data, scoreBaseline);
    }

    const resultForDb = {
        ...data,
        model_errors: Array.isArray(data.errors) ? data.errors : [],
        allergen_check: allergenCheck,
    };
    delete resultForDb.errors;

    return { data, resultForDb };
}

router.post("/", attachUserIfPresent, async (req, res) => {
    const body = req.body || {};
    const {
        text: rawText,
        inputText: rawInputText = "",
        inputMode: rawInputMode = "text",
        ocrText: rawOcrText = "",
        imageFileName = "",
        imageDataUrl = "",
        detailLevel = "brief",
        existingClaims = [],
        saveAnalysis = true,
        existingAnalysisId = "",
    } = body;
    const text = normalizeRequestString(rawText);
    const inputText = normalizeRequestString(rawInputText);
    const inputMode = rawInputMode === "image" ? "image" : "text";
    const ocrText = normalizeRequestString(rawOcrText);
    const normalizedDetailLevel = detailLevel === "full" ? "full" : "brief";

    if (typeof rawText !== "string") {
        return res.status(400).json({ error: "Analizės tekstas turi būti tekstas." });
    }

    if (!text) {
        return res.status(400).json({ error: "No text provided" });
    }

    if (text.length > MAX_ANALYSIS_TEXT_LENGTH || inputText.length > MAX_ANALYSIS_TEXT_LENGTH || ocrText.length > MAX_ANALYSIS_TEXT_LENGTH) {
        return res.status(400).json({ error: "Analizės tekstas per ilgas." });
    }

    if (normalizedDetailLevel === "full" && getUserPlan(req.user) !== "paid") {
        return res.status(403).json({
            error: "Išsamesnė analizė prieinama tik mokamo plano vartotojams.",
        });
    }

    try {
        const shouldSaveNewAnalysis = toBoolean(saveAnalysis, true);
        const targetAnalysisId = normalizeAnalysisId(existingAnalysisId);
        const userEmail = req.user?.email?.trim().toLowerCase() || "";

        if (!shouldSaveNewAnalysis && targetAnalysisId) {
            if (!userEmail) {
                return res.status(401).json({ error: "Prisijunkite, kad galėtumėte atnaujinti analizės istoriją." });
            }

            const existingAnalysis = await Analysis.exists({
                _id: targetAnalysisId,
                userEmail,
            });

            if (!existingAnalysis) {
                return res.status(404).json({ error: "Analizė nerasta." });
            }
        }

        const canUsePersonalization = getUserPlan(req.user) === "paid";
        const userPetsLength = canUsePersonalization && Array.isArray(req.user?.pets) ? req.user.pets.length : 0;
        const selectedPetIndexesForHistory = canUsePersonalization
            ? getValidSelectedPetIndexes(req.body?.selectedPetIndexes, userPetsLength)
            : [];
        const petScopeForHistory = canUsePersonalization
            ? normalizePetScopeForHistory(req.body?.petScope, selectedPetIndexesForHistory, userPetsLength)
            : "none";
        const petInfo = canUsePersonalization
            ? resolvePetInfoForRequest(req, petScopeForHistory, selectedPetIndexesForHistory)
            : null;
        const savedProducts = canUsePersonalization
            ? collectRatedProductsFromPets(req.user?.pets, selectedPetIndexesForHistory)
            : [];

        const { data, resultForDb } = await analyzeText(text, petInfo, {
            detailLevel: normalizedDetailLevel,
            existingClaims: Array.isArray(existingClaims) ? existingClaims : [],
            savedProducts,
            scoreBaseline: req.body?.scoreBaseline,
        });

        if (shouldSaveNewAnalysis) {
            const doc = await Analysis.create({
                inputText: inputText || "",
                inputMode,
                ocrText: inputMode === "image" ? ocrText : "",
                imageFileName: Array.isArray(imageFileName)
                    ? imageFileName.filter(Boolean)
                    : (imageFileName ? [String(imageFileName)] : []),
                imageDataUrl: Array.isArray(imageDataUrl)
                    ? imageDataUrl.filter(Boolean)
                    : (imageDataUrl ? [String(imageDataUrl)] : []),
                petScope: petScopeForHistory,
                selectedPetIndexes: selectedPetIndexesForHistory,
                title: buildAnalysisTitle(
                    data.title,
                    data.summary,
                    inputText,
                    inputMode === "image" ? ocrText : text
                ),
                fullTitle: String(data.title || "").trim(),
                ...(req.user?._id ? { userId: req.user._id } : {}),
                ...(req.user?.email ? { userEmail: req.user.email.trim().toLowerCase() } : {}),
                result: resultForDb,
            });

            console.log("Saved analysis to MongoDB:", doc._id.toString());
            return res.json({
                ...data,
                analysisId: doc._id.toString(),
            });
        }

        if (targetAnalysisId && userEmail) {
            const updatedAnalysis = await Analysis.findOneAndUpdate(
                {
                    _id: targetAnalysisId,
                    userEmail,
                },
                {
                    $set: {
                        result: resultForDb,
                        title: buildAnalysisTitle(
                            data.title,
                            data.summary,
                            inputText,
                            inputMode === "image" ? ocrText : text
                        ),
                        petScope: petScopeForHistory,
                        selectedPetIndexes: selectedPetIndexesForHistory,
                    },
                },
                {
                    returnDocument: "after",
                    runValidators: true,
                }
            )
                .select("_id title inputText inputMode ocrText imageFileName imageDataUrl petScope selectedPetIndexes savedProduct createdAt result userEmail")
                .lean();

            if (!updatedAnalysis) {
                return res.status(404).json({ error: "Analizė nerasta." });
            }

            return res.json({
                ...data,
                analysisId: targetAnalysisId,
                analysis: updatedAnalysis,
            });
        }

        return res.json(data);
    } catch (err) {
        console.error("Analyze route error:", err);
        return res
            .status(500)
            .json({ error: "Nepavyko atlikti analizės. Bandykite dar kartą vėliau." });
    }
});

module.exports = router;
module.exports.analyzeText = analyzeText;
module.exports.resolvePetInfoForRequest = resolvePetInfoForRequest;
module.exports.getValidSelectedPetIndexes = getValidSelectedPetIndexes;
module.exports.normalizePetScopeForHistory = normalizePetScopeForHistory;
module.exports.buildAnalysisTitle = buildAnalysisTitle;
module.exports.collectRatedProductsFromPets = collectRatedProductsFromPets;
module.exports.normalizeScoreBaseline = normalizeScoreBaseline;
module.exports.applyScoreBaselineToDetailedAnalysis = applyScoreBaselineToDetailedAnalysis;
module.exports.extractComponentsFromLabelText = extractComponentsFromLabelText;
module.exports.mergeAnalysisComponents = mergeAnalysisComponents;
