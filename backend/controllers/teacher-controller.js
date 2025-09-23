const bcrypt = require('bcrypt');
const Teacher = require('../models/teacherSchema.js');
const Subject = require('../models/subjectSchema.js');

const teacherRegister = async (req, res) => {
    const { name, email, password, role, school, teachSubject, teachSclass } = req.body;
    try {
        const salt = await bcrypt.genSalt(10);
        const hashedPass = await bcrypt.hash(password, salt);

        const teacher = new Teacher({ name, email, password: hashedPass, role, school, teachSubject, teachSclass });

        const existingTeacherByEmail = await Teacher.findOne({ email });

        if (existingTeacherByEmail) {
            res.send({ message: 'Email already exists' });
        }
        else {
            let result = await teacher.save();
            // Link the teacher to the subject and ensure teachSclass is consistent
            await Subject.findByIdAndUpdate(teachSubject, { teacher: teacher._id });
            result.password = undefined;
            res.send(result);
        }
    } catch (err) {
        res.status(500).json(err);
    }
};

const teacherLogIn = async (req, res) => {
    try {
        let teacher = await Teacher.findOne({ email: req.body.email });
        if (teacher) {
            const validated = await bcrypt.compare(req.body.password, teacher.password);
            if (validated) {
                teacher = await teacher.populate("teachSubject", "subName sessions")
                teacher = await teacher.populate("school", "schoolName")
                teacher = await teacher.populate("teachSclass", "sclassName")
                teacher.password = undefined;
                res.send(teacher);
            } else {
                res.send({ message: "Invalid password" });
            }
        } else {
            res.send({ message: "Teacher not found" });
        }
    } catch (err) {
        res.status(500).json(err);
    }
};

const getTeachers = async (req, res) => {
    try {
        let teachers = await Teacher.find({ school: req.params.id })
            .populate("teachSubject", "subName")
            .populate("teachSclass", "sclassName");
        if (teachers.length > 0) {
            let modifiedTeachers = teachers.map((teacher) => {
                return { ...teacher._doc, password: undefined };
            });
            res.send(modifiedTeachers);
        } else {
            res.send({ message: "No teachers found" });
        }
    } catch (err) {
        res.status(500).json(err);
    }
};

const getTeacherDetail = async (req, res) => {
    try {
        let teacher = await Teacher.findById(req.params.id)
            .populate("teachSubject", "subName sessions")
            .populate("school", "schoolName")
            .populate("teachSclass", "sclassName")
        if (teacher) {
            teacher.password = undefined;
            res.send(teacher);
        }
        else {
            res.send({ message: "No teacher found" });
        }
    } catch (err) {
        res.status(500).json(err);
    }
}

// New: return all (class, subject) pairs assigned to the teacher based on Subject.teacher
// Falls back to legacy teachSclass/teachSubject if no Subject.teacher links exist
const getTeacherAssignments = async (req, res) => {
    try {
        const teacherId = req.params.id;

        // Primary source: subjects linked to this teacher
        const subjects = await Subject.find({ teacher: teacherId })
            .populate("sclassName", "sclassName")
            .select("subName sclassName");

        if (subjects && subjects.length > 0) {
            const assignments = subjects.map((s) => ({
                classId: s.sclassName?._id,
                className: s.sclassName?.sclassName,
                subjectId: s._id,
                subjectName: s.subName,
            }));
            return res.send(assignments);
        }

        // Fallback: use legacy fields from teacher document
        const teacher = await Teacher.findById(teacherId)
            .populate("teachSubject", "subName sclassName")
            .populate("teachSclass", "sclassName");

        if (teacher?.teachSubject && teacher?.teachSclass) {
            return res.send([
                {
                    classId: teacher.teachSclass._id,
                    className: teacher.teachSclass.sclassName,
                    subjectId: teacher.teachSubject._id,
                    subjectName: teacher.teachSubject.subName,
                },
            ]);
        }

        return res.send([]);
    } catch (err) {
        res.status(500).json(err);
    }
};

const updateTeacherSubject = async (req, res) => {
    const { teacherId, teachSubject } = req.body;
    try {
        const updatedTeacher = await Teacher.findByIdAndUpdate(
            teacherId,
            { teachSubject },
            { new: true }
        );

        await Subject.findByIdAndUpdate(teachSubject, { teacher: updatedTeacher._id });

        res.send(updatedTeacher);
    } catch (error) {
        res.status(500).json(error);
    }
};

const deleteTeacher = async (req, res) => {
    try {
        const deletedTeacher = await Teacher.findByIdAndDelete(req.params.id);

        await Subject.updateOne(
            { teacher: deletedTeacher._id },
            { $unset: { teacher: 1 } }
        );

        res.send(deletedTeacher);
    } catch (error) {
        res.status(500).json(error);
    }
};

const deleteTeachers = async (req, res) => {
    try {
        // Find teachers first so we can clean up subjects, then delete
        const teachers = await Teacher.find({ school: req.params.id }, { _id: 1 });

        if (!teachers || teachers.length === 0) {
            res.send({ message: "No teachers found to delete" });
            return;
        }

        await Subject.updateMany(
            { teacher: { $in: teachers.map(t => t._id) } },
            { $unset: { teacher: 1 } }
        );

        const deletionResult = await Teacher.deleteMany({ school: req.params.id });

        res.send(deletionResult);
    } catch (error) {
        res.status(500).json(error);
    }
};

const deleteTeachersByClass = async (req, res) => {
    try {
        // Clean up subjects for teachers of a class, then delete teachers
        const teachers = await Teacher.find({ teachSclass: req.params.id }, { _id: 1 });

        if (!teachers || teachers.length === 0) {
            res.send({ message: "No teachers found to delete" });
            return;
        }

        await Subject.updateMany(
            { teacher: { $in: teachers.map(t => t._id) } },
            { $unset: { teacher: 1 } }
        );

        const deletionResult = await Teacher.deleteMany({ teachSclass: req.params.id });

        res.send(deletionResult);
    } catch (error) {
        res.status(500).json(error);
    }
};

const teacherAttendance = async (req, res) => {
    const { status, date } = req.body;

    try {
        const teacher = await Teacher.findById(req.params.id);

        if (!teacher) {
            return res.send({ message: 'Teacher not found' });
        }

        const existingAttendance = teacher.attendance.find(
            (a) =>
                a.date.toDateString() === new Date(date).toDateString()
        );

        if (existingAttendance) {
            existingAttendance.status = status;
        } else {
            teacher.attendance.push({ date, status });
        }

        const result = await teacher.save();
        return res.send(result);
    } catch (error) {
        res.status(500).json(error)
    }
};

module.exports = {
    teacherRegister,
    teacherLogIn,
    getTeachers,
    getTeacherDetail,
    getTeacherAssignments,
    updateTeacherSubject,
    deleteTeacher,
    deleteTeachers,
    deleteTeachersByClass,
    teacherAttendance
};