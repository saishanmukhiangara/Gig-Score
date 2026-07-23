// ===== GigScore engine =====
// All algorithms implemented from scratch (no ML libraries) so every
// number on the dashboard can be explained in plain language.

// ---------- Synthetic data generator ----------
// Produces 26 weeks (~6 months) of income + activity + bill-payment
// history for a gig worker archetype.

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateProfile(archetype, seed) {
  const rand = mulberry32(seed);
  const weeks = 26;
  const income = [];
  const activeHours = [];
  const billsOnTime = [];

  let base, trendPerWeek, noise;
  if (archetype === 'stable') { base = 9000; trendPerWeek = 5; noise = 0.06; }
  else if (archetype === 'growing') { base = 6500; trendPerWeek = 90; noise = 0.10; }
  else if (archetype === 'declining') { base = 11000; trendPerWeek = -110; noise = 0.12; }
  else /* erratic */ { base = 8000; trendPerWeek = 0; noise = 0.45; }

  for (let w = 0; w < weeks; w++) {
    const trendValue = base + trendPerWeek * w;
    const noisyValue = trendValue * (1 + (rand() - 0.5) * 2 * noise);
    income.push(Math.max(500, Math.round(noisyValue)));

    const hoursBase = archetype === 'declining' ? 42 : archetype === 'growing' ? 46 : 48;
    activeHours.push(Math.max(10, Math.round(hoursBase + (rand() - 0.5) * (archetype === 'erratic' ? 30 : 10))));

    // on-time probability differs by archetype -> drives the streak score
    const onTimeProb = archetype === 'erratic' ? 0.6 : archetype === 'declining' ? 0.72 : 0.9;
    billsOnTime.push(rand() < onTimeProb);
  }

  return { archetype, income, activeHours, billsOnTime };
}

// ---------- Scoring algorithms (each one is a small, explainable function) ----------

function mean(arr) { return arr.reduce((a, b) => a + b, 0) / arr.length; }

function stdDev(arr) {
  const m = mean(arr);
  const variance = arr.reduce((a, b) => a + (b - m) ** 2, 0) / arr.length;
  return Math.sqrt(variance);
}

// 1. Income stability -> coefficient of variation (lower = more stable)
function incomeStabilityScore(income) {
  const cv = stdDev(income) / mean(income); // 0 = perfectly stable
  const clamped = Math.min(cv, 1); // cap at 1 for scoring purposes
  const score = Math.round((1 - clamped) * 100); // 0-100, higher is better
  return { score, cv: Number(cv.toFixed(3)) };
}

// 2. Income trend -> slope of a least-squares linear regression, written from scratch
function incomeTrendScore(income) {
  const n = income.length;
  const xs = Array.from({ length: n }, (_, i) => i);
  const xMean = mean(xs);
  const yMean = mean(income);
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - xMean) * (income[i] - yMean);
    den += (xs[i] - xMean) ** 2;
  }
  const slope = num / den; // rupees change per week
  const relativeSlope = slope / yMean; // normalize by income scale
  // map relative weekly growth of -1% to +1% onto a 0-100 score
  const score = Math.round(Math.min(1, Math.max(0, (relativeSlope + 0.01) / 0.02)) * 100);
  return { score, slope: Number(slope.toFixed(2)) };
}

// 3. Activity consistency -> weighted moving average, recent weeks count more
function activityScore(activeHours) {
  const n = activeHours.length;
  let weightedSum = 0, weightTotal = 0;
  for (let i = 0; i < n; i++) {
    const weight = i + 1; // later weeks (higher index) weigh more
    weightedSum += activeHours[i] * weight;
    weightTotal += weight;
  }
  const weightedAvgHours = weightedSum / weightTotal;
  // also penalize volatility in hours the same way as income
  const cv = stdDev(activeHours) / mean(activeHours);
  const consistencyPenalty = Math.min(cv, 1);
  const hoursComponent = Math.min(1, weightedAvgHours / 50); // 50 hrs/week ~ full-time
  const score = Math.round(((hoursComponent * 0.7) + ((1 - consistencyPenalty) * 0.3)) * 100);
  return { score, weightedAvgHours: Math.round(weightedAvgHours) };
}

// 4. Payment punctuality -> longest current (most recent) on-time streak
function punctualityScore(billsOnTime) {
  let currentStreak = 0;
  for (let i = billsOnTime.length - 1; i >= 0; i--) {
    if (billsOnTime[i]) currentStreak++; else break;
  }
  let longestStreak = 0, running = 0;
  for (const paid of billsOnTime) {
    running = paid ? running + 1 : 0;
    longestStreak = Math.max(longestStreak, running);
  }
  const onTimeRate = billsOnTime.filter(Boolean).length / billsOnTime.length;
  const score = Math.round(Math.min(1, (currentStreak / 12) * 0.6 + onTimeRate * 0.4) * 100);
  return { score, currentStreak, longestStreak, onTimeRate: Number(onTimeRate.toFixed(2)) };
}

// ---------- Combine into a CIBIL-style 300-900 scorecard ----------
const WEIGHTS = {
  stability: 0.30,
  trend: 0.20,
  activity: 0.25,
  punctuality: 0.25,
};

function computeGigScore(profile) {
  const stability = incomeStabilityScore(profile.income);
  const trend = incomeTrendScore(profile.income);
  const activity = activityScore(profile.activeHours);
  const punctuality = punctualityScore(profile.billsOnTime);

  const weightedPct =
    stability.score * WEIGHTS.stability +
    trend.score * WEIGHTS.trend +
    activity.score * WEIGHTS.activity +
    punctuality.score * WEIGHTS.punctuality;

  const gigScore = Math.round(300 + (weightedPct / 100) * 600); // 300-900 scale

  const factors = [
    { name: 'Income stability', weight: WEIGHTS.stability, raw: stability.score,
      detail: `Income varies ${(stability.cv * 100).toFixed(0)}% week to week` },
    { name: 'Income trend', weight: WEIGHTS.trend, raw: trend.score,
      detail: `Income changing by ~₹${trend.slope}/week` },
    { name: 'Activity consistency', weight: WEIGHTS.activity, raw: activity.score,
      detail: `Averaging ${activity.weightedAvgHours} active hrs/week (recent weeks weighted more)` },
    { name: 'Payment punctuality', weight: WEIGHTS.punctuality, raw: punctuality.score,
      detail: `${punctuality.currentStreak}-payment current on-time streak, ${(punctuality.onTimeRate * 100).toFixed(0)}% overall on-time` },
  ];

  let band, rate, maxLoan;
  if (gigScore >= 750) { band = 'Prime'; rate = '11-13% APR'; maxLoan = 150000; }
  else if (gigScore >= 650) { band = 'Near-prime'; rate = '14-18% APR'; maxLoan = 80000; }
  else if (gigScore >= 550) { band = 'Sub-prime'; rate = '19-24% APR'; maxLoan = 35000; }
  else { band = 'High-risk'; rate = 'Manual review required'; maxLoan = 10000; }

  return { gigScore, band, rate, maxLoan, factors };
}

module.exports = { generateProfile, computeGigScore };

// ---------- quick self-test when run directly ----------
if (require.main === module) {
  for (const archetype of ['stable', 'growing', 'declining', 'erratic']) {
    const profile = generateProfile(archetype, archetype.length * 12345);
    const result = computeGigScore(profile);
    console.log(archetype.padEnd(10), result.gigScore, result.band, result.rate);
    result.factors.forEach(f => console.log('   -', f.name, f.raw, '|', f.detail));
  }
}