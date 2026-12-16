// Prints the L1 CKB balance of each node's address.
import { ccc } from "@ckb-ccc/core";
const client = new ccc.ClientPublicTestnet();
const addrs = {
  hub: "ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqftvq3qd0lgr8w5mnapqautgd7yeg8m8qsst6dfq",
  voter: "ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqdqjawu0shkj6z0gu5z83k0vn4wl6yngngjyxtcs",
};
for (const [name, a] of Object.entries(addrs)) {
  const { script } = await ccc.Address.fromString(a, client);
  console.log(`${name}: ${ccc.fixedPointToString(await client.getBalance([script]))} CKB`);
}
