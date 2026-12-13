#!/usr/bin/env bash
# Run this yourself in macOS Terminal (not through an assistant):  bash chain/scripts/deploy.sh
# Deploys the Frostkey vault factory on Robinhood Chain (4663). It reuses the ML-DSA-65 and SLH-DSA verifiers that are
# already live there, so only the factory and the vault implementation are new. Needs a little ETH on Robinhood Chain.
set -euo pipefail
cd "$(dirname "$0")/.."
npx hardhat compile --quiet
echo "Running the tests first…"
npx hardhat test test/vault.test.js 2>&1 | grep -E "passing|failing"
read -r -s -p "Deployer private key (0x…, hidden): " DEPLOYER_KEY; echo
[[ "$DEPLOYER_KEY" =~ ^(0x)?[0-9a-fA-F]{64}$ ]] || { echo "That does not look like a private key."; exit 1; }
[[ "$DEPLOYER_KEY" == 0x* ]] || DEPLOYER_KEY="0x$DEPLOYER_KEY"
DEPLOYER_KEY="$DEPLOYER_KEY" npx hardhat run scripts/deploy.js --network robinhood
unset DEPLOYER_KEY
node scripts/verify-sourcify.mjs ../lib/chain/deploy-4663.json || echo "Sourcify failed; re-run: cd chain && node scripts/verify-sourcify.mjs ../lib/chain/deploy-4663.json"
echo "Done. Wrote lib/chain/deploy-4663.json. Next: deploy the site (deploy/push.sh)."
