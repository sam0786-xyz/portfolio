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
      "value": "97.4%",
      "label": "Query-routing accuracy"
    },
    {
      "value": "85%",
      "label": "Faster PII detection (p95)"
    },
    {
      "value": "40/40",
      "label": "Security checks passed"
    },
    {
      "value": "1,000+",
      "label": "Automated tests per release"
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
  "summary": "AI engineer building document assistants and real-time voice agents with Python, FastAPI and LangGraph on AWS and Google Cloud. At PrudentBit, I built a hybrid retrieval-augmented generation (RAG) system that masks personal data before sending text to the LLM and checks each answer against its sources.",
  "location": "Delhi NCR, India",
  "semester": "Final year, B.Tech expected May 2027",
  "avatarAlt": "Abstract neural console artwork for Mohammad Sameer",
  "education": "B.Tech Computer Science and Engineering (AI and ML), Sharda University",
  "resumeUrl": "/assets/mohammad-sameer-resume.pdf",
  "availability": "Available immediately",
  "headline": "",
  "statement": ""
};

export const stats = [];

export const skills = [
  {
    "group": "Languages",
    "items": [
      "Python",
      "SQL",
      "TypeScript",
      "JavaScript",
      "C++",
      "Java"
    ]
  },
  {
    "group": "AI & retrieval",
    "items": [
      "RAG",
      "LangGraph",
      "LangChain",
      "LiteLLM",
      "Gemini",
      "BGE-M3",
      "Reranking",
      "Tool calling",
      "LLM evaluation"
    ]
  },
  {
    "group": "ML & document processing",
    "items": [
      "PyTorch",
      "ONNX Runtime",
      "GLiNER",
      "Flair",
      "OpenCV",
      "Docling",
      "Indra OCR"
    ]
  },
  {
    "group": "Backend & data",
    "items": [
      "FastAPI",
      "Pydantic",
      "OAuth",
      "PostgreSQL",
      "pgvector",
      "Redis",
      "Qdrant",
      "Firestore",
      "DynamoDB"
    ]
  },
  {
    "group": "Cloud & CI/CD",
    "items": [
      "AWS",
      "GCP (Cloud Run, Pub/Sub, Cloud Scheduler)",
      "Docker",
      "GitHub Actions"
    ]
  },
  {
    "group": "Testing & observability",
    "items": [
      "k6",
      "pytest",
      "Ruff",
      "Grafana",
      "Prometheus",
      "Langfuse",
      "Sentry"
    ]
  }
];

