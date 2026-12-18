export interface SkillDef {
  canonical: string;
  aliases: string[];
  category:
    | "language"
    | "frontend"
    | "backend"
    | "data"
    | "cloud"
    | "ai"
    | "mobile"
    | "product";
}

export const SKILL_TAXONOMY: SkillDef[] = [
  // Languages
  { canonical: "TypeScript", aliases: ["typescript", "ts"], category: "language" },
  { canonical: "JavaScript", aliases: ["javascript", "js", "es6", "ecmascript"], category: "language" },
  { canonical: "Python", aliases: ["python", "python3"], category: "language" },
  { canonical: "Go", aliases: ["golang", "go programming", "go language"], category: "language" },
  { canonical: "Rust", aliases: ["rust", "rustlang"], category: "language" },
  { canonical: "Java", aliases: ["java", "jdk", "jvm"], category: "language" },
  { canonical: "C++", aliases: ["c++", "cpp"], category: "language" },
  { canonical: "C#", aliases: ["c#", "csharp", ".net", "dotnet"], category: "language" },
  { canonical: "SQL", aliases: ["sql", "t-sql", "pl/sql"], category: "language" },
  { canonical: "Ruby", aliases: ["ruby", "ruby on rails", "rails"], category: "language" },
  { canonical: "PHP", aliases: ["php", "laravel"], category: "language" },
  { canonical: "Swift", aliases: ["swift", "swiftui"], category: "mobile" },
  { canonical: "Kotlin", aliases: ["kotlin", "jetpack compose"], category: "mobile" },

  // Frontend
  { canonical: "React", aliases: ["react", "reactjs", "react.js"], category: "frontend" },
  { canonical: "Next.js", aliases: ["next.js", "nextjs"], category: "frontend" },
  { canonical: "Vue", aliases: ["vue", "vuejs", "vue.js", "nuxt"], category: "frontend" },
  { canonical: "Angular", aliases: ["angular", "angularjs"], category: "frontend" },
  { canonical: "Tailwind CSS", aliases: ["tailwind", "tailwindcss", "tailwind css"], category: "frontend" },
  { canonical: "HTML/CSS", aliases: ["html", "html5", "css", "css3", "sass", "scss"], category: "frontend" },
  { canonical: "Redux", aliases: ["redux", "zustand", "jotai"], category: "frontend" },
  { canonical: "Webpack/Vite", aliases: ["webpack", "vite", "turbopack", "rollup"], category: "frontend" },

  // Backend
  { canonical: "Node.js", aliases: ["node.js", "nodejs", "express", "expressjs", "fastify", "nestjs"], category: "backend" },
  { canonical: "GraphQL", aliases: ["graphql", "apollo"], category: "backend" },
  { canonical: "REST APIs", aliases: ["rest api", "rest apis", "restful", "openapi", "swagger"], category: "backend" },
  { canonical: "gRPC", aliases: ["grpc", "protobuf", "protocol buffers"], category: "backend" },
  { canonical: "Microservices", aliases: ["microservices", "distributed systems", "event-driven"], category: "backend" },
  { canonical: "Django", aliases: ["django", "drf"], category: "backend" },
  { canonical: "FastAPI", aliases: ["fastapi", "flask"], category: "backend" },
  { canonical: "Spring Boot", aliases: ["spring boot", "spring framework"], category: "backend" },

  // Data & Storage
  { canonical: "PostgreSQL", aliases: ["postgresql", "postgres", "psql"], category: "data" },
  { canonical: "MySQL", aliases: ["mysql", "mariadb"], category: "data" },
  { canonical: "MongoDB", aliases: ["mongodb", "mongo", "mongoose"], category: "data" },
  { canonical: "Redis", aliases: ["redis", "elasticache"], category: "data" },
  { canonical: "Kafka", aliases: ["kafka", "apache kafka", "rabbitmq", "sqs"], category: "data" },
  { canonical: "Spark", aliases: ["apache spark", "pyspark", "databricks"], category: "data" },
  { canonical: "Snowflake", aliases: ["snowflake", "bigquery", "redshift", "dbt"], category: "data" },
  { canonical: "Elasticsearch", aliases: ["elasticsearch", "opensearch", "algolia"], category: "data" },
  { canonical: "SQLite", aliases: ["sqlite"], category: "data" },
  { canonical: "Prisma/ORM", aliases: ["prisma", "drizzle", "typeorm", "sqlalchemy"], category: "data" },

  // Cloud & DevOps
  { canonical: "AWS", aliases: ["aws", "amazon web services", "ec2", "s3", "lambda", "ecs", "eks"], category: "cloud" },
  { canonical: "GCP", aliases: ["gcp", "google cloud", "cloud run", "gke"], category: "cloud" },
  { canonical: "Azure", aliases: ["azure", "microsoft azure"], category: "cloud" },
  { canonical: "Docker", aliases: ["docker", "containerization", "containers"], category: "cloud" },
  { canonical: "Kubernetes", aliases: ["kubernetes", "k8s", "helm"], category: "cloud" },
  { canonical: "Terraform", aliases: ["terraform", "iac", "pulumi", "cloudformation"], category: "cloud" },
  { canonical: "CI/CD", aliases: ["ci/cd", "github actions", "gitlab ci", "jenkins", "circleci"], category: "cloud" },
  { canonical: "Cloudflare", aliases: ["cloudflare", "cloudflare workers", "wrangler"], category: "cloud" },
  { canonical: "Linux", aliases: ["linux", "ubuntu", "bash", "shell scripting"], category: "cloud" },
  { canonical: "Observability", aliases: ["datadog", "prometheus", "grafana", "opentelemetry", "sentry"], category: "cloud" },

  // AI / ML
  { canonical: "LLMs", aliases: ["llm", "llms", "large language model", "large language models", "openai", "anthropic", "gemini", "claude"], category: "ai" },
  { canonical: "RAG / Agents", aliases: ["rag", "retrieval augmented generation", "langchain", "langgraph", "llamaindex", "ai agents", "mcp"], category: "ai" },
  { canonical: "PyTorch", aliases: ["pytorch", "torch"], category: "ai" },
  { canonical: "TensorFlow", aliases: ["tensorflow", "keras"], category: "ai" },
  { canonical: "Machine Learning", aliases: ["machine learning", "deep learning", "nlp", "computer vision", "scikit-learn", "xgboost"], category: "ai" },
  { canonical: "Vector DBs", aliases: ["pinecone", "pgvector", "qdrant", "weaviate", "chroma"], category: "ai" },

  // Mobile
  { canonical: "React Native", aliases: ["react native", "expo"], category: "mobile" },
  { canonical: "Flutter", aliases: ["flutter", "dart"], category: "mobile" },
  { canonical: "iOS", aliases: ["ios", "xcode", "uikit"], category: "mobile" },
  { canonical: "Android", aliases: ["android", "android sdk"], category: "mobile" },

  // Testing & Product
  { canonical: "Testing", aliases: ["jest", "vitest", "playwright", "cypress", "pytest", "unit testing", "e2e"], category: "product" },
  { canonical: "Git", aliases: ["git", "github", "gitlab"], category: "product" },
  { canonical: "System Design", aliases: ["system design", "architecture", "scalability", "high availability"], category: "product" },
  { canonical: "Security", aliases: ["oauth", "oauth2", "jwt", "sso", "rbac", "owasp"], category: "product" },
  { canonical: "Stripe / Payments", aliases: ["stripe", "payments", "billing"], category: "product" },
  { canonical: "Figma", aliases: ["figma", "design systems", "ui/ux"], category: "product" },
  { canonical: "Product Management", aliases: ["product management", "roadmap", "a/b testing", "agile", "scrum"], category: "product" },
];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function extractSkillsFromText(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];

  for (const skill of SKILL_TAXONOMY) {
    let matched = false;
    for (const alias of skill.aliases) {
      const escaped = escapeRegex(alias);
      // Use non-alphanumeric boundaries so C++, C#, .NET, Node.js, and short tags match safely
      const pattern = new RegExp(`(^|[^a-z0-9_+.#])${escaped}(?=$|[^a-z0-9_+.#])`, "i");
      if (pattern.test(lower)) {
        matched = true;
        break;
      }
    }
    if (matched) {
      found.push(skill.canonical);
    }
  }

  return found;
}

