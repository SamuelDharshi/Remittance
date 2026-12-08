// Scheduled central-bank decisions (PRD §9.5): quoting pauses when one falls inside the tenor being sold.
// Unix seconds. EMPTY ON PURPOSE: add real dates from each bank's published calendar — never guess them.
export const CENTRAL_BANK_EVENTS: Record<string /* corridorId */, number[]> = {};
