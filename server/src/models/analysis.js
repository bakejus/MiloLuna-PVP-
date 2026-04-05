const mongoose = require("mongoose");

const ClaimSchema = new mongoose.Schema(
    {
        text: { type: String },
        category: { type: String },        // "ingredients" | "health" | "marketing" | "other"
        risk_level: { type: String },      // "low" | "medium" | "high"
        reasons: [{ type: String }],
    },
    { _id: false }
);

const ResultSchema = new mongoose.Schema(
    {
        rating: { type: Number, min: 1, max: 10 },
        confidence: { type: String }, // "low" | "medium" | "high"
        detail_level: { type: String, enum: ["brief", "full"], default: "brief" },
        summary: { type: String },
        claims: { type: [ClaimSchema], default: [] },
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
        imageFileName: { type: String, default: "" },
        imageDataUrl: { type: String, default: "" },

        title: { type: String, default: "" },
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: false },
        userEmail: { type: String, default: "" },
        chatId: { type: mongoose.Schema.Types.ObjectId, ref: "Chat", required: false },

        result: { type: ResultSchema, required: true },
    },
    { timestamps: true }
);

module.exports = mongoose.model("Analysis", AnalysisSchema);
