const mongoose = require("mongoose");

const SourceSchema = new mongoose.Schema(
    {
        id: { type: String, default: "" },
        title: { type: String, default: "" },
        fullTitle: { type: String, default: "" },
        uri: { type: String, default: "" },
        source_link: { type: String, default: "" },
        domain: { type: String, default: "" },
        snippet: { type: String, default: "" },
        authors: { type: [String], default: [] },
        published_at: { type: String, default: "" },
        source_type: { type: String, default: "unknown" },
    },
    { _id: false }
);

const ClaimSchema = new mongoose.Schema(
    {
        text: { type: String },
        category: { type: String },        // "ingredients" | "health" | "marketing" | "other"
        risk_level: { type: String },      // "low" | "medium" | "high"
        reasons: [{ type: String }],
        source_refs: { type: [String], default: [] },
    },
    { _id: false }
);

const PetAssessmentSchema = new mongoose.Schema(
    {
        name: { type: String, default: "" },
        type: { type: String, default: "" },
        warnings: { type: [String], default: [] },
        matched_allergens: { type: [String], default: [] },
        compatibility_score: { type: Number, min: 1, max: 10, default: 10 },
    },
    { _id: false }
);

const ResultSchema = new mongoose.Schema(
    {
        rating: { type: Number, min: 1, max: 10 },
        confidence: { type: String }, // "low" | "medium" | "high"
        detail_level: { type: String, enum: ["brief", "full"], default: "brief" },
        summary: { type: String },
        components: { type: [String], default: [] },
        claims: { type: [ClaimSchema], default: [] },
        pet_assessments: { type: [PetAssessmentSchema], default: [] },
        sources: { type: [SourceSchema], default: [] },
        missing_info: { type: [String], default: [] },
        model_errors: { type: [String], default: [] },
        allergen_check: {
            checked: { type: Boolean, default: false },
            has_matches: { type: Boolean, default: false },
            pets: {
                type: [{
                    name: { type: String },
                    type: { type: String },
                    matched_allergens: { type: [String], default: [] },
                    warnings: { type: [String], default: [] },
                    compatibility_score: { type: Number, min: 1, max: 10, default: 10 },
                }],
                default: [],
            },
        },
    },
    { _id: false }
);

const AnalysisSchema = new mongoose.Schema(
    {
        inputText: { type: String, default: "" },

        inputMode: { type: String, enum: ["text", "image"], default: "text" },
        ocrText: { type: String, default: "" },
        imageFileName: { type: [String], default: [] },
        imageDataUrl: { type: [String], default: [] },
        petScope: { type: String, enum: ["none", "all", "custom"], default: "all" },
        selectedPetIndexes: { type: [String], default: [] },

        title: { type: String, default: "" },
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: false },
        userEmail: { type: String, default: "" },
        chatId: { type: mongoose.Schema.Types.ObjectId, ref: "Chat", required: false },
        savedProduct: {
            name: { type: String, default: "" },
            components: { type: [String], default: [] },
            rating: { type: Number, min: 1, max: 10, default: null },
            ratingReason: { type: String, default: "", trim: true, maxlength: 700 },
            petScope: { type: String, enum: ["none", "all", "custom"], default: "all" },
            selectedPetIndexes: { type: [String], default: [] },
            savedAt: { type: Date, default: null },
        },

        result: { type: ResultSchema, required: true },
    },
    { timestamps: true }
);

AnalysisSchema.index({ userEmail: 1, createdAt: -1 });
AnalysisSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Analysis", AnalysisSchema);
