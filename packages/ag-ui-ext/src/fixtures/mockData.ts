// Minimal stub fixtures for MSW handlers
// Original fixtures were from archived missions system

export const mockUser = {
  id: "user-1",
  name: "Test User",
  email: "test@example.com",
  avatar: null,
  level: 1,
  xp: 0,
};

export const mockProgress = {
  totalXP: 0,
  weeklyXP: 0,
  streak: 0,
  questionsAnswered: 0,
  accuracy: 0,
};

export const mockSubjects = [
  { id: "s1", name: "Mathematics", color: "#3b82f6", progress: 0 },
  { id: "s2", name: "Physics", color: "#8b5cf6", progress: 0 },
];

export const mockQuestions = [
  {
    id: "q1",
    subject: "Mathematics",
    difficulty: "medium",
    question: "What is 2 + 2?",
    options: ["3", "4", "5", "6"],
    correctAnswer: "4",
    explanation: "Basic addition",
  },
];

export const mockStudyPlan = {
  days: [],
  currentDay: null,
};

export const mockTutorMessages = [
  {
    id: "m1",
    type: "assistant" as const,
    content: "Hello! How can I help you?",
    timestamp: new Date().toISOString(),
    attachments: [],
  },
];

export const mockStats = {
  dailyStats: [],
  subjectRadar: [],
};
