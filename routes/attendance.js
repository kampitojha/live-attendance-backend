import express from 'express';
import Class from '../models/Class.js';
import Attendance from '../models/Attendance.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../validators/schemas.js';
import { startAttendanceSchema } from '../validators/schemas.js';

const router = express.Router();

// In-memory active session
let activeSession = null;

// Export getter and setter for activeSession
export const getActiveSession = () => activeSession;
export const setActiveSession = (session) => { activeSession = session; };

// POST /attendance/start
router.post('/start', authenticate, requireRole('teacher'), validateRequest(startAttendanceSchema), async (req, res) => {
  try {
    const { classId } = req.body;

    // Find class
    const classDoc = await Class.findById(classId);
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

    // Start new session
    const newSession = {
      classId,
      startedAt: new Date().toISOString(),
      attendance: {}
    };
    setActiveSession(newSession);

    const session = getActiveSession();
    return res.status(200).json({
      success: true,
      data: {
        classId: session.classId,
        startedAt: session.startedAt
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

// GET /class/:id/my-attendance
router.get('/class/:id/my-attendance', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    // Verify student role
    if (req.user.role !== 'student') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden, student access required'
      });
    }

    // Find class
    const classDoc = await Class.findById(id);
    if (!classDoc) {
      return res.status(404).json({
        success: false,
        error: 'Class not found'
      });
    }

    // Check if student is enrolled
    const isEnrolled = classDoc.studentIds.some(id => id.toString() === req.user.userId);
    if (!isEnrolled) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden, not enrolled in class'
      });
    }

    // Check MongoDB for persisted attendance
    const attendance = await Attendance.findOne({
      classId: id,
      studentId: req.user.userId
    });

    if (attendance) {
      return res.status(200).json({
        success: true,
        data: {
          classId: id,
          status: attendance.status
        }
      });
    }

    // Not persisted yet
    return res.status(200).json({
      success: true,
      data: {
        classId: id,
        status: null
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
