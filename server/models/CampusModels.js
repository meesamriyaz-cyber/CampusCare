import mongoose from 'mongoose';

const { Schema } = mongoose;

const SchoolSettingsSchema = new Schema(
  {
    termName: { type: String, default: 'Term II · Winter Session 2026' },
    rollCutoff: { type: String, default: '830' },
    termDates: { type: String, default: 'Oct 14 – Dec 20, 2026' },
    gradingScale: { type: String, default: 'cbse10' },
    autoNudgeRolls: { type: Boolean, default: true },
    busDelayAlerts: { type: Boolean, default: true },
    digitalGatePass: { type: Boolean, default: true },
  },
  { _id: false }
);

const SchoolBrandingSchema = new Schema(
  {
    primaryColor: { type: String, default: '#143C33' },
    accentColor: { type: String, default: '#B44318' },
    surfaceTone: { type: String, enum: ['parchment', 'crisp', 'ivory'], default: 'parchment' },
    logoUrl: { type: String, default: 'preset:chinar' },
    logoShape: { type: String, enum: ['rounded', 'circle'], default: 'rounded' },
    logoFit: { type: String, enum: ['contain', 'cover'], default: 'contain' },
    fontStyle: { type: String, enum: ['editorial', 'modern'], default: 'editorial' },
    cornerStyle: { type: String, enum: ['soft', 'crisp'], default: 'soft' },
    tagline: { type: String, default: 'Academic Excellence & Student Care' },
  },
  { _id: false }
);

const SchoolBillingSchema = new Schema(
  {
    planType: { type: String, enum: ['subscription', 'one_time'], default: 'subscription' },
    billingCycle: {
      type: String,
      enum: ['monthly', 'quarterly', 'half_yearly', 'annual', 'one_time'],
      default: 'annual',
    },
    planTier: {
      type: String,
      enum: ['Starter', 'Growth', 'Enterprise', 'Custom'],
      default: 'Growth',
    },
    planName: { type: String, default: '' },
    amountINR: { type: Number, default: 96000 },
    setupFeeINR: { type: Number, default: 0 },
    amcAnnualINR: { type: Number, default: 0 },
    discountType: { type: String, enum: ['none', 'flat', 'percent'], default: 'none' },
    discountValue: { type: Number, default: 0 },
    gstRate: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['Active', 'Trial', 'Pending', 'Suspended'],
      default: 'Active',
    },
    startDate: { type: String, default: '' },
    renewalDate: { type: String, default: 'Oct 2027' },
    renewalIsoDate: { type: String, default: '' },
    trialEndsAt: { type: String, default: '' },
    gracePeriodDays: { type: Number, default: 7 },
    autoRenew: { type: Boolean, default: true },
    seatLimit: { type: Number, default: 1500 },
    staffSeatLimit: { type: Number, default: 0 },
    busFleetLimit: { type: Number, default: 0 },
    enforceSeatLimit: { type: Boolean, default: false },
    supportTier: {
      type: String,
      enum: ['Standard', 'Priority', 'Dedicated'],
      default: 'Standard',
    },
    paymentTerms: { type: String, default: 'Prepaid' },
    contractRef: { type: String, default: '' },
    includedFeatures: { type: String, default: '' },
    customNotes: { type: String, default: '' },
  },
  { _id: false }
);

const RolePasscodesSchema = new Schema(
  {
    school_admin: { type: String, default: '' },
    admin: { type: String, default: '' },
    faculty: { type: String, default: '' },
    finance: { type: String, default: '' },
    student: { type: String, default: '' },
    parent: { type: String, default: '' },
  },
  { _id: false }
);

const SchoolSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    code: { type: String, required: true },
    name: { type: String, required: true },
    shortName: { type: String, required: true },
    district: { type: String, required: true },
    board: { type: String, required: true },
    grades: { type: String, required: true },
    status: { type: String, default: 'Active' },
    baselineStudentCount: { type: Number, default: 0 },
    baselineCheckedInCount: { type: Number, default: 0 },
    attendanceDelta: { type: String, default: '+0.4% vs Tue' },
    baselineFeesCollected: { type: Number, default: 0 },
    feesTargetAmount: { type: Number, default: 500000 },
    busFleetCount: { type: Number, default: 6 },
    scholarshipsAmount: { type: Number, default: 75000 },
    scholarshipsFamilies: { type: Number, default: 12 },
    principalName: { type: String, required: true },
    principalEmail: { type: String, required: true },
    schoolAdminName: { type: String, default: 'School Admin Desk' },
    schoolAdminEmail: { type: String, default: 'admin@school.edu.in' },
    facultyName: { type: String, required: true },
    facultyEmail: { type: String, required: true },
    financeName: { type: String, required: true },
    financeEmail: { type: String, required: true },
    parentName: { type: String, required: true },
    parentEmail: { type: String, required: true },
    rollSectionLabel: { type: String, default: 'Class X-B' },
    rollTeacherRoom: { type: String, default: 'Period 1 · Room 204' },
    rollClassSize: { type: Number, default: 30 },
    rollSubmitted: { type: Boolean, default: false },
    rollSubmittedAt: { type: String, default: '' },
    rollSubmissions: { type: Schema.Types.Mixed, default: () => ({}) },
    publishedSections: {
      '10b': { type: Boolean, default: false },
      '11a': { type: Boolean, default: false },
    },
    timetable: { type: Schema.Types.Mixed, default: null },
    settings: { type: SchoolSettingsSchema, default: () => ({}) },
    modules: {
      paymentsEnabled: { type: Boolean, default: true },
      accountingEnabled: { type: Boolean, default: true },
      aiChatEnabled: { type: Boolean, default: true },
      transportEnabled: { type: Boolean, default: false },
    },
    moduleEntitlements: {
      type: Schema.Types.Mixed,
      default: () => ({}),
    },
    gstProfile: {
      gstin: { type: String, default: '' },
      stateCode: { type: String, default: '01' },
      registrationType: { type: String, default: 'exempt_plus_taxable' },
      fiscalYearStart: { type: String, default: '04' },
      defaultEduSac: { type: String, default: '9992' },
      tuitionExempt: { type: Boolean, default: true },
    },
    branding: { type: SchoolBrandingSchema, default: () => ({}) },
    billing: { type: SchoolBillingSchema, default: () => ({}) },
    rolePasscodes: { type: RolePasscodesSchema, default: () => ({}) },
    parentLabFeePaid: { type: Boolean, default: false },
    parentSlipSigned: { type: Boolean, default: false },
    adminPasscodeHash: { type: String, default: '' },
  },
  { timestamps: true }
);

const GuardianSchema = new Schema(
  {
    name: { type: String, required: true },
    relation: { type: String, required: true },
    phone: { type: String, required: true },
  },
  { _id: false }
);

const CourseGradeSchema = new Schema(
  {
    course: { type: String, required: true },
    code: { type: String, required: true },
    teacher: { type: String, required: true },
    room: { type: String, required: true },
    period: { type: String, required: true },
    score: { type: Number, required: true },
    letter: { type: String, required: true },
    remark: { type: String, required: true },
  },
  { _id: false }
);

const AttendanceHistorySchema = new Schema(
  {
    date: { type: String, required: true },
    gate: { type: String, required: true },
    detail: { type: String, required: true },
    status: { type: String, enum: ['Present', 'Late', 'Excused'], required: true },
  },
  { _id: false }
);

const StudentSchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    id: { type: String, required: true },
    initials: { type: String, required: true },
    name: { type: String, required: true },
    grade: { type: String, required: true },
    campusName: { type: String, required: true },
    advisor: { type: String, required: true },
    statusToday: { type: String, enum: ['Present', 'Late', 'Excused'], default: 'Present' },
    statusBadgeText: { type: String, default: 'Present' },
    termAttendance: { type: String, default: '100%' },
    gpa: { type: String, default: '9.5 CGPA' },
    busRoute: { type: String, default: '#04 Main Route' },
    feeStatus: { type: String, default: 'Paid' },
    guardianSummary: { type: String, default: '' },
    careNote: { type: String, default: '' },
    clinicStatus: { type: String, default: 'Cleared' },
    allergies: { type: String, default: 'None reported' },
    afternoonBus: { type: String, default: 'Route #04 · 3:35 PM' },
    guardians: { type: [GuardianSchema], default: [] },
    courses: { type: [CourseGradeSchema], default: [] },
    attendanceHistory: { type: [AttendanceHistorySchema], default: [] },
    advisorNotes: { type: [String], default: [] },
    excursionFeePaid: { type: Boolean, default: false },
    excursionFeePaidAt: { type: String, default: '' },
    excursionSlipSigned: { type: Boolean, default: false },
    excursionSlipSignedAt: { type: String, default: '' },
  },
  { timestamps: true }
);
StudentSchema.index({ schoolId: 1, id: 1 }, { unique: true });

const TriageItemSchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    id: { type: String, required: true },
    section: { type: String, required: true },
    teacher: { type: String, required: true },
    campusLabel: { type: String, required: true },
    checkedIn: { type: String, required: true },
    nudged: { type: Boolean, default: false },
  },
  { timestamps: true }
);
TriageItemSchema.index({ schoolId: 1, id: 1 }, { unique: true });

const RollStudentSchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    id: { type: String, required: true },
    studentId: { type: String, default: '' },
    section: { type: String, default: '' },
    initials: { type: String, required: true },
    name: { type: String, required: true },
    code: { type: String, required: true },
    gateDetail: { type: String, required: true },
    status: { type: String, enum: ['present', 'late', 'absent'], default: 'present' },
  },
  { timestamps: true }
);
RollStudentSchema.index({ schoolId: 1, id: 1 }, { unique: true });

const AttendanceEntrySchema = new Schema(
  {
    rollId: { type: String, required: true },
    studentId: { type: String, default: '' },
    name: { type: String, default: '' },
    code: { type: String, default: '' },
    gateDetail: { type: String, default: '' },
    status: { type: String, enum: ['present', 'late', 'absent'], default: 'present' },
  },
  { _id: false }
);

const AttendanceLogSchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    date: { type: String, required: true },
    section: { type: String, required: true },
    submitted: { type: Boolean, default: false },
    submittedAt: { type: String, default: '' },
    submittedById: { type: String, default: '' },
    submittedByName: { type: String, default: '' },
    entries: { type: [AttendanceEntrySchema], default: [] },
  },
  { timestamps: true }
);
AttendanceLogSchema.index({ schoolId: 1, date: 1, section: 1 }, { unique: true });

const GradebookEntrySchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    section: { type: String, enum: ['10b', '11a'], required: true },
    studentId: { type: String, required: true },
    name: { type: String, required: true },
    code: { type: String, required: true },
    unit4Lab: { type: Number, required: true, min: 0, max: 100 },
    midterm: { type: Number, required: true, min: 0, max: 100 },
    termAvg: { type: Number, required: true, min: 0, max: 100 },
    letter: { type: String, required: true },
    remark: { type: String, required: true },
  },
  { timestamps: true }
);
GradebookEntrySchema.index({ schoolId: 1, section: 1, studentId: 1 }, { unique: true });

const FeeInvoiceSchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    id: { type: String, required: true },
    studentId: { type: String, default: '' },
    studentName: { type: String, required: true },
    invoiceCode: { type: String, required: true },
    campusName: { type: String, required: true },
    feeHead: { type: String, default: 'Tuition Fee' },
    dueDate: { type: String, default: '' },
    amount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['Overdue', 'Due', 'Due Dec 18', 'Pending Verification', 'Paid'],
      default: 'Due',
    },
    paidDate: { type: String },
    paymentMode: { type: String, default: '' },
    paymentRef: { type: String, default: '' },
    receiptNo: { type: String, default: '' },
    rejectionReason: { type: String, default: '' },
    reminded: { type: Boolean, default: false },
    hsnSac: { type: String, default: '9992' },
    gstRate: { type: Number, default: 0 },
    taxExempt: { type: Boolean, default: true },
    submittedBy: { type: String, default: '' },
    submittedAt: { type: String, default: '' },
    verifiedBy: { type: String, default: '' },
    verifiedAt: { type: String, default: '' },
    rejectedBy: { type: String, default: '' },
    rejectedAt: { type: String, default: '' },
    auditTrail: { type: [Schema.Types.Mixed], default: [] },
  },
  { timestamps: true }
);
FeeInvoiceSchema.index({ schoolId: 1, id: 1 }, { unique: true });

const AssignmentSubmissionSchema = new Schema(
  {
    studentId: { type: String, required: true },
    studentName: { type: String, required: true },
    text: { type: String, required: true },
    submittedAt: { type: String, required: true },
    status: { type: String, enum: ['Submitted', 'Graded'], default: 'Submitted' },
    marks: { type: Number, default: null },
    feedback: { type: String, default: '' },
  },
  { _id: false }
);

const AssignmentSchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    id: { type: String, required: true },
    section: { type: String, enum: ['10b', '11a'], required: true },
    subject: { type: String, required: true },
    title: { type: String, required: true },
    instructions: { type: String, default: '' },
    dueDate: { type: String, required: true },
    maxMarks: { type: Number, default: 20, min: 1, max: 100 },
    createdById: { type: String, default: '' },
    createdByName: { type: String, required: true },
    submissions: { type: [AssignmentSubmissionSchema], default: [] },
  },
  { timestamps: true }
);
AssignmentSchema.index({ schoolId: 1, id: 1 }, { unique: true });

const LeaveRequestSchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    id: { type: String, required: true },
    type: { type: String, enum: ['student', 'staff'], required: true },
    applicantId: { type: String, default: '' },
    applicantName: { type: String, required: true },
    studentId: { type: String, default: '' },
    section: { type: String, default: '' },
    category: {
      type: String,
      enum: ['Sick Leave', 'Family Leave', 'Early Pickup', 'Duty Leave'],
      default: 'Sick Leave',
    },
    dateRange: { type: String, required: true },
    reason: { type: String, required: true },
    status: { type: String, enum: ['Pending', 'Approved', 'Declined'], default: 'Pending' },
    reviewedBy: { type: String, default: '' },
    decisionNote: { type: String, default: '' },
    createdLabel: { type: String, default: 'Today' },
  },
  { timestamps: true }
);
LeaveRequestSchema.index({ schoolId: 1, id: 1 }, { unique: true });

const NoticeSchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    id: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    audience: {
      type: String,
      enum: ['all', 'staff', 'students', 'parents'],
      default: 'all',
    },
    section: { type: String, enum: ['all', '10b', '11a'], default: 'all' },
    priority: { type: String, enum: ['Normal', 'Urgent', 'Holiday'], default: 'Normal' },
    authorId: { type: String, default: '' },
    authorName: { type: String, required: true },
    authorRole: { type: String, default: 'admin' },
    dateLabel: { type: String, default: 'Dec 18' },
  },
  { timestamps: true }
);
NoticeSchema.index({ schoolId: 1, id: 1 }, { unique: true });

const CareItemSchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    id: { type: String, required: true },
    category: { type: String, enum: ['Bus', 'Clinic', 'Note', 'Gate'], required: true },
    title: { type: String, required: true },
    subtitle: { type: String, required: true },
    campusName: { type: String, required: true },
    timestamp: { type: String, required: true },
    status: { type: String, enum: ['On Schedule', 'Cleared', 'Open', 'Verified'], default: 'Open' },
  },
  { timestamps: true }
);
CareItemSchema.index({ schoolId: 1, id: 1 }, { unique: true });

const SchoolUserSchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    id: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    role: {
      type: String,
      enum: ['school_admin', 'admin', 'faculty', 'finance', 'student', 'parent'],
      required: true,
    },
    title: { type: String, default: '' },
    passwordHash: { type: String, default: '' },
    linkedStudentIds: { type: [String], default: [] },
    assignedSections: { type: [String], default: [] },
    status: { type: String, enum: ['Active', 'Disabled'], default: 'Active' },
  },
  { timestamps: true }
);
SchoolUserSchema.index({ schoolId: 1, email: 1 }, { unique: true });
SchoolUserSchema.index({ schoolId: 1, id: 1 }, { unique: true });

const ConversationSchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    id: { type: String, required: true },
    type: { type: String, enum: ['direct', 'group'], default: 'direct' },
    title: { type: String, default: '' },
    participantIds: { type: [String], default: [], index: true },
    lastMessageText: { type: String, default: '' },
    lastMessageAt: { type: String, default: () => new Date().toISOString() },
    lastSenderName: { type: String, default: '' },
  },
  { timestamps: true }
);
ConversationSchema.index({ schoolId: 1, id: 1 }, { unique: true });

const MessageSchema = new Schema(
  {
    schoolId: { type: String, required: true, index: true },
    id: { type: String, required: true },
    conversationId: { type: String, required: true, index: true },
    clientMsgId: { type: String, default: '' },
    senderId: { type: String, required: true },
    senderName: { type: String, required: true },
    senderRole: { type: String, default: 'faculty' },
    body: { type: String, required: true },
    createdAtIso: { type: String, default: () => new Date().toISOString() },
    readBy: { type: [String], default: [] },
  },
  { timestamps: true }
);
MessageSchema.index({ schoolId: 1, id: 1 }, { unique: true });
MessageSchema.index({ schoolId: 1, conversationId: 1, createdAtIso: 1 });

export const SchoolModel =
  mongoose.models.School || mongoose.model('School', SchoolSchema);
export const StudentModel =
  mongoose.models.Student || mongoose.model('Student', StudentSchema);
export const TriageItemModel =
  mongoose.models.TriageItem || mongoose.model('TriageItem', TriageItemSchema);
export const RollStudentModel =
  mongoose.models.RollStudent || mongoose.model('RollStudent', RollStudentSchema);
export const GradebookEntryModel =
  mongoose.models.GradebookEntry || mongoose.model('GradebookEntry', GradebookEntrySchema);
export const FeeInvoiceModel =
  mongoose.models.FeeInvoice || mongoose.model('FeeInvoice', FeeInvoiceSchema);
export const AssignmentModel =
  mongoose.models.Assignment || mongoose.model('Assignment', AssignmentSchema);
export const LeaveRequestModel =
  mongoose.models.LeaveRequest || mongoose.model('LeaveRequest', LeaveRequestSchema);
export const NoticeModel =
  mongoose.models.Notice || mongoose.model('Notice', NoticeSchema);
export const CareItemModel =
  mongoose.models.CareItem || mongoose.model('CareItem', CareItemSchema);
export const SchoolUserModel =
  mongoose.models.SchoolUser || mongoose.model('SchoolUser', SchoolUserSchema);
export const ConversationModel =
  mongoose.models.Conversation || mongoose.model('Conversation', ConversationSchema);
export const MessageModel =
  mongoose.models.Message || mongoose.model('Message', MessageSchema);
export const AttendanceLogModel =
  mongoose.models.AttendanceLog || mongoose.model('AttendanceLog', AttendanceLogSchema);
