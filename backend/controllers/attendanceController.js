const AttendanceSession = require("../models/AttendanceSession.js");
const Student = require("../models/studentSchema.js");
const crypto = require('crypto'); // Add this for generating a random string

const parseSlotToDates = (slotLabel) => {
  // Accepts variants like:
  // "09:00 - 10:00", "9:00-10:00", "09:00 to 10:00", with unicode dashes, extra spaces, or AM/PM
  if (!slotLabel || typeof slotLabel !== 'string') return {};

  // Normalize separators and remove unknown characters
  let cleaned = slotLabel
    .replace(/[\u2012\u2013\u2014\u2015]/g, '-') // various dashes → '-'
    .replace(/\s+to\s+/gi, '-') // 'to' → '-'
    .replace(/[^0-9a-zA-Z: \-]/g, ' ') // drop stray chars like 'T'
    .replace(/\s+/g, ' ') // collapse spaces
    .trim();

  const parts = cleaned.split('-').map(s => s.trim());
  if (parts.length !== 2) return {};
  const [startStr, endStr] = parts;

  // Parse "H:MM" or "HH:MM" with optional AM/PM
  const timeRe = /^(\d{1,2}):(\d{2})(?:\s*([AP]M))?$/i;
  const sMatch = startStr.match(timeRe);
  const eMatch = endStr.match(timeRe);
  if (!sMatch || !eMatch) return {};

  const to24h = (hStr, mStr, ap) => {
    let h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10) || 0;
    if (ap) {
      const upper = ap.toUpperCase();
      if (upper === 'AM') {
        if (h === 12) h = 0;
      } else if (upper === 'PM') {
        if (h !== 12) h += 12;
      }
    }
    return { h, m };
  };

  const { h: sH, m: sM } = to24h(sMatch[1], sMatch[2], sMatch[3]);
  const { h: eH, m: eM } = to24h(eMatch[1], eMatch[2], eMatch[3]);

  const today = new Date();
  const slotStart = new Date(
    today.getFullYear(), today.getMonth(), today.getDate(), sH, sM || 0, 0, 0
  );
  let slotEnd = new Date(
    today.getFullYear(), today.getMonth(), today.getDate(), eH, eM || 0, 0, 0
  );

  // If end is before start (rare), assume it crosses midnight to next day
  if (slotEnd <= slotStart) {
    slotEnd = new Date(
      today.getFullYear(), today.getMonth(), today.getDate() + 1, eH, eM || 0, 0, 0
    );
  }

  return { slotStart, slotEnd };
};

const startAttendanceSession = async (req, res) => {
  try {
    const { classId, subjectId, teacherId, expiresIn, slot } = req.body;

    if (!classId || !subjectId || !teacherId) {
      return res.status(400).json({ success: false, message: "Missing fields" });
    }

    // Compute slotStart/slotEnd from provided slot label (optional)
    const { slotStart, slotEnd } = parseSlotToDates(slot);
    if (!slotStart || !slotEnd) {
      return res.status(400).json({ success: false, message: "Invalid or missing time slot" });
    }

    // Generate a random string for qrCode
    const qrCode = crypto.randomBytes(16).toString('hex');

    const session = new AttendanceSession({
      classId,
      subjectId,
      teacherId,
      qrCode,
      expiresAt: new Date(Date.now() + (expiresIn || 120) * 1000), // default 2 min
      slotStart,
      slotEnd,
    });

    await session.save();

    res.status(201).json({ success: true, sessionId: session._id, qrCode, slotStart, slotEnd });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Student scans QR and marks attendance
const markAttendance = async (req, res) => {
  try {
    const { qrCode, studentId } = req.body;
    if (!qrCode || !studentId) {
      return res.status(400).json({ success: false, message: "qrCode and studentId are required" });
    }

    const session = await AttendanceSession.findOne({ qrCode });
    if (!session) {
      return res.status(404).json({ success: false, message: "Invalid QR code" });
    }

    if (session.expiresAt < new Date()) {
      return res.status(400).json({ success: false, message: "Session expired" });
    }

    // Also enforce the selected time slot window
    const now = new Date();
    if (now < session.slotStart || now > session.slotEnd) {
      return res.status(400).json({ success: false, message: "Outside of allowed time slot" });
    }

    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    // Ensure the student belongs to the class of this session
    if (String(student.sclassName) !== String(session.classId)) {
      return res.status(403).json({ success: false, message: "Unauthorized: class mismatch" });
    }

    // Avoid duplicate mark for same day and subject
    const today = new Date();
    const alreadyMarked = (student.attendance || []).some((a) => {
      const sameSubject = String(a.subName) === String(session.subjectId);
      const sameDay = new Date(a.date).toDateString() === today.toDateString();
      return sameSubject && sameDay && a.status === 'Present';
    });

    if (alreadyMarked) {
      return res.status(200).json({ success: true, message: "Attendance already marked" });
    }

    student.attendance.push({
      date: today,
      status: 'Present',
      subName: session.subjectId,
      slotStart: session.slotStart,
      slotEnd: session.slotEnd,
    });
    await student.save();

    return res.status(200).json({ success: true, message: "Attendance marked" });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { startAttendanceSession, markAttendance };
