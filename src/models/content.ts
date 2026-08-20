export const CATEGORIES = [
  'ai',
  'programming',
  'software-engineering',
  'web',
  'open-source',
  'cloud',
  'databases',
  'security',
  'devtools',
  'computer-science',
  'research',
  'industry',
  'fun'
] as const;

export type Category = (typeof CATEGORIES)[number];

export type ContentType = 'news' | 'fact' | 'research' | 'meme';

export interface TechContent {
  id: string;
  type: ContentType;
  category: Category;
  title: string;
  summary: string;
  whyItMatters?: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt?: string;
  /**
   * Internal hint, never shown. Set when the summary is only a placeholder because
   * the upstream API carries no article text, so the card can be filled in on view.
   */
  needsEnrichment?: boolean;
}

const CATEGORY_SET = new Set<string>(CATEGORIES);

export function isCategory(value: string): value is Category {
  return CATEGORY_SET.has(value);
}

export const CATEGORY_LABELS: Record<Category, string> = {
  ai: 'AI',
  programming: 'Programming',
  'software-engineering': 'Software Engineering',
  web: 'Web Development',
  'open-source': 'Open Source',
  cloud: 'Cloud',
  databases: 'Databases',
  security: 'Cybersecurity',
  devtools: 'Developer Tools',
  'computer-science': 'Computer Science',
  research: 'Research',
  industry: 'Tech Industry',
  fun: 'Dev Culture'
};

/**
 * Keyword buckets used to place third-party items into a category. Ordered by
 * specificity: the first bucket with a hit wins.
 */
const CATEGORY_KEYWORDS: [Category, string[]][] = [
  [
    'ai',
    [' ai ', ' ai-', ' ai,', 'llm', 'gpt', 'openai', 'anthropic', 'claude', 'gemini', 'llama', 'mistral', 'deepseek', 'transformer', 'neural', 'machine learning', 'deep learning', 'diffusion', 'fine-tun', 'finetun', 'embedding', 'tokeniz', 'quantiz', 'gguf', 'agentic', 'chatbot', 'copilot', 'inference', 'reinforcement learning', 'artificial intelligence', 'model weights', 'on-device', 'gpu cluster', 'prompt']
  ],
  [
    'security',
    ['cve-', 'vulnerab', 'exploit', 'malware', 'ransomware', 'phishing', 'data breach', 'backdoor', 'cybersecurity', 'security flaw', 'security patch', 'security update', 'infosec', 'appsec', 'cryptograph', 'encryption', 'zero-day', 'zero day', 'authentication', 'oauth', 'sandbox escape', 'privilege escalation', 'supply chain attack', 'password', 'sandboxing']
  ],
  [
    'databases',
    ['postgres', 'sqlite', 'mysql', 'mariadb', 'database', 'sql', 'duckdb', 'redis', 'mongodb', 'clickhouse', 'cassandra', 'query plan', 'b-tree', 'transaction isolation', 'acid', 'olap', 'oltp', 'data warehouse']
  ],
  [
    'web',
    ['browser', 'chrome', 'firefox', 'safari', 'webkit', 'css', 'html', 'dom ', 'react', 'vue', 'svelte', 'angular', 'next.js', 'tailwind', 'webassembly', 'wasm', 'http/', 'http2', 'http3', 'frontend', 'front-end', 'web app', 'website', 'web standard', 'service worker', 'websocket', 'accessibility']
  ],
  [
    'cloud',
    ['aws', 'amazon web services', 'azure', ' gcp', 'google cloud', 'kubernetes', 'k8s', 'docker', 'container', 'serverless', 'cloudflare', 'terraform', 'devops', 'observability', 'sre ', 'load balanc', 'data center', 'datacenter', 'edge comput', 'infrastructure', 'deployment', 'self-host']
  ],
  [
    'devtools',
    ['vs code', 'vscode', 'neovim', 'emacs', 'jetbrains', 'text editor', 'debugger', ' ide ', 'cli tool', 'command line', 'terminal', 'shell script', 'git ', 'github', 'gitlab', 'build system', 'bazel', 'linter', 'formatter', 'package manager', 'npm', 'cargo', 'ci/cd', 'developer tool', 'debugging']
  ],
  [
    'programming',
    ['rust', 'golang', ' go ', 'python', 'typescript', 'javascript', 'java ', 'c++', 'clang', 'zig', 'haskell', 'ocaml', 'erlang', 'elixir', 'ruby', 'php', 'swift', 'kotlin', 'lisp', 'programming language', 'compiler', 'interpreter', 'runtime', 'garbage collect', 'type system', 'async', 'concurrency', 'memory safety', 'parser']
  ],
  [
    'open-source',
    ['open source', 'open-source', 'foss', 'gpl', 'mit license', 'apache license', 'maintainer', 'contributor', 'fork of', 'released under', 'free software']
  ],
  [
    'computer-science',
    ['algorithm', 'complexity', 'proof', 'theorem', 'data structure', 'distributed system', 'consensus', 'lambda calculus', 'formal verification', 'turing', 'np-hard', 'graph theory', 'compression', 'floating point', 'bit manipulation', 'quantum comput']
  ],
  [
    'software-engineering',
    ['architecture', 'testing', 'unit test', 'refactor', 'code review', 'technical debt', 'microservice', 'monolith', 'scaling', 'api design', 'postmortem', 'incident', 'legacy code', 'engineering team', 'code quality', 'migration']
  ],
  [
    'industry',
    ['funding round', 'series a', 'series b', 'startup', 'acquisition', 'acquires', 'acquired', 'ipo', 'layoff', 'raises $', 'valuation', 'antitrust', 'open weights', 'launches api', 'developer platform', 'pricing change', 'shuts down']
  ]
];

