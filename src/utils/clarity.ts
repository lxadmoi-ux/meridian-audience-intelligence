export interface ProseClarityReport {
  words: number;
  sentences: number;
  avgWordsPerSentence: number;
  readabilityLabel: 'Empty' | 'Crisp & scannable' | 'Balanced' | 'Dense — consider shorter sentences';
}

export function analyzeProseClarity(text: string): ProseClarityReport {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      words: 0,
      sentences: 0,
      avgWordsPerSentence: 0,
      readabilityLabel: 'Empty',
    };
  }

  const words = trimmed.split(/\s+/).filter(Boolean).length;
  const sentences = Math.max(
    1,
    trimmed
      .split(/[.!?]+/)
      .map((s) => s.trim())
      .filter(Boolean).length
  );
  const avg = Number((words / sentences).toFixed(1));

  let readabilityLabel: ProseClarityReport['readabilityLabel'] = 'Crisp & scannable';
  if (avg > 22) {
    readabilityLabel = 'Dense — consider shorter sentences';
  } else if (avg > 15) {
    readabilityLabel = 'Balanced';
  }

  return {
    words,
    sentences,
    avgWordsPerSentence: avg,
    readabilityLabel,
  };
}
