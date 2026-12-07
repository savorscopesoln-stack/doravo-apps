/* =========================================================
   lazyPages — every routed page as its own on-demand chunk.

   App.jsx used to import ~100 pages statically, so the first visit downloaded all of them.
   Each export below is a React.lazy component with a `.preload()` handle (see utils/lazyPage.js);
   utils/routePrefetch.js calls `.preload()` on hover / touch / idle so the chunk is already
   cached when the user clicks.

   Kept OUT of this file on purpose (they stay in the main bundle): Landing (pre-rendered HTML
   would flash blank while a chunk loads), Login, ForcePasswordChange, and the two portal layouts
   (so the sidebar never flashes — only the page area beneath it loads).
========================================================= */
import { lazyPage } from "./utils/lazyPage";

export const Dashboard = lazyPage(() => import("./pages/Dashboard"));
export const ExamRoom = lazyPage(() => import("./pages/ExamRoom"));
export const OfflineSchool = lazyPage(() => import("./pages/OfflineSchool")); // update 10: Settings > Offline mode
export const Guides = lazyPage(() => import("./pages/Guides")); // update 11: interactive guides (/guides, /teacher/guides, /student/guides)
export const Invigilation = lazyPage(() => import("./pages/Invigilation"));
export const InstitutionWallet = lazyPage(() => import("./pages/InstitutionWallet"));
export const LmsAdmin = lazyPage(() => import("./pages/LmsAdmin"));
export const TeacherCourses = lazyPage(() => import("./pages/lms/TeacherCourses"));
export const TeacherMarking = lazyPage(() => import("./pages/lms/TeacherMarking"));
export const CourseRubrics = lazyPage(() => import("./pages/lms/CourseRubrics"));
export const CourseGradebook = lazyPage(() => import("./pages/lms/CourseGradebook"));
export const CourseQuizzes = lazyPage(() => import("./pages/lms/CourseQuizzes"));
export const CourseQuestions = lazyPage(() => import("./pages/lms/CourseQuestions"));
export const CourseQuizAttempts = lazyPage(() => import("./pages/lms/CourseQuizAttempts"));
export const CourseQuizResults = lazyPage(() => import("./pages/lms/CourseQuizResults"));
export const CourseCertificates = lazyPage(() => import("./pages/lms/CourseCertificates"));
export const CourseAnnouncements = lazyPage(() => import("./pages/lms/CourseAnnouncements"));
export const CourseHelp = lazyPage(() => import("./pages/lms/CourseHelp"));
export const StudentHelp = lazyPage(() => import("./pages/lms/StudentHelp"));
export const CourseReports = lazyPage(() => import("./pages/lms/CourseReports"));
export const CourseAttention = lazyPage(() => import("./pages/lms/CourseAttention"));
export const LmsDepartment = lazyPage(() => import("./pages/lms/LmsDepartment"));
export const CourseEnrolments = lazyPage(() => import("./pages/lms/CourseEnrolments"));
export const StudentCourses = lazyPage(() => import("./pages/lms/StudentCourses"));
export const StudentLearning = lazyPage(() => import("./pages/lms/StudentLearning"));
export const StudentPlanner = lazyPage(() => import("./pages/lms/StudentPlanner"));
export const StudentPaths = lazyPage(() => import("./pages/lms/StudentPaths"));
export const CoursePaths = lazyPage(() => import("./pages/lms/CoursePaths"));
export const StudentCompetency = lazyPage(() => import("./pages/lms/StudentCompetency"));
export const CourseCompetency = lazyPage(() => import("./pages/lms/CourseCompetency"));
export const StudentAnnouncements = lazyPage(() => import("./pages/lms/StudentAnnouncements"));
export const StudentDiscussions = lazyPage(() => import("./pages/lms/StudentDiscussions"));
export const StudentPeerReview = lazyPage(() => import("./pages/lms/StudentPeerReview"));
export const CourseDiscussions = lazyPage(() => import("./pages/lms/CourseDiscussions"));
export const CourseGroups = lazyPage(() => import("./pages/lms/CourseGroups"));
export const CourseAssignments = lazyPage(() => import("./pages/lms/CourseAssignments"));
export const CoursePeerReview = lazyPage(() => import("./pages/lms/CoursePeerReview"));
export const CourseLessons = lazyPage(() => import("./pages/lms/CourseLessons"));
export const CoursePlayer = lazyPage(() => import("./pages/lms/CoursePlayer"));
export const StudentAssignment = lazyPage(() => import("./pages/lms/StudentAssignments"));
export const StudentAssignmentList = lazyPage(() => import("./pages/lms/StudentAssignments").then((m) => ({ default: m.StudentAssignmentList })));
export const StudentQuiz = lazyPage(() => import("./pages/lms/StudentQuizzes"));
export const StudentQuizList = lazyPage(() => import("./pages/lms/StudentQuizzes").then((m) => ({ default: m.StudentQuizList })));
export const OfflinePacks = lazyPage(() => import("./pages/lms/OfflinePacks"));
export const FinanceDashboard = lazyPage(() => import("./pages/finance/FinanceDashboard"));
export const Students = lazyPage(() => import("./pages/Students"));
export const Teachers = lazyPage(() => import("./pages/Teachers"));
export const Users = lazyPage(() => import("./pages/Users"));
export const AdminPasswordReset = lazyPage(() => import("./pages/AdminPasswordReset"));
export const ProfileChangeRequests = lazyPage(() => import("./pages/ProfileChangeRequests"));
export const Reports = lazyPage(() => import("./pages/reports"));
export const ReportCentre = lazyPage(() => import("./pages/ReportCentre"));
export const ProgressReports = lazyPage(() => import("./pages/ProgressReports"));
export const CompetencyRatings = lazyPage(() => import("./pages/CompetencyRatings"));
export const CbetMarkSheet = lazyPage(() => import("./pages/CbetMarkSheet"));
export const Graduation = lazyPage(() => import("./pages/Graduation"));
export const Ranks = lazyPage(() => import("./pages/Ranks"));
export const RegistrationPage = lazyPage(() => import("./pages/RegistrationPage"));
export const MarksEntry = lazyPage(() => import("./pages/teacher/MarksEntry"));
export const LeaveOut = lazyPage(() => import("./pages/LeaveOut"));
export const PortalPages = lazyPage(() => import("./pages/PortalPages"));
export const Practicum = lazyPage(() => import("./pages/Practicum"));
export const TimetableGenerator = lazyPage(() => import("./pages/timetable/TimetableGenerator"));
export const CourseBulletin = lazyPage(() => import("./pages/timetable/CourseBulletin"));
export const ExamTimetable = lazyPage(() => import("./pages/timetable/ExamTimetable"));
export const CurriculumSetup = lazyPage(() => import("./pages/CurriculumSetup"));
export const Meals = lazyPage(() => import("./pages/Meals"));
export const AttendanceReport = lazyPage(() => import("./pages/AttendanceReport"));
export const AdminEAssessments = lazyPage(() => import("./pages/AdminEAssessments"));
export const MainExaminations = lazyPage(() => import("./pages/MainExaminations"));
export const MainExaminationDashboard = lazyPage(() => import("./pages/MainExaminationDashboard"));
export const AdminNotifications = lazyPage(() => import("./pages/AdminNotifications"));
export const AdminNotificationSettings = lazyPage(() => import("./pages/AdminNotificationSettings"));
export const StudentCouncil = lazyPage(() => import("./pages/StudentCouncil"));
export const GatePage = lazyPage(() => import("./pages/GatePage"));
export const KitchenPage = lazyPage(() => import("./pages/KitchenPage"));
export const Website = lazyPage(() => import("./pages/Website"));
export const SchoolSettings = lazyPage(() => import("./pages/SchoolSettings"));
export const AccountSecurity = lazyPage(() => import("./pages/AccountSecurity"));
export const CompleteProfile = lazyPage(() => import("./pages/CompleteProfile"));
export const StudentLeaveOut = lazyPage(() => import("./pages/Student/StudentLeaveOut"));
export const StudentDashboard = lazyPage(() => import("./pages/Student/StudentDashboard"));
export const StudentMarks = lazyPage(() => import("./pages/Student/StudentMarks"));
export const StudentProfile = lazyPage(() => import("./pages/Student/StudentProfile"));
export const StudentReport = lazyPage(() => import("./pages/Student/StudentReport"));
export const ReportLink = lazyPage(() => import("./pages/ReportLink"));
export const ReportDownload = lazyPage(() => import("./pages/ReportDownload"));
export const GuardianView = lazyPage(() => import("./pages/lms/GuardianView"));
export const VerifyReceipt = lazyPage(() => import("./pages/VerifyReceipt"));
export const VerifyDocument = lazyPage(() => import("./pages/VerifyDocument")); // update 16: public document check
export const IssuedDocuments = lazyPage(() => import("./pages/IssuedDocuments")); // update 19: register of issued documents
export const PublicFeeStructure = lazyPage(() => import("./pages/PublicFeeStructure"));
export const Admissions = lazyPage(() => import("./pages/Admissions"));
export const GuardianLinks = lazyPage(() => import("./pages/lms/GuardianLinks"));
export const TranscriptLink = lazyPage(() => import("./pages/TranscriptLink"));
export const StudentMainExamTimetable = lazyPage(() => import("./pages/Student/StudentMainExamTimetable"));
export const StudentTimetable = lazyPage(() => import("./pages/Student/StudentTimetable"));
export const CourseRegistration = lazyPage(() => import("./pages/Student/CourseRegistration"));
export const StudentNotifications = lazyPage(() => import("./pages/Student/StudentNotifications"));
export const StudentMealCard = lazyPage(() => import("./pages/Student/StudentMealCard"));
export const StudentCouncilPortal = lazyPage(() => import("./pages/Student/StudentCouncil"));
export const TakeAssessment = lazyPage(() => import("./pages/Student/TakeEAssessment"));
export const TakeAssessmentPicker = lazyPage(() => import("./pages/Student/TakeAssessmentPicker"));
export const StudentEAssessments = lazyPage(() => import("./pages/Student/StudentEAssessments"));
export const StudentMarkedPaper = lazyPage(() => import("./pages/Student/StudentMarkedPaper"));
export const StudentResults = lazyPage(() => import("./pages/Student/StudentResults"));
export const TeacherDashboard = lazyPage(() => import("./pages/teacher/TeacherDashboard"));
export const TeacherReports = lazyPage(() => import("./pages/teacher/TeacherReports"));
export const TeacherStudents = lazyPage(() => import("./pages/teacher/TeacherStudents"));
export const TeacherProfile = lazyPage(() => import("./pages/teacher/TeacherProfile"));
export const TeacherNotifications = lazyPage(() => import("./pages/teacher/TeacherNotifications"));
export const TeacherAssessments = lazyPage(() => import("./pages/teacher/Teacherassessments"));
export const TeacherAttendance = lazyPage(() => import("./pages/teacher/Teacherattendance"));
export const TeacherEAssessments = lazyPage(() => import("./pages/teacher/TeacherEAssessments"));
export const AddQuestions = lazyPage(() => import("./pages/teacher/AddQuestions"));
export const TeacherSubmissions = lazyPage(() => import("./pages/teacher/TeacherSubmissions"));
export const Marking = lazyPage(() => import("./pages/teacher/Marking"));
export const AllQuestionsMarking = lazyPage(() => import("./pages/teacher/AllQuestionsMarking"));
export const TeacherPracticum = lazyPage(() => import("./pages/teacher/TeacherPracticum"));
export const TeacherTimetable = lazyPage(() => import("./pages/teacher/TeacherTimetable"));
export const TeacherProfDocs = lazyPage(() => import("./pages/teacher/TeacherProfDocs"));
export const ProfessionalDocuments = lazyPage(() => import("./pages/profDocs/ProfessionalDocuments"));
export const Marketplace = lazyPage(() => import("./pages/market/Marketplace"));
export const TeacherMarketplace = lazyPage(() => import("./pages/market/TeacherMarketplace"));
export const ContributorPortal = lazyPage(() => import("./pages/market/ContributorPortal"));
// update 35: Live Classes
export const AdminLive = lazyPage(() => import("./pages/live/AdminLive"));
export const TeacherLive = lazyPage(() => import("./pages/live/TeacherLive"));
export const StudentLive = lazyPage(() => import("./pages/live/StudentLive"));
export const LiveRoomPage = lazyPage(() => import("./pages/live/LiveRoomPage"));
export const LearnPortal = lazyPage(() => import("./pages/live/LearnPortal"));
export const TeacherMarkingLeaderboard = lazyPage(() => import("./pages/teacher/TeacherMarkingLeaderboard"));
export const Fees = lazyPage(() => import("./pages/Fees"));
export const StudentFees = lazyPage(() => import("./pages/Student/StudentFees"));
