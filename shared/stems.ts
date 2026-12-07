/**
 * Patterns of how a question is worded (briefs 04 and 05), shared by the quiz checks and the final-assessment checks:
 * a stem that points at where something was taught, and words that make one option sound careful and balanced.
 */
/** A stem that points at where something was taught, or at an author: the question must stand alone (brief 04 §3.3). */
export const REF_RE = /\b(?:berdasarkan|menurut|sesuai|merujuk pada|mengacu pada|seperti (?:di|dalam|pada)) (?:video|bacaan|reading|modul|aplikasi|materi|app|simulasi|glosarium|glossary)\b|\b(?:dalam|pada|di|dari) (?:video|bacaan|reading|modul|materi) (?:tadi|ini|itu|tersebut|minggu|pekan)\b|\b(?:based on|according to|as (?:shown )?in|in|from) the (?:video|reading|module|app|lecture|material)\b|\bdkk\.|\bet al\.|\b(?:berjudul|bertajuk|titled|entitled)\b/i;
export const REF_RE_CASE = /\([A-Z][\p{L}-]+(?: (?:dan|&|and) [A-Z][\p{L}-]+)?,? \d{4}\)/u;
/** Words that make an option sound careful and balanced: when only the right answer has them, it stands out. */
export const HEDGE = /\b(tergantung|bergantung|sebaiknya|mempertimbangkan|pertimbangan|namun|akan tetapi|meskipun|walaupun|umumnya|pada umumnya|dalam beberapa kasus|bisa jadi|cenderung|tidak selalu|belum tentu|sebagian besar|it depends|depends on|should consider|however|although|generally|in some cases|may or may not|tends? to|not always|in most cases)\b/i;

/** True when the text points at a video, reading, app or author instead of standing alone. */
export const pointsAtSource = (text: string) => REF_RE.test(text) || REF_RE_CASE.test(text);
