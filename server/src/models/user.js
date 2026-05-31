const mongoose = require("mongoose");
const { DISPLAY_NAME_MAX_LENGTH } = require("../utils/profileValidation");

const ProductSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        rating: {
            type: Number,
            required: false,
            min: 1,
            max: 10,
            default: null,
        },
        components: {
            type: [String],
            default: [],
        },
        ratingReason: {
            type: String,
            default: "",
            trim: true,
            maxlength: 700,
        },
        addedAt: {
            type: Date,
            default: Date.now,
        },
    },
    { _id: false }
);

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
        birthDate: {
            type: Date,
            required: false,
            default: null,
        },
        age: {
            type: Number,
            default: null,
            min: 0,
        },
        gender: {
            type: String,
            enum: ["male", "female"],
            default: "male",
        },
        breed: {
            type: String,
            default: "",
            trim: true,
        },
        weight: {
            type: Number,
            default: null,
            min: 0,
        },
        allergies: {
            type: [String],
            default: [],
        },
        intolerances: {
            type: [String],
            default: [],
        },
        diseases: {
            type: [String],
            default: [],
        },
        products: {
            type: [ProductSchema],
            default: [],
        },
    },
    { _id: false }
);

const UserSchema = new mongoose.Schema(
    {
        name:{
            type: String,
            trim: true,
            default: "",
            maxlength: DISPLAY_NAME_MAX_LENGTH,
        },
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
        emailVerified: {
            type: Boolean,
            default: false,
        },
        emailVerificationToken: {
            type: String,
            default: "",
        },
        emailVerificationExpires: {
            type: Date,
            default: null,
        },
        hasPets: {
            type: Boolean,
            default: null,
        },
        pets: {
            type: [PetSchema],
            default: [],
        },
        products: {
            type: [ProductSchema],
            default: [],
        },
        plan: {
            type: String,
            enum: ["free", "paid"],
            default: "free",
        },
        role: {
            type: String,
            enum: ["user", "admin"],
            default: "user",
        },
        privacyPolicyAccepted: {
            type: Boolean,
            default: false,
        },
        privacyPolicyAcceptedAt: {
            type: Date,
            default: null,
        },
        privacyPolicyVersion: {
            type: String,
            default: "",
            trim: true,
        },
        passwordResetToken: {
            type: String,
            default: "",
        },
        passwordResetExpires: {
            type: Date,
            default: null,
        },
        profileImage: {
            type: String,
            default: "",
        },
    },
    { timestamps: true }
);

const User = mongoose.model("User", UserSchema);
const Pet = mongoose.model("Pet", PetSchema);

module.exports = { User, Pet };

