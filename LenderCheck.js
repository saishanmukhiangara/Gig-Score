// ===== Fake loan app checker =====
// Real RBI-regulated lenders/NBFCs must be traceable to a bank/NBFC on
// RBI's CIMS portal. Apps that aren't registered, or that mimic a real
// lender's name, are red flags. This module implements name-matching
// (Levenshtein edit distance, written from scratch) plus a rule checklist.

const VERIFIED_LENDERS = [
  'KreditBee', 'MoneyTap', 'CASHe', 'PaySense', 'EarlySalary', 'Fibe',
  'Navi', 'mPokket', 'Aye Finance', 'Kaleidofin', 'Lendingkart',
  'IndiaLends', 'Bajaj Finserv', 'HDFC Bank', 'ICICI Bank', 'Axis Bank',
];

function levenshtein(a, b) {
  a = a.toLowerCase(); b = b.toLowerCase();
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,      // deletion
        dp[i][j - 1] + 1,      // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
    }
  }
  return dp[m][n];
}

function checkLenderName(inputName, redFlags = {}) {
  const name = inputName.trim();
  if (!name) return null;

  // exact / case-insensitive match
  const exact = VERIFIED_LENDERS.find(l => l.toLowerCase() === name.toLowerCase());

  // closest fuzzy match by edit distance
  let closest = null, closestDist = Infinity;
  for (const lender of VERIFIED_LENDERS) {
    const dist = levenshtein(name, lender);
    if (dist < closestDist) { closestDist = dist; closest = lender; }
  }

  let verdict, reason;
  if (exact) {
    verdict = 'verified';
    reason = `"${name}" matches a registered lender in our reference list.`;
  } else if (closestDist > 0 && closestDist <= 2 && closest.toLowerCase() !== name.toLowerCase()) {
    verdict = 'suspicious';
    reason = `"${name}" is suspiciously close to the registered lender "${closest}" (edit distance ${closestDist}) — possible typosquatting.`;
  } else {
    verdict = 'unverified';
    reason = `"${name}" was not found in our reference list of RBI-linked lenders. Verify it on RBI's CIMS portal before sharing any data or paying fees.`;
  }

  // rule-based red flag checklist (each true flag adds risk)
  const flagWeights = {
    upfrontFee: 30,
    noPhysicalAddress: 20,
    excessivePermissions: 25,
    noRegisteredPartner: 25,
    pressureTactics: 20,
  };
  let riskPoints = 0;
  const triggered = [];
  for (const [flag, weight] of Object.entries(flagWeights)) {
    if (redFlags[flag]) { riskPoints += weight; triggered.push(flag); }
  }
  if (verdict === 'suspicious') riskPoints += 30;
  if (verdict === 'unverified') riskPoints += 15;

  const riskLevel = riskPoints >= 50 ? 'high' : riskPoints >= 20 ? 'medium' : 'low';

  return { name, verdict, reason, closest, closestDist, riskPoints, riskLevel, triggered };
}

module.exports = { checkLenderName, VERIFIED_LENDERS };

if (require.main === module) {
  console.log(checkLenderName('KreditBee'));
  console.log(checkLenderName('Kred1tBee', { upfrontFee: true }));
  console.log(checkLenderName('QuickCash Now', { upfrontFee: true, noPhysicalAddress: true, noRegisteredPartner: true }));
}