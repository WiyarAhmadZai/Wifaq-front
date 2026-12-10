import { get, post, put, del } from "./axios";

export const listCourses = () => get("/courses");
export const createCourse = (data) => post("/courses", data);
export const getCourse = (id) => get(`/courses/${id}`);
export const updateCourse = (id, data) => put(`/courses/${id}`, data);
export const deleteCourse = (id) => del(`/courses/${id}`);
export const createCourseClass = (courseId, data) => post(`/courses/${courseId}/classes`, data);
export const updateCourseClass = (id, data) => put(`/courses/classes/${id}`, data);
export const deleteCourseClass = (id) => del(`/courses/classes/${id}`);
export const listCourseStudents = (params) => get("/courses/students", { params });
export const registerCourseStudent = (data) => post("/courses/students", data);
export const enrollSchoolStudent = (data) => post("/courses/students/enroll", data);
export const updateCourseStudent = (id, data) => put(`/courses/students/${id}`, data);
export const deleteCourseStudent = (id) => del(`/courses/students/${id}`);
export const promoteCourseStudent = (id, data) => post(`/courses/students/${id}/promote`, data);
export const listCoursePayments = (params) => get("/courses/payments", { params });
export const collectCourseFee = (data) => post("/courses/payments", data);
