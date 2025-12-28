import { z } from 'zod';

export const signupSchema = z.object({
  name: z.string(),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(['teacher', 'student'])
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string()
});

export const createClassSchema = z.object({
  className: z.string()
});

export const addStudentSchema = z.object({
  studentId: z.string()
});

export const startAttendanceSchema = z.object({
  classId: z.string()
});

export const validateRequest = (schema) => {
  return (req, res, next) => {
    try {
      schema.parse(req.body);
      next();
    } catch (error) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request schema'
      });
    }
  };
};
