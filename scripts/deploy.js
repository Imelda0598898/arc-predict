const hre = require("hardhat");
async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with:", deployer.address);
  const Contract = await hre.ethers.getContractFactory("ArcPredict");
  const contract = await Contract.deploy();
  await contract.waitForDeployment();
  const addr = await contract.getAddress();
  console.log("ArcPredict deployed to:", addr);
  console.log("Explorer:", `https://testnet.arcscan.app/address/`+addr);
  console.log("Add to frontend/.env.local:");
  console.log(`NEXT_PUBLIC_CONTRACT_ADDRESS=`+addr);
}
main().catch((e) => { console.error(e); process.exit(1); });
