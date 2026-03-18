const mongoose = require("mongoose");

const PetSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: ["suo", "kate"],
            required: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
        },
        age: {
            type: Number,
            required: true,
            min: 0,
        },
        allergies: {
            type: [String],
            default: [],
        },
        diseases: {
            type: [String],
            default: [],
        },
    },
    { _id: false }
);

const UserSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
        },
        passwordHash: {
            type: String,
            required: true,
        },
        profileCompleted: {
            type: Boolean,
            default: false,
        },
        hasPets: {
            type: Boolean,
            default: null,
        },
        pets: {
            type: [PetSchema],
            default: [],
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("User", UserSchema);