/** Hosts that are technical by definition, used when the title alone is not conclusive. */
const HOST_HINTS: [RegExp, Category][] = [
  [/arxiv\.org|nature\.com|science\.org|acm\.org|ieee\.org|\.edu$|\.ac\.uk$|distill\.pub/i, 'research'],
  [/github\.com|gitlab\.com|codeberg\.org|sourceforge\.net|gnu\.org|apache\.org|fsf\.org/i, 'open-source'],
  [
    /openai\.com|anthropic\.com|deepmind\.|huggingface\.co|ai\.meta\.|unsloth\.ai|mistral\.ai|ollama\./i,
    'ai'
  ],
  [
    /rust-lang\.org|python\.org|golang\.org|go\.dev|typescriptlang\.org|nodejs\.org|deno\.com|bun\.(?:sh|com)|ziglang\.org|ruby-lang\.org|php\.net|swift\.org|kotlinlang\.org/i,
    'programming'
  ],
  [
    /postgresql\.org|sqlite\.org|mysql\.com|mariadb\.|mongodb\.com|redis\.io|duckdb\.org|clickhouse\.com/i,
    'databases'
  ],
  [
    /kernel\.org|lwn\.net|phoronix\.|x\.org|freedesktop\.org|gnome\.org|kde\.org|openbsd\.org|freebsd\.org|debian\.org|archlinux\./i,
    'open-source'
  ],
  [
    /developer\.mozilla\.org|web\.dev|chromium\.org|webkit\.org|w3\.org|whatwg\.org|caniuse\./i,
    'web'
  ],
  [
    /docker\.com|kubernetes\.io|aws\.amazon\.com|cloud\.google\.com|azure\.microsoft\.com|cloudflare\.com|hashicorp\.com|fly\.io|vercel\.com|netlify\.com/i,
    'cloud'
  ],
  [
    /rfc-editor\.org|ietf\.org|npmjs\.com|pypi\.org|crates\.io|stackoverflow\.com|jetbrains\.com|code\.visualstudio\.com|sourcegraph\./i,
    'devtools'
  ],
  [
    /grapheneos\.|wireguard\.com|openssl\.org|torproject\.org|krebsonsecurity\.|nvd\.nist\.gov|cisa\.gov/i,
    'security'
  ],
  [/lwn\.net|acm\.org|computer\.org|usenix\.org|sigplan\./i, 'computer-science']
];

/**
 * General news outlets publish plenty of technology coverage, but also plenty of
 * politics, finance and gadget reviews. They are deliberately absent from HOST_HINTS
 * so their stories only reach the feed when the headline itself is technical.
 */

/** "Bun 1.4", "Xwayland 26.1.0 rc1", "Postgres 18.2" and friends are software releases. */
const RELEASE_PATTERN = /^[\w.@/+-]+(?:\s+[\w.@/+-]+){0,3}\s+v?\d+\.\d+(?:\.\d+)?(?:[\s-]?(?:rc|beta|alpha)\d*)?\s*$/i;

/**
 * Returns the best category for third-party content, or undefined when nothing marks
 * it as developer-relevant. Callers should drop undefined rather than guessing:
 * aggregators carry plenty of good writing that simply is not what this feed is for.
 */
export function inferCategory(title: string, host: string): Category | undefined {
  const haystack = ` ${title.toLowerCase()} `;
  for (const [category, keywords] of CATEGORY_KEYWORDS) {
    if (keywords.some((keyword) => haystack.includes(keyword))) {
      return category;
    }
  }
  for (const [pattern, category] of HOST_HINTS) {
    if (pattern.test(host)) {
      return category;
    }
  }
  if (RELEASE_PATTERN.test(title.trim())) {
    return 'devtools';
  }
  return undefined;
}
