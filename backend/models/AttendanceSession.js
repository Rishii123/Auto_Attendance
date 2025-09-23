const mongoose = require("mongoose");

const attendanceSessionSchema = new mongoose.Schema(
  {
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "sclass", // match existing model name
      required: true,
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "subject", // match existing model name
      required: true,
    },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "teacher", // match existing model name
      required: true,
    },
    qrCode: {
      type: String, // store encrypted session info
      required: true,
    },
    // Absolute expiration for the QR session (e.g., 2 minutes)
    expiresAt: {
      type: Date,
      required: true,
    },
    // New: time slot for which the QR is valid (e.g., 09:00-10:00 on a given date)
    slotStart: {
      type: Date,
      required: true,
    },
    slotEnd: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

const AttendanceSession = mongoose.model(
  "AttendanceSession",
  attendanceSessionSchema
);

module.exports = AttendanceSession;
