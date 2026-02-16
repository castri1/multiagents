export default function fuzzyMatch(query, text) {
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  let qi = 0;
  let score = 0;
  let lastMatchIdx = -1;
  for (let i = 0; i < lower.length && qi < q.length; i++) {
    if (lower[i] === q[qi]) {
      score += (lastMatchIdx === i - 1) ? 10 : 1;
      if (i === 0 || text[i - 1] === ' ' || text[i - 1] === '/') score += 5;
      lastMatchIdx = i;
      qi++;
    }
  }
  return qi === q.length ? score : 0;
}
