import { Category, TechContent } from '../models/content';

/**
 * Topics that are technically "tech news" but are not why anyone opens a
 * developer feed. Matched against the title only, so an article about, say,
 * database indexing is never dropped for mentioning a funding round in passing.
 */
const DENY_PATTERNS = [
  /\b(celebrit|kardashian|royal family|red carpet)\b/i,
  /\b(election|senate|parliament|congress|impeach|prime minister|president \w+|white house)\b/i,
  /\b(national security|geopolitic|military|sanctions|nato|treaty|immigration|border control)\b/i,
  /\b(arrested|stalk(?:ed|ing)?|murder|assault|indicted|convicted|fraud case|lawsuit filed)\b/i,
  /\b(stock (?:market|price)|share price|earnings call|quarterly (?:results|earnings)|market cap)\b/i,
  /\b(national debt|government debt|inflation|gdp|tariffs?|interest rates?|recession)\b/i,
  /\b(crypto (?:price|crash|rally)|bitcoin (?:price|hits|surge)|memecoin|nft (?:sale|drop))\b/i,
  /\b(porn|nsfw|adult (?:site|content|industry))\b/i,
  /\b(hands-on|unboxing|first impressions|best \w+ deals|review roundup)\b/i,
  /\b(you won't believe|shocking|this one trick|goes viral|slams|destroys|epic fail)\b/i,
  /\b(sports|football|soccer|nba|olympics|world cup)\b/i,
  /\b(recipe|weight loss|horoscope|dating app)\b/i
];

const SOURCE_WEIGHTS: [RegExp, number][] = [
  [/arxiv\.org/i, 14],
  [/\.(?:edu|ac\.uk)$/i, 12],
  [/(?:openai|anthropic|deepmind|research\.google|ai\.meta)\.com/i, 12],
  [/(?:github|gitlab)\.com/i, 8],
  [/(?:rust-lang|python|nodejs|postgresql|sqlite|kernel|golang|typescriptlang)\.org/i, 12],
  [/blog\./i, 6],
  [/(?:medium|substack)\.com/i, -4]
];

const TYPE_WEIGHTS: Record<TechContent['type'], number> = {
  news: 18,
  research: 14,
  fact: 8,
  meme: 4
};

export interface RankingOptions {
  categories: Category[];
  includeMemes: boolean;
  isSeen(id: string): boolean;
}

export function rankAndInterleave(items: TechContent[], options: RankingOptions): TechContent[] {
  const allowed = new Set(options.categories);
  const filtered = items.filter((item) => {
    if (!options.includeMemes && item.type === 'meme') {
      return false;
    }
    if (allowed.size > 0 && !allowed.has(item.category)) {
      return false;
    }
    return !DENY_PATTERNS.some((pattern) => pattern.test(item.title));
  });

  const scored = filtered
    .map((item) => ({ item, score: score(item, options) }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);

  return interleaveCategories(capMemes(scored));
}

function score(item: TechContent, options: RankingOptions): number {
  let value = TYPE_WEIGHTS[item.type];

  if (item.publishedAt) {
    const ageHours = (Date.now() - new Date(item.publishedAt).getTime()) / 3_600_000;
    if (Number.isFinite(ageHours) && ageHours >= 0) {
      // Full credit for the last day, tapering off across a week.
      value += 20 * Math.exp(-ageHours / 72);
    }
  }

  for (const [pattern, weight] of SOURCE_WEIGHTS) {
    if (pattern.test(item.sourceUrl) || pattern.test(item.sourceName)) {
      value += weight;
      break;
    }
  }

  if (options.isSeen(item.id)) {
    value -= 25;
  }

  return value;
}

/**
 * Memes are seasoning. Roughly one in ten keeps the feed human; more than that and
 * it stops being a place to learn something.
 */
function capMemes(items: TechContent[]): TechContent[] {
  const memes = items.filter((item) => item.type === 'meme');
  if (memes.length === 0) {
    return items;
  }
  const allowed = Math.max(1, Math.round((items.length - memes.length) / 10));
  if (memes.length <= allowed) {
    return items;
  }
  const keep = new Set(memes.slice(0, allowed).map((item) => item.id));
  return items.filter((item) => item.type !== 'meme' || keep.has(item.id));
}

/**
 * Reorders a ranked list so consecutive cards rarely share a category, which keeps
 * a long scroll varied without discarding the ranking.
 */
function interleaveCategories(items: TechContent[]): TechContent[] {
  const buckets = new Map<Category, TechContent[]>();
  for (const item of items) {
    const bucket = buckets.get(item.category);
    if (bucket) {
      bucket.push(item);
    } else {
      buckets.set(item.category, [item]);
    }
  }

  const result: TechContent[] = [];
  let previous: Category | undefined;

  while (result.length < items.length) {
    let picked: Category | undefined;
    let largest = 0;

    for (const [category, bucket] of buckets) {
      if (bucket.length === 0 || category === previous) {
        continue;
      }
      if (bucket.length > largest) {
        largest = bucket.length;
        picked = category;
      }
    }

    if (!picked) {
      // Only the previous category has items left; emit them rather than stall.
      for (const [category, bucket] of buckets) {
        if (bucket.length > 0) {
          picked = category;
          break;
        }
      }
    }
    if (!picked) {
      break;
    }

    const next = buckets.get(picked)?.shift();
    if (next) {
      result.push(next);
      previous = picked;
    }
  }

  return result;
}
