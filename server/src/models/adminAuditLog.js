const mongoose = require("mongoose");

const AdminAuditLogSchema = new mongoose.Schema(
    {
        actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: false },
        actorEmail: { type: String, default: "" },
        action: { type: String, required: true, trim: true },
        targetType: { type: String, default: "user", trim: true },
        targetUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: false },
        targetEmail: { type: String, default: "" },
        metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
        ipAddress: { type: String, default: "" },
        userAgent: { type: String, default: "" },
    },
    { timestamps: true }
);

AdminAuditLogSchema.index({ createdAt: -1 });
AdminAuditLogSchema.index({ actorEmail: 1, createdAt: -1 });

module.exports = mongoose.model("AdminAuditLog", AdminAuditLogSchema);
