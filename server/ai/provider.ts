export type ClassifyResult = {
  type: "EVENT_PLANNER" | "VENUE" | "OTHER";
  confidence: number;
  rationale: string;
  provider: string;
};

export interface AIProvider {
  classify(input: {
    name: string;
    description?: string | null;
    services?: string[];
  }): Promise<ClassifyResult>;
  summarize(org: Record<string, unknown>): Promise<string>;
  explainDuplicate(reasons: string[], confidence: number): Promise<string>;
  parseSearch(
    query: string,
  ): Promise<Record<string, string | boolean | undefined>>;
  qualityInsight(stats: Record<string, number>): Promise<string[]>;
}

const PLANNER = /(planner|planning|event design|occasions|protocol)/i;
const VENUE =
  /(venue|ballroom|loft|estate|hotel|warehouse|rooftop|conservatory|hall\b|courtyard)/i;

export class DeterministicProvider implements AIProvider {
  name = "deterministic";

  async classify(input: {
    name: string;
    description?: string | null;
    services?: string[];
  }) {
    const blob = `${input.name} ${input.description || ""} ${(input.services || []).join(" ")}`;
    const v = VENUE.test(blob);
    const p = PLANNER.test(blob);
    if (v && !p)
      return {
        type: "VENUE" as const,
        confidence: 0.86,
        rationale: "Venue lexicon in name/description",
        provider: this.name,
      };
    if (p && !v)
      return {
        type: "EVENT_PLANNER" as const,
        confidence: 0.86,
        rationale: "Planner lexicon in name/description",
        provider: this.name,
      };
    if (v && p)
      return {
        type: "OTHER" as const,
        confidence: 0.4,
        rationale: "Mixed venue and planner language",
        provider: this.name,
      };
    return {
      type: "OTHER" as const,
      confidence: 0.35,
      rationale: "Insufficient lexical signal",
      provider: this.name,
    };
  }

  async summarize(org: Record<string, unknown>) {
    const type =
      org.type === "VENUE"
        ? "venue"
        : org.type === "EVENT_PLANNER"
          ? "event planning studio"
          : "organization";
    const loc = [org.city, org.state].filter(Boolean).join(", ");
    const bits = [
      `${org.business_name} is a ${type}${loc ? ` in ${loc}` : ""}.`,
      org.services ? `Focus: ${org.services}.` : "",
      org.website ? "Public website is listed." : "No website on file.",
      org.email
        ? "A public business email is available."
        : "No public business email on file.",
    ];
    return bits.filter(Boolean).join(" ");
  }

  async explainDuplicate(reasons: string[], confidence: number) {
    return `These two records are likely duplicates (${Math.round(confidence * 100)}% confidence) because ${reasons.join("; ").toLowerCase()}.`;
  }

  async parseSearch(query: string) {
    return parseSearchDeterministic(query);
  }

  async qualityInsight(stats: Record<string, number>) {
    const lines: string[] = [];
    if (stats.missingWebsite)
      lines.push(
        `${stats.missingWebsite} records are missing websites — outreach will bounce without a digital presence.`,
      );
    if (stats.missingEmail)
      lines.push(
        `${stats.missingEmail} records lack a public business email; phone or form-only workflows.`,
      );
    if (stats.dupes)
      lines.push(`${stats.dupes} duplicate pairs need review before CRM sync.`);
    if (stats.newWeek)
      lines.push(`${stats.newWeek} organizations first seen this week.`);
    if (!lines.length)
      lines.push("Dataset looks complete on core contact fields.");
    return lines;
  }
}

export function parseSearchDeterministic(query: string) {
  const q = query.toLowerCase();
  const out: Record<string, string | boolean | undefined> = { q: query };
  if (/venue/.test(q)) out.type = "VENUE";
  if (/planner|planning/.test(q)) out.type = "EVENT_PLANNER";
  if (/wedding/.test(q)) out.category = "Wedding";
  if (/luxury/.test(q))
    out.category = out.category ? `${out.category}` : "Luxury";
  if (/corporate|gala/.test(q))
    out.category = /gala/.test(q) ? "Gala" : "Corporate";
  if (/email/.test(q)) out.hasEmail = true;
  if (/website/.test(q)) out.hasWebsite = true;
  const cities = [
    "new york",
    "miami",
    "chicago",
    "los angeles",
    "austin",
    "seattle",
    "boston",
    "denver",
    "dallas",
    "nashville",
    "atlanta",
    "san francisco",
    "portland",
    "napa",
    "brooklyn",
    "washington",
    "houston",
    "philadelphia",
    "charlotte",
    "san diego",
  ];
  for (const c of cities) {
    if (q.includes(c)) {
      out.city = c.replace(/\b\w/g, (m) => m.toUpperCase());
      if (c === "new york") out.city = "New York";
      if (c === "los angeles") out.city = "Los Angeles";
      if (c === "san francisco") out.city = "San Francisco";
      if (c === "san diego") out.city = "San Diego";
    }
  }
  return out;
}

export class MockLLMProvider extends DeterministicProvider {
  name = "mock_llm";

  async summarize(org: Record<string, unknown>) {
    const base = await super.summarize(org);
    return `${base} Quality is operator-scored from public fields only — missing values were not inferred.`;
  }

  async explainDuplicate(reasons: string[], confidence: number) {
    const lead =
      confidence >= 0.95
        ? "High-confidence match."
        : "Worth a human look before merging.";
    return `${lead} ${await super.explainDuplicate(reasons, confidence)}`;
  }
}

export class OpenAIProvider extends MockLLMProvider {
  name = "openai";
  private key: string;

  constructor(key: string) {
    super();
    this.key = key;
  }

  private async chat(prompt: string, fallback: string) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.2,
          messages: [
            {
              role: "system",
              content:
                "You help event-industry data operators. Never invent contact details. Be concise.",
            },
            { role: "user", content: prompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`openai ${res.status}`);
      const json = (await res.json()) as {
        choices: { message: { content: string } }[];
      };
      return json.choices[0]?.message?.content?.trim() || fallback;
    } catch {
      return fallback;
    }
  }

  async summarize(org: Record<string, unknown>) {
    const fallback = await super.summarize(org);
    return this.chat(
      `Write 2 sentences about this public listing. Do not add facts. ${JSON.stringify(
        {
          name: org.business_name,
          type: org.type,
          city: org.city,
          services: org.services,
          hasWebsite: Boolean(org.website),
          hasEmail: Boolean(org.email),
          description: org.description,
        },
      )}`,
      fallback,
    );
  }
}

export function getAI(): AIProvider {
  const key = process.env.OPENAI_API_KEY;
  if (key) return new OpenAIProvider(key);
  return new MockLLMProvider();
}
