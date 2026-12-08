export const money = (n: number, dp = 2): string => `$${n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
export const pct = (f: number, dp = 2): string => `${(f * 100).toFixed(dp)}%`;
export const inQuote = (c: { quoteSymbol: string; locale: string }, n: number, dp = 0): string => `${c.quoteSymbol}${n.toLocaleString(c.locale, { maximumFractionDigits: dp, minimumFractionDigits: dp })}`;
export const solscanTx = (sig: string) => `https://solscan.io/tx/${sig}?cluster=devnet`;
export const solscanAcct = (a: string) => `https://solscan.io/account/${a}?cluster=devnet`;
