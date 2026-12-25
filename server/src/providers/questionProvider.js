const topicCatalog = {
  React: {
    category: "Frontend",
    concepts: ["component state", "props and data flow", "rendering and reconciliation", "effect lifecycle", "component composition"],
    scenario: "an interactive React dashboard",
  },
  "Node.js": {
    category: "Backend",
    concepts: ["the event loop and asynchronous I/O", "stream back-pressure", "middleware order", "error propagation", "worker threads"],
    scenario: "a Node.js API under uneven traffic",
  },
  JavaScript: {
    category: "Programming",
    concepts: ["closures and lexical scope", "promise composition", "event propagation", "object references", "module boundaries"],
    scenario: "a browser application with asynchronous data",
  },
  Python: {
    category: "Programming",
    concepts: ["iterators and generators", "exception boundaries", "mutable and immutable values", "context managers", "type hints"],
    scenario: "a Python service processing incoming jobs",
  },
  SQL: {
    category: "Databases",
    concepts: ["join cardinality", "transaction isolation", "index selectivity", "query plans", "normalization"],
    scenario: "a relational database query that slows as data grows",
  },
  DSA: {
    category: "Algorithms",
    concepts: ["time and space complexity", "hash-based lookup", "graph traversal", "binary search invariants", "dynamic programming"],
    scenario: "a large collection of records that must be searched efficiently",
  },
  "System Design": {
    category: "System design",
    concepts: ["service boundaries", "caching and invalidation", "load shedding", "data partitioning", "consistency trade-offs"],
    scenario: "a service that must scale while remaining available",
  },
  MongoDB: {
    category: "Databases",
    concepts: ["document modeling", "compound index prefixes", "atomic updates", "aggregation stages", "schema evolution"],
    scenario: "a MongoDB collection with growing query volume",
  },
};

const questionTemplates = {
  Easy: [
    "Explain {concept} in {topic} and give a small example relevant to a {role}.",
    "When would you use {concept} in a {topic} project, and what problem does it solve?",
    "What is one common mistake with {concept} in {topic}, and how would you avoid it?",
    "Describe the basic steps you would take to inspect {concept} while building a {role} feature.",
    "How would you check that a simple implementation involving {concept} in {topic} works as expected?",
  ],
  Medium: [
    "Your team is building {scenario}. How would you apply {concept}, and what trade-offs would you consider?",
    "A teammate reports a bug involving {concept} in {scenario}. How would you investigate and verify a fix?",
    "Compare two reasonable approaches to {concept} for {scenario}. What would guide your choice?",
    "How would you test and monitor {concept} when delivering {scenario} to production?",
    "During code review, you find a fragile use of {concept} in {scenario}. How would you improve it without disrupting the team?",
  ],
  Hard: [
    "Under a sudden traffic increase, {scenario} begins failing around {concept}. How would you diagnose the cause and contain the impact?",
    "Design {scenario} around {concept} with strict reliability constraints. Explain failure modes and the trade-offs you would accept.",
    "You must migrate a production system using {concept} without downtime. How would you plan, validate, and roll back the change?",
    "An edge case around {concept} causes inconsistent results in {scenario}. How would you reproduce, fix, and prevent regressions?",
    "Your initial design for {scenario} no longer meets its latency and cost targets. How would you reassess {concept} and defend a revised approach?",
  ],
};

const questionFollowUps = {
  Easy: [
    "Keep your explanation focused on the core mechanism.",
    "Define any terms a new teammate might not know.",
    "Keep the explanation short and practical.",
  ],
  Medium: [
    "State the assumptions that affect your recommendation.",
    "Explain the longer-term maintenance impact.",
    "Describe how the team could detect a regression.",
  ],
  Hard: [
    "Name the first metric you would monitor.",
    "Call out an assumption that could change your recommendation.",
    "Describe the evidence you would gather before making the change.",
  ],
};

export const supportedTopics = Object.freeze(Object.keys(topicCatalog));

function interpolate(template, values) {
  return template.replace(/\{(\w+)\}/g, (_match, key) => values[key]);
}

export async function generateQuestions({ topics, difficulty, count, targetRole }) {
  if (!Array.isArray(topics) || topics.length === 0) {
    throw new TypeError("The mock question provider requires at least one topic.");
  }
  if (!questionTemplates[difficulty]) {
    throw new TypeError(`Unsupported question difficulty: ${difficulty}.`);
  }
  if (!Number.isInteger(count) || count < 1) {
    throw new TypeError("The mock question provider requires a positive question count.");
  }

  return Array.from({ length: count }, (_unused, questionIndex) => {
    const topic = topics[questionIndex % topics.length];
    const topicDetails = topicCatalog[topic];
    if (!topicDetails) {
      throw new TypeError(`Unsupported question topic: ${topic}.`);
    }

    const topicQuestionIndex = Math.floor(questionIndex / topics.length);
    const concept = topicDetails.concepts[topicQuestionIndex % topicDetails.concepts.length];
    const template = questionTemplates[difficulty][topicQuestionIndex % questionTemplates[difficulty].length];
    const followUp =
      questionFollowUps[difficulty][
        Math.floor(topicQuestionIndex / questionTemplates[difficulty].length) %
          questionFollowUps[difficulty].length
      ];

    return {
      questionText: `${interpolate(template, {
        concept,
        topic,
        role: targetRole,
        scenario: topicDetails.scenario,
      })} ${followUp}`,
      category: topicDetails.category,
      topic,
      difficulty,
      expectedConcepts: [concept],
    };
  });
}
