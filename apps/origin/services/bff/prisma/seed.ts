import { prisma } from "../src/core";

async function main() {
  console.log("🌱 Starting seed...");

  // ═══════════════════════════════════════════════════════════════════════════════
  // USER LAYER
  // ═══════════════════════════════════════════════════════════════════════════════
  
  console.log("📝 Creating user...");
  const user = await prisma.user.upsert({
    where: { id: "6d570812-a057-4fb5-a22b-2cf24cbfd948" },
    update: {},
    create: {
      id: "6d570812-a057-4fb5-a22b-2cf24cbfd948",
      email: "whelan.connor11@gmail.com",
      firstName: "Connor",
      lastName: "Whelan",
      avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Connor",
      timezone: "America/New_York",
      preferences: {
        theme: "dark",
        notifications: true,
        studyReminders: true,
        dailyGoal: 120, // minutes
      },
    },
  });

  console.log(`✓ Created user: ${user.firstName} ${user.lastName}`);

  // ═══════════════════════════════════════════════════════════════════════════════
  // CONTENT LAYER
  // ═══════════════════════════════════════════════════════════════════════════════

  console.log("📚 Creating study domains...");
  
  const cardiology = await prisma.studyDomain.create({
    data: {
      name: "Cardiology",
      description: "Study of the heart and cardiovascular system",
      color: "#EF4444",
      icon: "heart",
    },
  });

  const pharmacology = await prisma.studyDomain.create({
    data: {
      name: "Pharmacology",
      description: "Study of drugs and their effects",
      color: "#8B5CF6",
      icon: "pill",
    },
  });

  const neurology = await prisma.studyDomain.create({
    data: {
      name: "Neurology",
      description: "Study of the nervous system",
      color: "#3B82F6",
      icon: "brain",
    },
  });

  console.log("✓ Created 3 study domains");

  console.log("🏷️  Creating tags...");
  
  const highYieldTag = await prisma.tag.create({
    data: {
      name: "High-Yield",
      description: "Frequently tested concepts",
      slug: "high-yield",
    },
  });

  const clinicalTag = await prisma.tag.create({
    data: {
      name: "Clinical",
      description: "Clinical application",
      slug: "clinical",
    },
  });

  const basicScienceTag = await prisma.tag.create({
    data: {
      name: "Basic Science",
      description: "Foundational science concepts",
      slug: "basic-science",
    },
  });

  console.log("✓ Created 3 tags");

  console.log("🌳 Creating topics...");

  const afiTopic = await prisma.topic.create({
    data: {
      domainId: cardiology.id,
      title: "Atrial Fibrillation",
      description: "Irregular heart rhythm originating in the atria",
      color: "#DC2626",
      slug: "atrial-fibrillation",
    },
  });

  const hfTopic = await prisma.topic.create({
    data: {
      domainId: cardiology.id,
      title: "Heart Failure",
      description: "Inability of the heart to pump adequately",
      color: "#F87171",
      slug: "heart-failure",
    },
  });

  const betaBlockersTopic = await prisma.topic.create({
    data: {
      domainId: pharmacology.id,
      title: "Beta Blockers",
      description: "Medications that block beta-adrenergic receptors",
      color: "#A78BFA",
      slug: "beta-blockers",
    },
  });

  const strokeTopic = await prisma.topic.create({
    data: {
      domainId: neurology.id,
      title: "Ischemic Stroke",
      description: "Brain damage from interrupted blood supply",
      color: "#60A5FA",
      slug: "ischemic-stroke",
    },
  });

  console.log("✓ Created 4 topics");

  // Link topics to tags
  await prisma.topicTag.createMany({
    data: [
      { topicId: afiTopic.id, tagId: highYieldTag.id },
      { topicId: afiTopic.id, tagId: clinicalTag.id },
      { topicId: hfTopic.id, tagId: highYieldTag.id },
      { topicId: betaBlockersTopic.id, tagId: clinicalTag.id },
      { topicId: strokeTopic.id, tagId: highYieldTag.id },
    ],
  });

  console.log("🎯 Creating learning objectives...");

  const afiObjective = await prisma.learningObjective.create({
    data: {
      domainId: cardiology.id,
      topicId: afiTopic.id,
      title: "Recognize and manage atrial fibrillation",
      description: "Identify ECG findings, risk stratification (CHA2DS2-VASc), and treatment options",
      difficulty: "intermediate",
      estimatedHours: 4,
    },
  });

  const hfObjective = await prisma.learningObjective.create({
    data: {
      domainId: cardiology.id,
      topicId: hfTopic.id,
      title: "Understand heart failure pathophysiology and management",
      description: "Distinguish systolic vs diastolic HF, understand RAAS and treatment",
      difficulty: "advanced",
      estimatedHours: 6,
    },
  });

  const betaBlockersObjective = await prisma.learningObjective.create({
    data: {
      domainId: pharmacology.id,
      topicId: betaBlockersTopic.id,
      title: "Master beta blocker pharmacology",
      description: "Mechanism of action, indications, contraindications, and side effects",
      difficulty: "beginner",
      estimatedHours: 3,
    },
  });

  const strokeObjective = await prisma.learningObjective.create({
    data: {
      domainId: neurology.id,
      topicId: strokeTopic.id,
      title: "Diagnose and treat acute ischemic stroke",
      description: "NIHSS assessment, tPA criteria, and stroke management",
      difficulty: "advanced",
      estimatedHours: 5,
    },
  });

  console.log("✓ Created 4 learning objectives");

  // Link objectives to tags
  await prisma.objectiveTag.createMany({
    data: [
      { objectiveId: afiObjective.id, tagId: highYieldTag.id },
      { objectiveId: hfObjective.id, tagId: clinicalTag.id },
      { objectiveId: betaBlockersObjective.id, tagId: basicScienceTag.id },
      { objectiveId: strokeObjective.id, tagId: highYieldTag.id },
    ],
  });

  console.log("❓ Creating questions...");

  const afiQuestion1 = await prisma.question.create({
    data: {
      objectiveId: afiObjective.id,
      type: "MULTIPLE_CHOICE",
      question: "A 72-year-old woman with atrial fibrillation has a CHA2DS2-VASc score of 4. What is the most appropriate management?",
      options: [
        { id: "A", text: "Aspirin only" },
        { id: "B", text: "Anticoagulation with warfarin or DOAC" },
        { id: "C", text: "No antithrombotic therapy" },
        { id: "D", text: "Aspirin plus clopidogrel" },
      ],
      correctAnswer: "B",
      explanation: "A CHA2DS2-VASc score ≥2 indicates high stroke risk and warrants anticoagulation with warfarin or a direct oral anticoagulant (DOAC).",
      difficulty: "MEDIUM",
      tags: ["stroke-prevention", "anticoagulation"],
      sourceType: "HUMAN_CURATED",
    },
  });

  const betaBlockersQuestion1 = await prisma.question.create({
    data: {
      objectiveId: betaBlockersObjective.id,
      type: "MULTIPLE_CHOICE",
      question: "Which of the following is a contraindication to beta blocker therapy?",
      options: [
        { id: "A", text: "Hypertension" },
        { id: "B", text: "Acute decompensated heart failure" },
        { id: "C", text: "Post-myocardial infarction" },
        { id: "D", text: "Migraine prophylaxis" },
      ],
      correctAnswer: "B",
      explanation: "Acute decompensated heart failure is a contraindication to initiating beta blockers due to their negative inotropic effects. Beta blockers should be carefully up-titrated in stable chronic HF.",
      difficulty: "MEDIUM",
      tags: ["contraindications"],
      sourceType: "HUMAN_CURATED",
    },
  });

  const strokeQuestion1 = await prisma.question.create({
    data: {
      objectiveId: strokeObjective.id,
      type: "CASE_STEP",
      question: "A 58-year-old man presents with sudden onset right-sided weakness and aphasia that started 2 hours ago. CT head shows no hemorrhage. What is the next best step?",
      options: [
        { id: "A", text: "Admit for observation" },
        { id: "B", text: "Administer IV tPA" },
        { id: "C", text: "Start aspirin 325mg" },
        { id: "D", text: "Perform MRI brain" },
      ],
      correctAnswer: "B",
      explanation: "This patient presents within the 4.5-hour window for IV tPA with no contraindications identified. Time is brain - tPA should be administered immediately after excluding hemorrhage.",
      difficulty: "HARD",
      tags: ["emergency", "thrombolysis"],
      sourceType: "HUMAN_CURATED",
    },
  });

  console.log("✓ Created 3 questions");

  // Link questions to tags
  await prisma.questionTag.createMany({
    data: [
      { questionId: afiQuestion1.id, tagId: highYieldTag.id },
      { questionId: betaBlockersQuestion1.id, tagId: basicScienceTag.id },
      { questionId: strokeQuestion1.id, tagId: clinicalTag.id },
    ],
  });

  console.log("📖 Creating resources...");

  const afiFlashcard = await prisma.resource.create({
    data: {
      type: "FLASHCARD",
      title: "CHA2DS2-VASc Scoring",
      description: "Flashcard for memorizing stroke risk factors",
      metadata: {
        front: "What does CHA2DS2-VASc stand for?",
        back: "C=CHF (1pt), H=HTN (1pt), A=Age≥75 (2pt), D=Diabetes (1pt), S=Stroke/TIA (2pt), V=Vascular disease (1pt), A=Age 65-74 (1pt), Sc=Sex category female (1pt)",
      },
      sourceType: "HUMAN_CURATED",
    },
  });

  const betaBlockersReading = await prisma.resource.create({
    data: {
      type: "READING",
      title: "Beta Blocker Pharmacology Overview",
      description: "Comprehensive guide to beta blocker mechanisms",
      uri: "https://www.ncbi.nlm.nih.gov/books/NBK532906/",
      metadata: {
        estimatedReadTime: 15,
        difficulty: "intermediate",
      },
      sourceType: "IMPORTED",
    },
  });

  console.log("✓ Created 2 resources");

  // Link resources to objectives
  await prisma.objectiveResource.createMany({
    data: [
      { objectiveId: afiObjective.id, resourceId: afiFlashcard.id },
      { objectiveId: betaBlockersObjective.id, resourceId: betaBlockersReading.id },
    ],
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // MISSION & PLANNING LAYER
  // ═══════════════════════════════════════════════════════════════════════════════

  console.log("🎯 Creating study plan...");

  const examPrepPlan = await prisma.studyPlan.create({
    data: {
      userId: user.id,
      title: "USMLE Step 1 Preparation - Cardiovascular Block",
      description: "Intensive 4-week cardiology and pharmacology review for Step 1",
      status: "active",
      startDate: new Date("2025-12-01"),
      endDate: new Date("2025-12-31"),
      mode: "exam_prep",
      season: "STUDY",
      priority: "heavy",
      targetOutcomes: {
        goalScore: 250,
        targetMastery: 85,
        weeklyHours: 40,
      },
      domainIds: [cardiology.id, pharmacology.id], // Legacy support
      objectiveIds: [afiObjective.id, hfObjective.id, betaBlockersObjective.id],
    },
  });

  console.log("✓ Created study plan");

  // Create normalized plan-domain relationships
  await prisma.planDomain.createMany({
    data: [
      { planId: examPrepPlan.id, domainId: cardiology.id, priority: 1 },
      { planId: examPrepPlan.id, domainId: pharmacology.id, priority: 2 },
      { planId: examPrepPlan.id, domainId: neurology.id, priority: 3 },
    ],
  });

  // Create normalized plan-objective relationships
  await prisma.planObjective.createMany({
    data: [
      { planId: examPrepPlan.id, objectiveId: afiObjective.id, priority: 1, targetMastery: 90 },
      { planId: examPrepPlan.id, objectiveId: hfObjective.id, priority: 2, targetMastery: 85 },
      { planId: examPrepPlan.id, objectiveId: betaBlockersObjective.id, priority: 3, targetMastery: 95 },
      { planId: examPrepPlan.id, objectiveId: strokeObjective.id, priority: 4, targetMastery: 80 },
    ],
  });

  console.log("📋 Creating mission items...");

  const missionItem1 = await prisma.missionItem.create({
    data: {
      missionId: examPrepPlan.id,
      type: "PRACTICE_BLOCK",
      title: "Cardiology Question Bank - Set 1",
      description: "Complete 40 cardiology questions focusing on arrhythmias",
      orderIndex: 1,
      phase: "foundation",
      estimatedMinutes: 60,
      isRequired: true,
      status: "COMPLETED",
      completedAt: new Date("2025-12-02T10:00:00Z"),
      topicId: afiTopic.id,
      objectiveId: afiObjective.id,
    },
  });

  const missionItem2 = await prisma.missionItem.create({
    data: {
      missionId: examPrepPlan.id,
      type: "REVIEW",
      title: "Heart Failure Pathophysiology Review",
      description: "Review HFrEF vs HFpEF mechanisms and compensatory changes",
      orderIndex: 2,
      phase: "foundation",
      estimatedMinutes: 45,
      isRequired: true,
      status: "IN_PROGRESS",
      topicId: hfTopic.id,
      objectiveId: hfObjective.id,
    },
  });

  const missionItem3 = await prisma.missionItem.create({
    data: {
      missionId: examPrepPlan.id,
      type: "EXAM_SIMULATION",
      title: "Cardiovascular Mock Exam",
      description: "50-question timed practice test covering all cardiology topics",
      orderIndex: 3,
      phase: "mastery",
      estimatedMinutes: 90,
      isRequired: true,
      status: "PENDING",
      unlockConditions: {
        requiredCompletedItems: 2,
        minimumMastery: 75,
      },
    },
  });

  console.log("✓ Created 3 mission items");

  console.log("📅 Creating scheduled blocks...");

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);

  const scheduledBlock1 = await prisma.scheduledBlock.create({
    data: {
      userId: user.id,
      missionId: examPrepPlan.id,
      missionItemId: missionItem2.id,
      title: "Morning Study Block - Heart Failure",
      description: "Deep dive into HF pathophysiology and pharmacology",
      startTime: tomorrow,
      endTime: new Date(tomorrow.getTime() + 2 * 60 * 60 * 1000), // 2 hours
      status: "PLANNED",
      location: "library",
      flexibility: "soft",
    },
  });

  const scheduledBlock2 = await prisma.scheduledBlock.create({
    data: {
      userId: user.id,
      missionId: examPrepPlan.id,
      title: "Afternoon Question Practice",
      description: "Timed practice questions - cardiology focus",
      startTime: new Date(tomorrow.getTime() + 5 * 60 * 60 * 1000), // 5 hours later
      endTime: new Date(tomorrow.getTime() + 7 * 60 * 60 * 1000), // 2 hours
      status: "PLANNED",
      location: "home",
      flexibility: "hard",
    },
  });

  console.log("✓ Created 2 scheduled blocks");

  // ═══════════════════════════════════════════════════════════════════════════════
  // PRACTICE LAYER
  // ═══════════════════════════════════════════════════════════════════════════════

  console.log("🎮 Creating practice session...");

  const practiceSession1 = await prisma.practiceSession.create({
    data: {
      userId: user.id,
      studyPlanId: examPrepPlan.id,
      missionItemId: missionItem1.id,
      startTime: new Date("2025-12-02T10:00:00Z"),
      endTime: new Date("2025-12-02T11:15:00Z"),
      duration: 4500, // 75 minutes in seconds
      score: 82.5,
      status: "completed",
    },
  });

  console.log("✓ Created practice session");

  console.log("📝 Creating answers...");

  await prisma.answer.createMany({
    data: [
      {
        sessionId: practiceSession1.id,
        questionId: afiQuestion1.id,
        userAnswer: "B",
        isCorrect: true,
        timeSpent: 45,
        hintsUsed: 0,
      },
      {
        sessionId: practiceSession1.id,
        questionId: betaBlockersQuestion1.id,
        userAnswer: "B",
        isCorrect: true,
        timeSpent: 38,
        hintsUsed: 0,
      },
      {
        sessionId: practiceSession1.id,
        questionId: strokeQuestion1.id,
        userAnswer: "A",
        isCorrect: false,
        timeSpent: 92,
        hintsUsed: 1,
      },
    ],
  });

  console.log("✓ Created 3 answers");

  // ═══════════════════════════════════════════════════════════════════════════════
  // ACTIVITY & PROGRESS LAYER
  // ═══════════════════════════════════════════════════════════════════════════════

  console.log("📊 Creating events...");

  await prisma.event.createMany({
    data: [
      {
        userId: user.id,
        type: "SESSION_STARTED",
        occurredAt: new Date("2025-12-02T10:00:00Z"),
        practiceSessionId: practiceSession1.id,
        studyPlanId: examPrepPlan.id,
        metadata: { sessionType: "practice", missionItemTitle: missionItem1.title },
      },
      {
        userId: user.id,
        type: "SESSION_COMPLETED",
        occurredAt: new Date("2025-12-02T11:15:00Z"),
        practiceSessionId: practiceSession1.id,
        metadata: { score: 82.5, questionsAnswered: 3 },
      },
      {
        userId: user.id,
        type: "QUESTION_ANSWERED",
        occurredAt: new Date("2025-12-02T10:45:00Z"),
        practiceSessionId: practiceSession1.id,
        questionId: afiQuestion1.id,
        metadata: { isCorrect: true, timeSpent: 45 },
      },
      {
        userId: user.id,
        type: "STREAK_EXTENDED",
        occurredAt: new Date("2025-12-02T11:15:00Z"),
        metadata: { streakType: "DAILY_STUDY", currentLength: 7 },
      },
    ],
  });

  console.log("✓ Created 4 events");

  console.log("📈 Creating progress entries...");

  await prisma.progressEntry.createMany({
    data: [
      {
        userId: user.id,
        objectiveId: afiObjective.id,
        domainId: cardiology.id,
        metric: "MASTERY_LEVEL",
        value: 75.5,
        recordedAt: new Date("2025-12-02"),
        aggregationWindow: "DAY",
        metadata: { questionsAnswered: 8, accuracy: 87.5 },
      },
      {
        userId: user.id,
        objectiveId: betaBlockersObjective.id,
        domainId: pharmacology.id,
        metric: "MASTERY_LEVEL",
        value: 68.0,
        recordedAt: new Date("2025-12-02"),
        aggregationWindow: "DAY",
      },
      {
        userId: user.id,
        domainId: cardiology.id,
        metric: "TIME_SPENT",
        value: 180, // minutes
        recordedAt: new Date("2025-12-02"),
        aggregationWindow: "DAY",
      },
      {
        userId: user.id,
        metric: "QUESTIONS_ANSWERED",
        value: 12,
        recordedAt: new Date("2025-12-02"),
        aggregationWindow: "DAY",
      },
    ],
  });

  console.log("✓ Created 4 progress entries");

  console.log("🔥 Creating streak...");

  await prisma.streak.create({
    data: {
      userId: user.id,
      metric: "DAILY_STUDY",
      currentLength: 7,
      bestLength: 14,
      isActive: true,
      startedAt: new Date("2025-11-26"),
      lastUpdatedAt: new Date("2025-12-02"),
    },
  });

  console.log("✓ Created streak");

  console.log("🏆 Creating milestones...");

  const milestone1 = await prisma.milestone.create({
    data: {
      name: "First Session",
      description: "Complete your first practice session",
      criteria: { sessionCount: 1 },
      icon: "🎯",
    },
  });

  const milestone2 = await prisma.milestone.create({
    data: {
      name: "Week Warrior",
      description: "Maintain a 7-day study streak",
      criteria: { streakLength: 7 },
      icon: "🔥",
    },
  });

  const milestone3 = await prisma.milestone.create({
    data: {
      name: "Question Master",
      description: "Answer 100 questions correctly",
      criteria: { correctAnswers: 100 },
      icon: "💯",
    },
  });

  console.log("✓ Created 3 milestones");

  await prisma.userMilestone.createMany({
    data: [
      {
        userId: user.id,
        milestoneId: milestone1.id,
        achievedAt: new Date("2025-12-02T11:15:00Z"),
        metadata: { sessionId: practiceSession1.id },
      },
      {
        userId: user.id,
        milestoneId: milestone2.id,
        achievedAt: new Date("2025-12-02T11:15:00Z"),
        metadata: { streakLength: 7 },
      },
    ],
  });

  console.log("✓ User earned 2 milestones");

  // ═══════════════════════════════════════════════════════════════════════════════
  // AI & TUTOR LAYER
  // ═══════════════════════════════════════════════════════════════════════════════

  console.log("🤖 Creating tutor conversation...");

  const tutorConvo = await prisma.tutorConversation.create({
    data: {
      userId: user.id,
      sessionId: practiceSession1.id,
      title: "Understanding Atrial Fibrillation Management",
      status: "active",
      intent: "EXPLAIN_CONCEPT",
      mode: "SOCRATIC",
      topicId: afiTopic.id,
      objectiveId: afiObjective.id,
      studyPlanId: examPrepPlan.id,
    },
  });

  console.log("✓ Created tutor conversation");

  await prisma.tutorMessage.createMany({
    data: [
      {
        conversationId: tutorConvo.id,
        role: "user",
        content: "Can you explain when to use rate control vs rhythm control in atrial fibrillation?",
      },
      {
        conversationId: tutorConvo.id,
        role: "assistant",
        content: "Great question! Let's think about this systematically. First, what do you think are the main goals of treating atrial fibrillation?",
        metadata: {
          model: "gpt-4",
          tokens: 156,
        },
      },
      {
        conversationId: tutorConvo.id,
        role: "user",
        content: "I think the goals are to prevent stroke and manage symptoms like palpitations and fatigue.",
      },
      {
        conversationId: tutorConvo.id,
        role: "assistant",
        content: "Excellent! You've identified the two key goals. Now, rate control and rhythm control both address the symptomatic aspect. Rate control focuses on slowing the ventricular rate (using beta-blockers, calcium channel blockers, or digoxin) while allowing AF to persist. Rhythm control aims to restore and maintain normal sinus rhythm (with cardioversion and antiarrhythmics). Which approach would you choose for a 75-year-old with permanent AF of 2 years duration who is minimally symptomatic?",
        metadata: {
          model: "gpt-4",
          tokens: 203,
        },
      },
    ],
  });

  console.log("✓ Created 4 tutor messages");

  console.log("📞 Creating LLM calls...");

  await prisma.lLMCall.createMany({
    data: [
      {
        userId: user.id,
        conversationId: tutorConvo.id,
        modelName: "gpt-4-turbo",
        promptType: "TUTOR",
        inputTokens: 450,
        outputTokens: 156,
        totalTokens: 606,
        latencyMs: 1250,
        toolInvocations: [],
      },
      {
        userId: user.id,
        conversationId: tutorConvo.id,
        modelName: "gpt-4-turbo",
        promptType: "TUTOR",
        inputTokens: 680,
        outputTokens: 203,
        totalTokens: 883,
        latencyMs: 1450,
        toolInvocations: [
          { type: "search_knowledge_base", arguments: { query: "rate vs rhythm control AFib" }, success: true },
        ],
      },
    ],
  });

  console.log("✓ Created 2 LLM calls");

  console.log("💡 Creating AI recommendation...");

  await prisma.aIRecommendation.create({
    data: {
      userId: user.id,
      conversationId: tutorConvo.id,
      type: "SCHEDULE_BLOCK",
      payload: {
        title: "Focused AFib Review Session",
        description: "Based on your question pattern, schedule additional time for stroke risk stratification",
        suggestedTime: "2025-12-04T14:00:00Z",
        duration: 60,
        topicId: afiTopic.id,
      },
      status: "PENDING",
      studyPlanId: examPrepPlan.id,
      topicId: afiTopic.id,
      objectiveId: afiObjective.id,
    },
  });

  console.log("✓ Created AI recommendation");

  // ═══════════════════════════════════════════════════════════════════════════════
  // SYSTEM LAYER
  // ═══════════════════════════════════════════════════════════════════════════════

  console.log("🔒 Creating audit logs...");

  await prisma.auditLog.createMany({
    data: [
      {
        userId: user.id,
        action: "login",
        resource: "/auth/login",
        method: "POST",
        statusCode: 200,
        ipAddress: "192.168.1.100",
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        metadata: { loginMethod: "email" },
      },
      {
        userId: user.id,
        action: "practice_start",
        resource: `/practice/sessions/${practiceSession1.id}`,
        method: "POST",
        statusCode: 201,
        ipAddress: "192.168.1.100",
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        metadata: { missionItemId: missionItem1.id },
      },
      {
        userId: user.id,
        action: "tutor_query",
        resource: `/tutor/conversations/${tutorConvo.id}`,
        method: "POST",
        statusCode: 200,
        ipAddress: "192.168.1.100",
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        metadata: { messageCount: 1 },
      },
    ],
  });

  console.log("✓ Created 3 audit logs");

  // ═══════════════════════════════════════════════════════════════════════════════
  // SUMMARY
  // ═══════════════════════════════════════════════════════════════════════════════

  console.log("\n✅ Seed completed successfully!");
  console.log("\n📊 Summary:");
  console.log("  👤 User: Connor Whelan");
  console.log("  📚 Study Domains: 3 (Cardiology, Pharmacology, Neurology)");
  console.log("  🌳 Topics: 4");
  console.log("  🏷️  Tags: 3");
  console.log("  🎯 Learning Objectives: 4");
  console.log("  ❓ Questions: 3");
  console.log("  📖 Resources: 2");
  console.log("  🎯 Study Plans: 1");
  console.log("  📋 Mission Items: 3");
  console.log("  📅 Scheduled Blocks: 2");
  console.log("  🎮 Practice Sessions: 1");
  console.log("  📝 Answers: 3");
  console.log("  📊 Events: 4");
  console.log("  📈 Progress Entries: 4");
  console.log("  🔥 Streaks: 1");
  console.log("  🏆 Milestones: 3");
  console.log("  🤖 Tutor Conversations: 1");
  console.log("  💬 Tutor Messages: 4");
  console.log("  📞 LLM Calls: 2");
  console.log("  💡 AI Recommendations: 1");
  console.log("  🔒 Audit Logs: 3");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error("❌ Seed failed:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
