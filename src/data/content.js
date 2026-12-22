/**
 * @typedef {Object} Certificate
 * @property {string} title
 * @property {string} issuer
 * @property {string} issuedAt
 * @property {string} credentialId
 * @property {string} verificationUrl
 * @property {string} mediaUrl
 * @property {string[]} skills
 * @property {string} summary
 * @property {boolean} featured
 */

/**
 * @typedef {Object} BlogPost
 * @property {string} slug
 * @property {string} title
 * @property {string} excerpt
 * @property {string} date
 * @property {string[]} tags
 * @property {string} cover
 * @property {string} readingTime
 * @property {string} body
 */

// Hero stat bar: `auto:projects` / `auto:certs` in profile.metrics are
// replaced at render time with live counts, so the numbers never lie.
export const profile = {
  "name": "Mohammad Sameer",
  "role": "AI Engineer",
  "email": "hello@sam18.xyz",
  "phone": "+91 8603829005",
  "status": [],
  "company": "PrudentBit",
  "metrics": [
    {
      "label": "Shipped projects",
      "value": "auto:projects"
    },
    {
      "label": "Students impacted",
      "value": "800+"
    },
    {
      "label": "Red-team attacks blocked",
      "value": "40/40"
    },
    {
      "label": "Answer accuracy in production",
      "value": "93%"
    }
  ],
  "socials": [
    {
      "href": "mailto:hello@sam18.xyz",
      "label": "Email"
    },
    {
      "href": "https://linkedin.com/in/connect-to-sam-xyz",
      "label": "LinkedIn"
    },
    {
      "href": "https://github.com/sam0786-xyz",
      "label": "GitHub"
    },
    {
      "href": "/assets/mohammad-sameer-resume.pdf",
      "label": "Resume"
    }
  ],
  "summary": "AI Engineer shipping production LLM systems (tool-using agents, cited RAG, PII protection, LLM observability) with Python, FastAPI, LangGraph and pgvector on AWS and GCP. Currently at PrudentBit; final-year B.Tech CSE (AI and ML) student, available to join immediately.",
  "location": "Delhi NCR, India",
  "semester": "Final-year student, graduating May 2027",
  "avatarAlt": "Abstract neural console artwork for Mohammad Sameer",
  "education": "B.Tech Computer Science and Engineering (AI and ML), Sharda University",
  "resumeUrl": "/assets/mohammad-sameer-resume.pdf",
  "availability": "Available immediately"
};

export const stats = [];

export const skills = [
  {
    "group": "Languages",
    "items": [
      "Python",
      "TypeScript",
      "JavaScript",
      "SQL",
      "C++",
      "Java"
    ]
  },
  {
    "group": "AI & LLM",
    "items": [
      "RAG",
      "AI Agents",
      "Tool Calling",
      "LangGraph",
      "LangChain",
      "LiteLLM",
      "Gemini",
      "LLM Evaluation",
      "PyTorch",
      "OpenCV"
    ]
  },
  {
    "group": "Backend",
    "items": [
      "FastAPI",
      "REST APIs",
      "Pydantic",
      "JWT",
      "OAuth",
      "Webhooks",
      "Async Workers",
      "Next.js",
      "React"
    ]
  },
  {
    "group": "Databases",
    "items": [
      "PostgreSQL",
      "pgvector",
      "Redis",
      "Qdrant",
      "Pinecone",
      "Supabase",
      "Firestore",
      "DynamoDB"
    ]
  },
  {
    "group": "Cloud & MLOps",
    "items": [
      "AWS",
      "GCP",
      "Cloud Run",
      "Pub/Sub",
      "Docker",
      "GitHub Actions",
      "Langfuse",
      "Prometheus",
      "Sentry"
    ]
  }
];

