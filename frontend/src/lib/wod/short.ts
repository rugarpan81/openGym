// "Dumbbell Hang Power Clean" as a box writes it, "DB Hang Power Clean": for the clock, on the phone and the wrist, where
// a name has one line. Only what a box really writes, in English and in Spanish; the rest stays as it is.
const WORDS: [RegExp, string][] = [
  [/\bbar muscle[ -]?ups?\b|\bmuscle[ -]?ups? (en barra|on (the )?bar)\b( \(BMU\))?/gi, 'BMU'],
  [/\bring muscle[ -]?ups?\b|\bmuscle[ -]?ups? (en anillas|on (the )?rings)\b/gi, 'RMU'],
  [/\b(toes?|pies)[ -](to|a la)[ -](bar|barra)\b/gi, 'T2B'],
  [/\bchest[ -]to[ -]bar( pull[ -]?ups?)?\b/gi, 'C2B'],
  [/\bknees?[ -]to[ -]elbows?\b/gi, 'K2E'],
  [/\b(wall )?hand[ -]?stand push[ -]?ups?\b|\bflexiones en pino\b/gi, 'HSPU'],
  [/\bhand[ -]?stand walk(ing)?\b/gi, 'HSW'],
  [/\bdouble[ -]unders?\b|\bdobles de comba\b/gi, 'DU'],
  [/\bsingle[ -]unders?\b/gi, 'SU'],
  [/\bshoulders?[ -]to[ -]over ?head\b/gi, 'S2OH'],
  [/\bground[ -]to[ -]over ?head\b/gi, 'G2OH'],
  [/\bsumo dead ?lift high[ -]pulls?\b/gi, 'SDHP'],
  [/\bromanian dead ?lifts?\b/gi, 'RDL'],
  [/\bclean (and|&) jerks?\b/gi, 'C&J'],
  [/\bover ?head squats?\b/gi, 'OHS'],
  [/\bover ?head\b/gi, 'OH'],
  [/\b(con )?(una |dos )?(dumbbells?|mancuernas?)\b/gi, 'DB'],
  [/\b(con )?(una |dos )?(kettlebells?|pesas? rusas?)\b/gi, 'KB'],
  [/\b(con )?medicine[ -]balls?\b|\b(con )?bal[oó]n medicinal\b/gi, 'MB'],
  [/\bbarbell\b|\bcon barra\b/gi, 'BB'],
  [/\bwall[ -]?balls?\b/gi, 'WB'],
]
export const shortName = (name: string): string => WORDS.reduce((s, [re, to]) => s.replace(re, to), name)
