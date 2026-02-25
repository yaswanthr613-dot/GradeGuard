import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireInstructor } from '../../middleware/role-check';
import * as ctrl from './courses.controller';

export const coursesRouter = Router();

coursesRouter.use(authenticate);

// GET  /api/courses          – list courses
coursesRouter.get('/', ctrl.listCourses);

// GET  /api/courses/:id      – get single course with its assignments
coursesRouter.get('/:id', ctrl.getCourse);

// POST /api/courses          – create course (instructor only)
coursesRouter.post('/', requireInstructor, ctrl.createCourse);

// PATCH /api/courses/:id     – update course (instructor only)
coursesRouter.patch('/:id', requireInstructor, ctrl.updateCourse);

// DELETE /api/courses/:id    – delete course (instructor only)
coursesRouter.delete('/:id', requireInstructor, ctrl.deleteCourse);

// GET  /api/courses/:id/enrollments  – list enrolled students (instructor only)
coursesRouter.get('/:id/enrollments', requireInstructor, ctrl.getCourseEnrollments);

// POST /api/courses/:id/enroll – enroll a student (self or instructor)
coursesRouter.post('/:id/enroll', ctrl.enrollStudent);