export const experience = [
  {
    "role": "AI Engineer",
    "company": "PrudentBit · ImmuneFiles-PII",
    "location": "Noida, Uttar Pradesh, India",
    "period": "Oct 2026 - Present",
    "highlights": [
      "Built a LangGraph document assistant that plans each answer, uses tools (search, math, charts, Excel) and checks every sentence against sources: 93% accuracy, 100% of answers cited, so customers can trust and verify.",
      "Designed a privacy layer that hides personal data (names, phone numbers, IDs) before anything reaches the LLM; passed 40/40 red-team attacks with zero data leaks, making it safe for sensitive documents.",
      "Took the system to production on AWS with Docker, GitHub Actions CI/CD, PostgreSQL (pgvector), Redis and full monitoring; merged two detection services so AI models load once instead of twice.",
      "Added paid plans and led a 4-person team's rollout (Free/Pro/Enterprise tiers, usage-based billing, per-customer spend caps); wrote the integration guides and task lists for DevOps, backend and frontend."
    ],
    "tags": [
      "LangGraph",
      "FastAPI",
      "PostgreSQL",
      "pgvector",
      "Redis",
      "AWS",
      "Docker",
      "GitHub Actions"
    ]
  },
  {
    "role": "Generative AI Developer Intern",
    "company": "KlipKanvas (formerly AIZoned)",
    "location": "Remote",
    "period": "Oct 2025 - Jul 2026",
    "highlights": [
      "Built Gemini and Qdrant semantic retrieval and AI answer-sheet grading for a CA exam-prep platform.",
      "Built a real-time voice AI agent (ElevenLabs, Twilio) and FastAPI services on AWS and DynamoDB."
    ],
    "tags": [
      "Gemini",
      "Qdrant",
      "FastAPI",
      "AWS",
      "DynamoDB",
      "ElevenLabs",
      "Twilio"
    ]
  }
];

export const projects = [
  {
    "title": "AgentCFO: Autonomous Personal Finance Agent",
    "type": "AI agent · Personal finance",
    "status": "May 2026",
    "href": "https://cfo.sam18.xyz",
    "repo": "https://github.com/sam0786-xyz/personal-cfo",
    "summary": "A voice and text spending agent that reconciles bank alerts in real time via Gmail, Pub/Sub and webhooks. Money logic stays deterministic: OTP filtering before any LLM call, rules-first classification with LLM fallback and human review, and an append-only ledger.",
    "impact": "Deterministic money logic: OTP filtering before any LLM call, rules-first classification with LLM fallback and human review, append-only ledger.",
    "tags": [
      "Python",
      "FastAPI",
      "Gemini",
      "Cloud Run",
      "Pub/Sub",
      "Firestore",
      "Gmail API",
      "pytest"
    ]
  },
  {
    "title": "SelfMax: Personal Improvement Platform",
    "type": "Multimodal AI platform",
    "status": "Ongoing",
    "href": "",
    "summary": "A phone-first platform for training, meals, skincare, finance and goals on Cloud Run. Every model call goes through one gateway that enforces per-task data classes, token caps and cost limits. Gemini vision estimates meal macros from photos, asks up to 3 clarifying questions and saves only after confirmation; workout plans and recommendations stay deterministic code.",
    "impact": "One model gateway enforcing per-task data classes, token caps and cost limits.",
    "tags": [
      "Python",
      "FastAPI",
      "Gemini",
      "Next.js",
      "TypeScript",
      "Firestore",
      "Cloud Run",
      "pytest"
    ],
    "repo": "https://github.com/sam0786-xyz/selfmax"
  },
  {
    "title": "Technova Society Platform",
    "type": "Full-stack platform · Team project",
    "status": "Dec 2025 - Mar 2026",
    "href": "https://www.technovashardauniversity.in",
    "repo": "https://github.com/technova-sharda/technova_website_v2",
    "summary": "An event platform for 800+ students with Google OAuth, role-based access and admin analytics, plus an offline-ready QR attendance scanner that handled 5,000+ scans at a 24-hour hackathon.",
    "impact": "800+ students; 5,000+ QR scans at a 24-hour hackathon.",
    "tags": [
      "Next.js",
      "TypeScript",
      "Supabase",
      "NextAuth.js",
      "Tailwind CSS"
    ]
  },
  {
    "href": "https://kartavvya.com",
    "tags": [
      "RAG",
      "Gemini",
      "Qdrant",
      "FastAPI",
      "AWS",
      "Next.js"
    ],
    "type": "Professional AI product",
    "title": "AI CA Exam Preparation Platform",
    "impact": "Combines RAG, cloud APIs, authentication, and production data handling.",
    "status": "KlipKanvas",
    "summary": "A full-stack AI product for automated answer grading and semantic material retrieval using Gemini LLMs, Qdrant, FastAPI, AWS, and Next.js."
  },
  {
    "href": "https://github.com/sam0786-xyz/Newsletter-to-Podcast",
    "tags": [
      "Gmail API",
      "Gemini 2.5 Flash",
      "ElevenLabs",
      "Pydub"
    ],
    "type": "AI automation pipeline",
    "title": "Gmail Newsletters to Podcast",
    "impact": "Reduced manual reading time by approximately 1 hour daily.",
    "status": "Project",
    "summary": "Built an automated pipeline that converts newsletters into audio summaries using Gmail API, Gemini 2.5 Flash, ElevenLabs, and Pydub."
  }
];

