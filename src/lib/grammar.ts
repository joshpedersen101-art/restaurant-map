/**
 * Free grammar & spelling fixes using LanguageTool's public service (no account or key).
 * Limits: about 20 checks a minute and 20 KB of text, far more than notes need.
 * The note's text is sent to languagetool.org to be checked.
 */
export interface GrammarChange {
  from: string;
  to: string;
  why: string;
}

interface LTMatch {
  offset: number;
  length: number;
  message: string;
  replacements: { value: string }[];
  rule: { issueType?: string; category?: { id?: string } };
}

export async function fixGrammar(text: string, keepWords: string[] = []): Promise<{ fixed: string; changes: GrammarChange[] }> {
  const body = new URLSearchParams({ text, language: 'auto', preferredVariants: 'en-US' });
  const res = await fetch('https://api.languagetool.org/v2/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body,
  });
  if (res.status === 429) throw new Error('Too many checks in a row. Wait a minute and try again.');
  if (!res.ok) throw new Error('The grammar checker is unavailable right now.');
  const data = (await res.json()) as { matches: LTMatch[] };

  // Don't "correct" restaurant names, dish names, or other capitalized names.
  const keep = new Set(keepWords.flatMap((w) => w.toLowerCase().split(/\s+/)).filter(Boolean));
  const usable = data.matches.filter((m) => {
    if (!m.replacements.length) return false;
    const word = text.slice(m.offset, m.offset + m.length);
    if (keep.has(word.toLowerCase())) return false;
    if (m.rule.issueType === 'misspelling' && /^[A-Z]/.test(word) && m.offset > 0 && !/[.!?]\s*$/.test(text.slice(0, m.offset))) return false;
    return true;
  });

  // Apply from the end so earlier offsets stay correct.
  let fixed = text;
  const changes: GrammarChange[] = [];
  for (const m of [...usable].sort((a, b) => b.offset - a.offset)) {
    const from = fixed.slice(m.offset, m.offset + m.length);
    const to = m.replacements[0].value;
    if (from === to) continue;
    fixed = fixed.slice(0, m.offset) + to + fixed.slice(m.offset + m.length);
    changes.unshift({ from, to, why: m.message });
  }
  return { fixed, changes };
}
