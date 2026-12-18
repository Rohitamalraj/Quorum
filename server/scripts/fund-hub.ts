// Deployment helper: sends testnet CKB from the sponsor to a fresh hub key so the hub can fund
// its side of every channel browser wallets open (each acceptor locks ~100 CKB of reserve).
// Run before the hub's first start, while its key file is still plain hex:
//   node --env-file=/etc/quorum/server.env scripts/fund-hub.ts /opt/quorum/hub/ckb/key 10000
import fs from "node:fs";
import { ccc } from "@ckb-ccc/core";

const [keyPath, amountArg = "10000"] = process.argv.slice(2);
if (!keyPath) throw new Error("usage: fund-hub.ts <hub key file> [amount CKB]");
if (!process.env.SPONSOR_KEY) throw new Error("SPONSOR_KEY is not set");

const hex = fs.readFileSync(keyPath, "utf8").trim();
if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("hub key is not plain hex: was the hub already started?");

const client = new ccc.ClientPublicTestnet();
const hub = new ccc.SignerCkbPrivateKey(client, "0x" + hex);
const sponsor = new ccc.SignerCkbPrivateKey(client, process.env.SPONSOR_KEY);
const hubAddress = await hub.getRecommendedAddress();
const have = Number(await hub.getBalance()) / 1e8;
const want = Number(amountArg);
console.log(`hub address ${hubAddress}, balance ${have} CKB`);
if (have >= want) {
  console.log("already funded");
  process.exit(0);
}

const { script } = await hub.getRecommendedAddressObj();
const tx = ccc.Transaction.from({ outputs: [{ lock: script, capacity: ccc.fixedPointFrom(want - have) }] });
await tx.completeInputsByCapacity(sponsor);
await tx.completeFeeBy(sponsor, 1000);
const txHash = await sponsor.sendTransaction(tx);
console.log(`sent ${want - have} CKB: ${txHash}`);
console.log("waiting for the transaction to commit…");
for (let i = 0; i < 60; i++) {
  const t = await client.getTransaction(txHash);
  if (t?.status === "committed") {
    console.log("committed");
    process.exit(0);
  }
  await new Promise((r) => setTimeout(r, 5000));
}
throw new Error("not committed after 5 minutes; check the explorer before starting the hub");