/**
 * Mini projects — the ongoing stream of smaller builds from the reskilling
 * journey. Managed via the CMS ("Mini Projects" section); the home section
 * stays hidden until at least one entry exists. Each entry: title, summary,
 * date (YYYY-MM-DD), tags, href (GitHub repo or blog post).
 */
export const miniProjects = [];

export const education = [
  {
    "degree": "Bachelor of Technology, Computer Science and Engineering (AI and ML)",
    "period": "Aug 2023 - May 2027",
    "school": "Sharda University",
    "location": "Greater Noida, Uttar Pradesh, India",
    "grade": "CGPA 8.05 / 10"
  },
  {
    "degree": "Class 12 - Science with Mathematics",
    "period": "Apr 2022 - Apr 2023",
    "school": "Good Samaritan School",
    "location": "Jasola, New Delhi"
  }
];

export const responsibilities = [
  {
    "title": "Organizer, Databricks User Group Noida",
    "period": "Jul 2026 - Present",
    "summary": "Organize community meetups and knowledge-sharing sessions on data and AI for engineers in Noida."
  },
  {
    "title": "President, Technova - Technical Society of Sharda University",
    "period": "Sep 2025 - Aug 2026",
    "summary": "- Led 70+ members across 8 technical domains and drove execution of technical initiatives.\n- Judged TechSprint Hackathon by GDoG and HackSkill"
  },
  {
    "title": "Volunteer, MLOps.Community - India",
    "period": "Mar 2025 - Present",
    "summary": "Supporting event execution and community coordination."
  },
  {
    "title": "Club Lead of Techprenuer Club under Technova Society",
    "period": "August 2024 - September 2025",
    "summary": "Led the Techprenuer Club under the Technova Society at Sharda University."
  }
];

/** @type {Certificate[]} */
export const certificates = [
  {
    "title": "Machine Learning Specialization",
    "issuer": "Stanford & DeepLearning.AI",
    "skills": [
      "Machine Learning",
      "Supervised Learning",
      "Model Evaluation"
    ],
    "summary": "Credential from Stanford and DeepLearning.AI covering core machine learning concepts and applied model development.",
    "featured": true,
    "issuedAt": "2025-01",
    "mediaUrl": "",
    "credentialId": "Add credential ID",
    "verificationUrl": "https://www.coursera.org/account/accomplishments/specialization/E9N5GIF2PQPT"
  },
  {
    "title": "AWS Cloud Quest: Cloud Practitioner",
    "issuer": "AWS",
    "skills": [
      "AWS",
      "Cloud",
      "Cloud Practitioner"
    ],
    "summary": "AWS practitioner-level cloud learning credential aligned with backend and deployment workflows.",
    "featured": true,
    "issuedAt": "2025-01",
    "mediaUrl": "",
    "credentialId": "Add credential ID",
    "verificationUrl": "https://www.credly.com/badges/17e1822c-bcde-4834-932d-7cadc2432457/linked_in_profile"
  }
];

