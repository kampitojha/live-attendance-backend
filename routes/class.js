import express from 'express';
import Class from '../models/Class.js';
import User from '../models/User.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../validators/schemas.js';
import { createClassSchema, addStudentSchema } from '../validators/schemas.js';

const router = express.Router();

// POST /class
router.post('/', authenticate, requireRole('teacher'), validateRequest(createClassSchema), async (req, res) => {
  try {
    const { className } = req.body;

    const newClass = await Class.create({
      className,
      teacherId: req.user.userId,
      studentIds: []
    });

    return res.status(201).json({
      success: true,
      data: {
        _id: newClass._id,
        className: newClass.className,
        teacherId: newClass.teacherId,
        studentIds: newClass.studentIds
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

// POST /class/:id/add-student
router.post('/:id/add-student', authenticate, requireRole('teacher'), validateRequest(addStudentSchema), async (req, res) => {
  try {
    const { id } = req.params;
    const { studentId } = req.body;

    // Find class
    const classDoc = await Class.findById(id);
    if (!classDoc) {
      return res.status(404).json({
        success: false,
        error: 'Class not found'
      });
    }

    // Check if teacher owns the class
    if (classDoc.teacherId.toString() !== req.user.userId) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden, not class teacher'
      });
    }

    // Verify student exists and has student role
    const student = await User.findById(studentId);
    if (!student) {
      return res.status(404).json({
        success: false,
        error: 'Student not found'
      });
    }

    if (student.role !== 'student') {
      return res.status(400).json({
        success: false,
        error: 'User is not a student'
      });
    }

    // Add student if not already in class
    const isAlreadyEnrolled = classDoc.studentIds.some(id => id.toString() === studentId);
    if (!isAlreadyEnrolled) {
      classDoc.studentIds.push(studentId);
      await classDoc.save();
    }

    return res.status(200).json({
      success: true,
      data: {
        _id: classDoc._id,
        className: classDoc.className,
        teacherId: classDoc.teacherId,
        studentIds: classDoc.studentIds
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

// GET /class/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const classDoc = await Class.findById(id).populate('studentIds', '_id name email');
    if (!classDoc) {
      return res.status(404).json({
        success: false,
        error: 'Class not found'
      });
    }

    // Check authorization
    const isTeacher = req.user.role === 'teacher' && classDoc.teacherId.toString() === req.user.userId;
    const isEnrolledStudent = req.user.role === 'student' && classDoc.studentIds.some(s => s._id.toString() === req.user.userId);

    if (!isTeacher && !isEnrolledStudent) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden, not class teacher'
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        _id: classDoc._id,
        className: classDoc.className,
        teacherId: classDoc.teacherId,
        students: classDoc.studentIds
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

export default router;
