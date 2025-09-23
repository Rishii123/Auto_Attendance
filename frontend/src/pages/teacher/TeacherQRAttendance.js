import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux"; // only once
import { Button, Paper, Typography, FormControl, InputLabel, Select, MenuItem, Box } from "@mui/material";
import QRCode from "react-qr-code";
import { startAttendanceSession } from "../../redux/attendanceRelated/attendanceHandle";
import { getTeacherAssignments } from "../../redux/teacherRelated/teacherHandle";

// Build 1-hour slots between 09:00 and 17:00
const useHourSlots = () =>
  useMemo(() => {
    const slots = [];
    for (let h = 9; h < 17; h++) {
      const start = `${String(h).padStart(2, "0")}:00`;
      const end = `${String(h + 1).padStart(2, "0")}:00`;
      slots.push(`${start} - ${end}`);
    }
    return slots;
  }, []);

const TeacherQRAttendance = () => {
  const dispatch = useDispatch();
  const { currentUser } = useSelector((state) => state.user);
  const { session, loading, error } = useSelector((state) => state.attendance);
  const { assignments } = useSelector((state) => state.teacher);

  useEffect(() => {
    if (currentUser?._id) {
      dispatch(getTeacherAssignments(currentUser._id));
    }
  }, [dispatch, currentUser?._id]);

  const slots = useHourSlots();
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedSlot, setSelectedSlot] = useState("");

  const handleGenerateQR = () => {
    if (!selectedClass || !selectedSubject || !selectedSlot) return;
    dispatch(
      startAttendanceSession({
        classId: selectedClass,
        subjectId: selectedSubject,
        teacherId: currentUser._id,
        expiresIn: 120,
        slot: selectedSlot,
      })
    );
  };

  return (
    <Paper sx={{ p: 3 }}>
      <Typography variant="h5">QR Attendance</Typography>

      <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", mt: 2 }}>
        <FormControl sx={{ minWidth: 220 }}>
          <InputLabel id="class-label">Class</InputLabel>
          <Select
            labelId="class-label"
            label="Class"
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
          >
            {(assignments || []).map((a) => (
              <MenuItem key={`${a.classId}-${a.subjectId}`} value={a.classId}>
                {a.className}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl sx={{ minWidth: 220 }}>
          <InputLabel id="subject-label">Subject</InputLabel>
          <Select
            labelId="subject-label"
            label="Subject"
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
          >
            {(assignments || [])
              .filter((a) => a.classId === selectedClass)
              .map((a) => (
                <MenuItem key={a.subjectId} value={a.subjectId}>
                  {a.subjectName}
                </MenuItem>
              ))}
          </Select>
        </FormControl>

        <FormControl sx={{ minWidth: 220 }}>
          <InputLabel id="slot-label">Time Slot</InputLabel>
          <Select
            labelId="slot-label"
            label="Time Slot"
            value={selectedSlot}
            onChange={(e) => setSelectedSlot(e.target.value)}
          >
            {slots.map((s) => (
              <MenuItem key={s} value={s}>
                {s}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      <Button
        variant="contained"
        color="primary"
        onClick={handleGenerateQR}
        disabled={loading || !selectedClass || !selectedSubject || !selectedSlot}
        sx={{ mt: 2 }}
      >
        {loading ? "Generating..." : "Generate QR"}
      </Button>

      {error && (
        <Typography color="error" sx={{ mt: 1 }}>
          {typeof error === "string" ? error : error?.message}
        </Typography>
      )}

      {session && (
        <>
          <Typography sx={{ mt: 2 }}>
            ✅ Session started! ID: {session.sessionId}
          </Typography>
          <Typography variant="body2">
            Slot: {new Date(session.slotStart).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            {" - "}
            {new Date(session.slotEnd).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </Typography>
          <Paper sx={{ p: 2, mt: 2, display: "inline-block" }} elevation={1}>
            {/* Render QR code using the qrCode string returned from backend */}
            <QRCode value={session.qrCode} size={180} />
            <Typography variant="caption" display="block" sx={{ mt: 1 }}>
              Expires in ~2 minutes
            </Typography>
          </Paper>
        </>
      )}
    </Paper>
  );
};

export default TeacherQRAttendance;
