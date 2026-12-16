// Writes per-node config.yml and prints each node's testnet address.
import fs from "node:fs";
import { ccc } from "@ckb-ccc/core";

const base = fs.readFileSync("dl/config/testnet/config.yml", "utf8");
const nodes = [
  { name: "hub", rpc: 8227, p2p: 8228 },
  { name: "voter", rpc: 8237, p2p: 8238 },
];
const client = new ccc.ClientPublicTestnet();
for (const n of nodes) {
  const cfg = base
    .replace('"/ip4/0.0.0.0/tcp/8228"', `"/ip4/0.0.0.0/tcp/${n.p2p}"`)
    .replace('"127.0.0.1:8227"', `"127.0.0.1:${n.rpc}"`);
  fs.writeFileSync(`nodes/${n.name}/config.yml`, cfg);
  const key = fs.readFileSync(`nodes/${n.name}/ckb/key`, "utf8").trim();
  const signer = new ccc.SignerCkbPrivateKey(client, "0x" + key);
  const addr = await signer.getRecommendedAddress();
  console.log(`${n.name}: rpc ${n.rpc}  ${addr}`);
}
