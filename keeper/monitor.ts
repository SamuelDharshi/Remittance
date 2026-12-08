// Keeper: monitor (PRD §15). READ-ONLY: signs nothing, sends nothing, writes no files, needs no secret key.
//   npm run keeper:monitor              → print alerts
//   npm run keeper:monitor -- --json    → machine-readable
// Exit code: 0 = no alerts, 1 = alerts, 2 = the check itself failed. Wire the exit code into whatever runs your cron;
// this script does not send email, Telegram or any other message itself.
// Thresholds: MONITOR_MIN_SOL overrides the keeper balance floor.
import "dotenv/config";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { assertDevnet } from "@/config";
import { CORRIDORS } from "@/config/corridors";
import { readBook } from "@/lib/exposure";
import { loadFlights } from "@/lib/flights";
import { checkAlerts } from "@/lib/monitor";
import { newConnection } from "@/lib/pmamm";
import { loadProducts, loadResolutionLog } from "@/lib/products";
import { simPayer } from "@/lib/server";

assertDevnet();

async function main() {
  const connection = newConnection();
  const keeper = simPayer(); // the keeper's PUBLIC key (KEEPER_PUBKEY or data/keeper.json)
  const products = loadProducts();
  const nowTs = Math.floor(Date.now() / 1000);
  const warn = (what: string) => (e: Error) => (console.error(`${what}: ${e.message}`), null);
  const book = await readBook(connection, products, keeper, nowTs, loadFlights()).catch(warn("could not read exposure"));
  const lamports = await connection.getBalance(keeper).catch(warn("could not read keeper balance"));
  const minSol = Number(process.env.MONITOR_MIN_SOL);
  const alerts = checkAlerts({
    corridors: CORRIDORS, products, log: loadResolutionLog(), book, nowTs,
    keeperSol: lamports === null ? null : lamports / LAMPORTS_PER_SOL,
    thresholds: minSol > 0 ? { minKeeperSol: minSol } : undefined,
  });
  if (process.argv.includes("--json")) console.log(JSON.stringify({ at: nowTs, alerts }, null, 2));
  else {
    console.log(`checked ${products.length} product(s) at ${new Date(nowTs * 1000).toISOString()}: ${alerts.length} alert(s)`);
    for (const a of alerts) console.log(`  [${a.severity}] ${a.code} ${a.subject}: ${a.message}`);
  }
  process.exitCode = alerts.length ? 1 : 0;
}
main().catch((e) => (console.error(e), (process.exitCode = 2)));