export const ROLE_TEMPLATES: Array<{ label: string; keywords: string[] }> = [
  {
    label: "Full-Stack Engineer",
    keywords: ["full stack", "full-stack", "fullstack", "react", "next.js", "node.js", "typescript"],
  },
  {
    label: "Frontend Engineer",
    keywords: ["frontend", "front-end", "react", "next.js", "vue", "angular", "tailwind", "ui engineer"],
  },
  {
    label: "Backend Engineer",
    keywords: ["backend", "back-end", "api", "microservices", "postgresql", "node.js", "python", "go", "java"],
  },
  {
    label: "AI / ML Engineer",
    keywords: ["ai engineer", "machine learning", "ml engineer", "llm", "rag", "pytorch", "tensorflow", "nlp"],
  },
  {
    label: "Software Engineer",
    keywords: ["software engineer", "software developer", "swe", "developer"],
  },
  {
    label: "DevOps / Platform Engineer",
    keywords: ["devops", "platform engineer", "sre", "site reliability", "kubernetes", "terraform", "aws"],
  },
  {
    label: "Data Engineer",
    keywords: ["data engineer", "etl", "spark", "airflow", "snowflake", "dbt", "pipeline"],
  },
  {
    label: "Mobile Engineer",
    keywords: ["mobile", "ios", "android", "react native", "flutter", "swift", "kotlin"],
  },
  {
    label: "Product Manager",
    keywords: ["product manager", "product lead", "product owner", "roadmap"],
  },
  {
    label: "Product Designer",
    keywords: ["product designer", "ux designer", "ui/ux", "figma"],
  },
];