/** @type {BlogPost[]} */
export const blogPosts = [
  {
    slug: "genai-field-notes",
    title: "GenAI Field Notes: Building Like a Student Researcher",
    excerpt:
      "A starter essay for the portfolio blog about learning, building, evaluating, and explaining AI systems without sounding like everyone else.",
    date: "2026-05-02",
    tags: ["Generative AI", "Learning", "Portfolio"],
    cover: "/assets/neural-console.png",
    readingTime: "4 min read",
    markdown: `Good AI work is not only about knowing the newest model. It is about learning how to turn uncertainty into experiments, experiments into interfaces, and interfaces into something a real person can trust.

## The Workbench Mindset

My current focus is building small, clear systems: prompts that can be inspected, outputs that can be evaluated, and product flows that keep humans in control.

\`\`\`text
observe -> prototype -> evaluate -> explain -> improve
\`\`\`

## What Matters Most

I care about the full loop: understanding the problem, designing the interaction, building the prototype, measuring the impact, and communicating what the system can and cannot do.`,
    published: true,
    body: `
      <p>Good AI work is not only about knowing the newest model. It is about learning how to turn uncertainty into experiments, experiments into interfaces, and interfaces into something a real person can trust.</p>
      <h2>The Workbench Mindset</h2>
      <p>My current focus is building small, clear systems: prompts that can be inspected, outputs that can be evaluated, and product flows that keep humans in control.</p>
      <figure class="math-block" data-math="L(\\theta)=\\frac{1}{n}\\sum_{i=1}^{n}(y_i-\\hat{y_i})^2">
        <figcaption>Loss functions are reminders that learning needs feedback.</figcaption>
        <code>L(theta) = 1/n sum(y - y_hat)^2</code>
      </figure>
      <h2>What Matters Most</h2>
      <p>I care about the full loop: understanding the problem, designing the interaction, building the prototype, measuring the impact, and communicating what the system can and cannot do.</p>
      <pre><code>observe -> prototype -> evaluate -> explain -> improve</code></pre>
    `
  }
];

export const linkedinPosts = [
  {
    id: "genai-ai-zoned",
    title: "GenAI Developer Intern at AI Zoned",
    url: "https://www.linkedin.com/in/connect-to-sam-xyz/",
    publishedAt: "2026-05-01",
    summary:
      "Public LinkedIn profile highlight for applied AI and generative systems work at AI Zoned, including RAG, LLM workflows, and backend implementation.",
    tags: ["Generative AI", "RAG", "AI Zoned"],
    featured: true,
    embedHtml: `<iframe src="https://www.linkedin.com/embed/feed/update/urn:li:share:7462624438782664704" height="1298" width="504" frameborder="0" allowfullscreen="" title="Embedded post"></iframe>`
  },
  {
    id: "linkedin-certifications",
    title: "Google Cloud and GenAI learning trail",
    url: "https://www.linkedin.com/in/connect-to-sam-xyz/",
    publishedAt: "2026-04-20",
    summary:
      "Profile-visible certifications include Google Cloud Computing Foundations, Introduction to Generative AI, and Prompt Engineering.",
    tags: ["Google Cloud", "GenAI", "Prompt Engineering"],
    featured: true,
    embedHtml: `<iframe src="https://www.linkedin.com/embed/feed/update/urn:li:ugcPost:7379187344001851392" height="920" width="504" frameborder="0" allowfullscreen="" title="Embedded post"></iframe>`
  },
  {
    id: "technova-leadership",
    title: "Technova and community leadership",
    url: "https://www.linkedin.com/in/connect-to-sam-xyz/",
    publishedAt: "2026-03-28",
    summary:
      "Public profile highlight for Technova leadership, community work, and technical society execution across multiple domains.",
    tags: ["Technova", "Leadership", "Community"],
    featured: true,
    embedHtml: `<iframe src="https://www.linkedin.com/embed/feed/update/urn:li:ugcPost:7449161652526161920" height="1256" width="504" frameborder="0" allowfullscreen="" title="Embedded post"></iframe>`
  }
];

export const siteContentVersion = 4;