export const experience = [
  {
    "role": "AI Engineer",
    "company": "PrudentBit · ImmuneFiles-PII",
    "period": "Oct 2026 – Present",
    "location": "Noida, Uttar Pradesh",
    "highlights": [
      "Built a RAG document assistant with LangGraph, FastAPI and hybrid BGE-M3 search on PostgreSQL/pgvector. It achieved 97.4% query-routing accuracy and answered 93% of ~200 benchmark questions correctly. Structure-aware chunking, reranking and speculative lookup cut LLM input by 65% and median time to first word by 44% (3.6 s to 2.0 s). Validated releases with 1,000+ automated tests in a Docker CI/CD pipeline.",
      "Cut p95 PII detection latency by 85% (2.54 s to 385 ms) in concurrent CPU benchmarks using priority scheduling, parallel inference and ONNX Runtime optimizations for GLiNER and Flair. Custom rules raised address detection from 69% to 100% on an internal benchmark. An encrypted PII vault kept known personal values out of LLM requests. The platform passed 40/40 security checks.",
      "Integrated Indra OCR with Docling for English, Hindi and Arabic. In CPU benchmarks, word recall rose from 59.2% to 88.5% and processing time fell from 16–30 s to ~1 s per page. Reading text coordinates directly from PDFs cut PII highlighting time by 95% (6 s to 0.3 s per page)."
    ],
    "tags": [
      "LangGraph",
      "FastAPI",
      "BGE-M3",
      "pgvector",
      "ONNX Runtime",
      "GLiNER",
      "Flair",
      "Docling",
      "Docker"
    ]
  },
  {
    "role": "Generative AI Developer Intern",
    "company": "KlipKanvas (formerly AIZoned)",
    "period": "Oct 2025 – Jul 2026",
    "location": "Remote",
    "highlights": [
      "Built semantic search and automated grading for CA exam prep using Gemini and Qdrant.",
      "Built a real-time voice agent with ElevenLabs and Twilio and deployed FastAPI services on AWS with DynamoDB."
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
    "href": "https://cfo.sam18.xyz",
    "repo": "https://github.com/sam0786-xyz/personal-cfo",
    "tags": [
      "Python",
      "FastAPI",
      "Gemini",
      "Cloud Run",
      "Pub/Sub",
      "Firestore",
      "Gmail API",
      "pytest"
    ],
    "type": "AI agent · Personal finance",
    "title": "AgentCFO: Personal Finance Agent",
    "impact": "Deterministic money logic: OTP filtering before any LLM call, rules-first classification with LLM fallback and human review, append-only ledger.",
    "status": "May 2026",
    "summary": "A voice and text agent that reconciles bank alerts in real time using the Gmail API, Pub/Sub and FastAPI webhooks on Cloud Run. One-time passwords are filtered out before any LLM call, transactions are classified with rules first and exceptions go to an LLM or a human reviewer, and every transaction lands in an append-only ledger.",
    "image": "/assets/work/agentcfo.jpg"
  },
  {
    "href": "https://sashagc.com",
    "repo": "https://github.com/sam0786-xyz/Sasha_website",
    "tags": [
      "Next.js",
      "TypeScript",
      "PostgreSQL",
      "Prisma",
      "NVIDIA Nemotron",
      "Zod",
      "Tailwind CSS",
      "Vercel"
    ],
    "type": "Client website · Operations desk",
    "title": "SASHA General Contracting",
    "impact": "Voice updates become draft notices only; offers, visas, contracts and payments are always sent to human review.",
    "status": "Nov – Dec 2026",
    "summary": "Built and shipped the live site for an Abu Dhabi building contractor, with job notices and crew enquiries in English, Arabic and Hinglish, plus a private operations desk where spoken updates become draft notices through NVIDIA Nemotron. Enquiries are saved to PostgreSQL and trigger email alerts and a WhatsApp handoff.",
    "image": "/assets/work/sasha.jpg"
  },
  {
    "href": "https://www.technovashardauniversity.in",
    "repo": "https://github.com/technova-sharda/technova_website_v2",
    "tags": [
      "Next.js",
      "TypeScript",
      "Supabase",
      "PostgreSQL",
      "NextAuth.js",
      "Tailwind CSS"
    ],
    "type": "Full-stack platform · Team project",
    "title": "Technova Society Platform",
    "impact": "800+ students; 5,000+ QR scans at a 24-hour hackathon.",
    "status": "Dec 2025 – Mar 2026",
    "summary": "Co-developed a Next.js and Supabase event platform for 800+ students, with an offline-capable QR attendance scanner that handled 5,000+ scans during a 24-hour hackathon.",
    "image": "/assets/work/technova.jpg"
  },
  {
    "href": "https://kartavvya.com",
    "repo": "",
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
    "summary": "A full-stack AI product for automated answer grading and semantic material retrieval using Gemini LLMs, Qdrant, FastAPI, AWS, and Next.js.",
    "image": "/assets/work/kartavvya.jpg"
  },
  {
    "href": "",
    "repo": "https://github.com/sam0786-xyz/selfmax",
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
    "type": "Multimodal AI platform",
    "title": "SelfMax: Personal Improvement Platform",
    "impact": "One model gateway enforcing per-task data classes, token caps and cost limits.",
    "status": "Nov 2026",
    "summary": "A mobile-first platform for tracking workouts, meals, skincare, finances and goals. Every Gemini request goes through one gateway on Cloud Run that limits which data each task can send and enforces token and spending caps. Gemini Vision estimates macronutrients from meal photos, asks up to three follow-up questions and saves each entry only after the user confirms it; workout plans and recommendations come from deterministic rules.",
    "image": ""
  },
  {
    "href": "https://github.com/sam0786-xyz/Newsletter-to-Podcast",
    "repo": "",
    "tags": [
      "Gmail API",
      "Gemini 2.5 Flash",
      "ElevenLabs",
      "Pydub"
    ],
    "type": "AI automation pipeline",
    "title": "Gmail Newsletters to Podcast",
    "impact": "Reduced manual reading time by approximately 1 hour daily.",
    "status": "Side project",
    "summary": "Built an automated pipeline that converts newsletters into audio summaries using Gmail API, Gemini 2.5 Flash, ElevenLabs, and Pydub.",
    "image": ""
  }
];

export const miniProjects = [];

export const education = [
  {
    "grade": "CGPA 8.05/10",
    "degree": "B.Tech, Computer Science and Engineering (AI & ML)",
    "period": "Aug 2023 – May 2027 (expected)",
    "school": "Sharda University",
    "location": "Greater Noida, Uttar Pradesh, India"
  },
  {
    "grade": "",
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
    "summary": "Organize data and AI meetups for engineers in Noida."
  },
  {
    "title": "President, Technova, Sharda University",
    "period": "Sep 2025 - Aug 2026",
    "summary": "Led 70+ members across eight technical domains and organized a hackathon for 2,400+ participants.\nJudged TechSprint Hackathon by GDoG and HackSkill."
  },
  {
    "title": "Volunteer, MLOps.Community - India",
    "period": "Mar 2025 - Present",
    "summary": "Supporting event execution and community coordination."
  },
  {
    "title": "Club Lead of Techpreneur Club under Technova Society",
    "period": "August 2024 - September 2025",
    "summary": "Led the Techpreneur Club under the Technova Society at Sharda University."
  }
];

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

export const blogPosts = [
  {
    "body": "<p>27 June, 2026 - Day 1 </p>\n<p>Written by Mohammad Sameer. AI was used only for proofreading and improving clarity.</p>\n<p>Welcome to Day 1.</p>\n<p>I&#039;m documenting my journey toward becoming an AI Engineer, starting with the fundamentals and progressing to production-grade AI systems. These posts are my daily learning notes, written to reinforce my understanding and hopefully help others learning alongside me.</p>\n<p>This journey has two parallel tracks:</p>\n<ol><li>The &quot;Get Hired&quot; Track - it will cover Applied LLMs, Advanced RAG, Agent Frameworks, and Deployment.</li><li>The &quot;Foundation&quot; Track - this is where I will relearn my foundations including mathematics, classical machine learning, deep learning, and related fundamentals.</li></ol>\n<hr>\n<p>Today, while setting up my development environment, I chose to use <code>uv</code><sup><a href=\"#source-1\">[1]</a></sup> as my Python package and project manager.</p>\n<p>For those of you that do not know what <code>uv</code> is, <strong>uv</strong> is a new package and dependency manager developed by <strong>Astral</strong>.</p>\n<p>It is becoming a popular alternative to pip, virtualenv, and Conda for many Python workflows because of the following reasons:</p>\n<ul><li>It is 10-100x faster than pip.</li><li>Since uv is written in Rust, many operations like creating environments and installing packages are noticeably faster than traditional Python tooling.</li><li>Provides comprehensive project management, with a universal lockfile.</li></ul>\n<h2>Getting Started with uv?</h2>\n<ul><li>Install it using your terminal, </li></ul>\n<blockquote>if using macOS then use this in your terminal,<br><code>curl -LsSf https://astral.sh/uv/install.sh | sh</code></blockquote>\n<blockquote>if you&#039;re using Windows, then,<br><code>powershell -ExecutionPolicy ByPass -c &quot;irm https://astral.sh/uv/install.ps1 | iex&quot;</code></blockquote>\n<ul><li>to create a project, use the following command:</li></ul>\n<pre><code class=\"language-bash\">uv init project_name</code></pre>\n<p>then go to that project using </p>\n<pre><code class=\"language-bash\">cd project_name</code></pre>\n<ul><li>To install a packages, use the command <code>uv add</code> along with the package&#039;s name like this: </li></ul>\n<pre><code class=\"language-bash\">uv add google-genai</code></pre>\n<pre><code class=\"language-bash\">uv lock - this command locks all packages and dependencies with their version number.</code></pre>\n<pre><code class=\"language-bash\">uv sync - This command is used to install those packages and updates the environment</code></pre>\n<pre><code class=\"language-bash\">uv run example.py - this runs the files.</code></pre>\n<p>One can simply use uv with the above commands and the commands I discussed are more than enough to get started. One good thing about uv is also that it separately creates, activates and manages environments.</p>\n<h2>Today&#039;s takeaway</h2>\n<p>I learned how uv simplifies Python development by combining dependency management, virtual environments, and project management into a single tool. It also offers a much faster installation experience compared to traditional workflows.</p>\n<h2>Progress</h2>\n<p>✓ Set up Python ✓ Installed uv ✓ Created first project ✓ Learned dependency management</p>\n<p>Next: → First LLM project</p>\n<blockquote>That&#039;s it for Day 1.<br>Tomorrow I&#039;ll set up my development workflow and start building my first AI project.</blockquote>\n<blockquote>See you tomorrow!</blockquote>\n\n      <footer class=\"sources-section\" id=\"sources\">\n        <h3>Sources</h3>\n        <ol class=\"sources-list\">\n          <li id=\"source-1\"><a href=\"https://docs.astral.sh/uv/\" target=\"_blank\" rel=\"noreferrer\">UV documentations</a></li>\n        </ol>\n      </footer>\n    ",
    "date": "2026-06-29",
    "slug": "ai-engineering-day1",
    "tags": [
      "AI/ML"
    ],
    "cover": "/assets/neural-console.png",
    "title": "AI Engineering",
    "excerpt": "Day 1 of AI Engineering",
    "markdown": "",
    "createdAt": "2026-06-29T19:03:57.535+00:00",
    "published": true,
    "updatedAt": "2026-12-10T10:39:20.169Z",
    "readingTime": "2 min read"
  }
];

export const linkedinPosts = [
  {
    "url": "https://www.linkedin.com/in/connect-to-sam-xyz/",
    "tags": [
      "Generative AI",
      "RAG",
      "AI Zoned"
    ],
    "title": "GenAI Developer Intern at AI Zoned",
    "summary": "Public LinkedIn profile highlight for applied AI and generative systems work at AI Zoned, including RAG, LLM workflows, and backend implementation.",
    "featured": true,
    "embedHtml": "<iframe src=\"https://www.linkedin.com/embed/feed/update/urn:li:share:7462624438782664704\" height=\"1298\" width=\"504\" frameborder=\"0\" allowfullscreen=\"\" title=\"Embedded post\"></iframe>",
    "publishedAt": "2026-05-01"
  },
  {
    "url": "https://www.linkedin.com/in/connect-to-sam-xyz/",
    "tags": [
      "Google Cloud",
      "GenAI",
      "Prompt Engineering"
    ],
    "title": "Google Cloud and GenAI learning trail",
    "summary": "Profile-visible certifications include Google Cloud Computing Foundations, Introduction to Generative AI, and Prompt Engineering.",
    "featured": true,
    "embedHtml": "<iframe src=\"https://www.linkedin.com/embed/feed/update/urn:li:ugcPost:7379187344001851392\" height=\"920\" width=\"504\" frameborder=\"0\" allowfullscreen=\"\" title=\"Embedded post\"></iframe>",
    "publishedAt": "2026-04-20"
  },
  {
    "url": "https://www.linkedin.com/in/connect-to-sam-xyz/",
    "tags": [
      "Technova",
      "Leadership",
      "Community"
    ],
    "title": "Technova and community leadership",
    "summary": "Public profile highlight for Technova leadership, community work, and technical society execution across multiple domains.",
    "featured": true,
    "embedHtml": "<iframe src=\"https://www.linkedin.com/embed/feed/update/urn:li:ugcPost:7449161652526161920\" height=\"1256\" width=\"504\" frameborder=\"0\" allowfullscreen=\"\" title=\"Embedded post\"></iframe>",
    "publishedAt": "2026-03-28"
  }
];

export const siteContentVersion = 4;
