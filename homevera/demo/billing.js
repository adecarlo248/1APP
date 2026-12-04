// AuraDome Premium gating. Prices are never stored here. The paywall shows only
// strings returned by Apple or Google. @capgo/native-purchases is the store
// plugin: StoreKit 2 and Play Billing, no payment account and no API key.
import {releaseConfig} from './release-config.js';

export const PREMIUM_FEATURES = ['photo-scan', 'warranty-alerts', 'book-service', 'calendar-export'];

export function billingConfig(config = releaseConfig) {
  return config.billing;
}

export function knownProductIds(config = releaseConfig) {
  const billing = billingConfig(config);
  return [billing.apple.monthly, billing.apple.yearly, billing.play.subscriptionId];
}

export function countedRecords(state) {
  return (state?.equipment?.length || 0) + (state?.documents?.length || 0);
}

export function recordsRemain(state) {
  return {
    equipment: [...(state?.equipment || [])],
    documents: [...(state?.documents || [])],
    tasks: [...(state?.tasks || [])]
  };
}

export function periodLabel(period) {
  if (!period) return '';
  const units = {0: 'day', 1: 'week', 2: 'month', 3: 'year'};
  const unit = period.unitString && period.unitString !== 'unknown' ? period.unitString : units[period.unit];
  const count = Number(period.numberOfUnits || 0);
  if (!unit || !count) return '';
  const names = {day: 'day', week: 'week', month: 'month', year: 'year'};
  const name = names[unit];
  if (!name) return '';
  return count === 1 ? name : `${count} ${name}s`;
}

export function subscriptionActive(purchase, now = new Date()) {
  if (!purchase || purchase.revocationDate) return false;
  const state = purchase.subscriptionState;
  if (state === 'expired' || state === 'revoked') return false;
  if (purchase.expirationDate) {
    const end = new Date(purchase.expirationDate);
    if (Number.isFinite(end.getTime()) && end <= now) return false;
  }
  if (purchase.isActive === false) return false;
  if (purchase.isActive === true) return true;
  if (state === 'subscribed' || state === 'inGracePeriod' || state === 'inBillingRetryPeriod') return true;
  return String(purchase.purchaseState) === '1';
}

export function entitlementFromPurchases(purchases, config = releaseConfig, now = new Date()) {
  const billing = billingConfig(config);
  const ids = new Set(knownProductIds(config));
  const plans = new Set(Object.values(billing.play.basePlans));
  for (const purchase of purchases || []) {
    const productId = purchase.productIdentifier || '';
    const planId = purchase.basePlanId || purchase.planIdentifier || '';
    const known = ids.has(productId) || (productId === billing.play.subscriptionId && (!planId || plans.has(planId)));
    if (!known || !subscriptionActive(purchase, now)) continue;
    return {active: true, productId, planId, source: 'store'};
  }
  return {active: false, productId: '', planId: '', source: 'store'};
}

export function canAddCountedRecord(state, entitlement, config = releaseConfig) {
  if (entitlement?.active) return {allowed: true};
  const limit = billingConfig(config).freeItemLimit;
  const used = countedRecords(state);
  if (used < limit) return {allowed: true, remaining: limit - used};
  return {allowed: false, reason: 'limit', limit, used};
}

export function featureAllowed(feature, entitlement) {
  if (feature === 'maintenance-reminders' || feature === 'manual-entry' || feature === 'edit' || feature === 'read') return true;
  if (PREMIUM_FEATURES.includes(feature)) return Boolean(entitlement?.active);
  return false;
}

const INFINITE = new Set([1, 'INFINITE_RECURRING']);

export function billingPeriodToPeriod(billingPeriod) {
  const match = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?$/.exec(String(billingPeriod || ''));
  if (!match) return null;
  const units = [['year', match[1]], ['month', match[2]], ['week', match[3]], ['day', match[4]]];
  for (const [unit, count] of units) if (Number(count) > 0) return {numberOfUnits: Number(count), unitString: unit};
  return null;
}

function phasePrice(phase) {
  if (!phase) return NaN;
  if (phase.priceAmountMicros != null) return Number(phase.priceAmountMicros) / 1_000_000;
  return Number(phase.price);
}

function phasesOf(product) {
  return product?.pricingPhases || product?.pricingPhaseList || [];
}

function recurringPhase(product) {
  const phases = phasesOf(product);
  for (let index = phases.length - 1; index >= 0; index--) if (INFINITE.has(phases[index].recurrenceMode)) return phases[index];
  return phases.at(-1) || null;
}

// Plugin 8.9.17 maps a leading non-recurring phase, including a price of 0 for P14D,
// onto introductoryPrice. A separate Play offer does the same through its own entry.
// A product that only carries pricingPhases is read here so the trial is not missed.
export function freeTrialPhase(product) {
  const intro = product?.introductoryPrice;
  if (intro && Number(intro.price) === 0) return intro;
  const first = phasesOf(product)[0];
  if (!first || phasePrice(first) !== 0 || INFINITE.has(first.recurrenceMode)) return null;
  return {
    price: 0,
    priceString: first.formattedPrice || first.priceString || '',
    numberOfPeriods: Number(first.billingCycleCount || first.numberOfPeriods || 1),
    subscriptionPeriod: first.subscriptionPeriod || billingPeriodToPeriod(first.billingPeriod)
  };
}

export function trialIsOffered(product) {
  const status = product?.introEligibility;
  if (status === 1 || status === 'INTRO_ELIGIBILITY_STATUS_INELIGIBLE') return false;
  if (!freeTrialPhase(product)) return false;
  return status === 2 || status === 'INTRO_ELIGIBILITY_STATUS_ELIGIBLE' || status === 0 || status == null || status === 'INTRO_ELIGIBILITY_STATUS_UNKNOWN';
}

export function introLine(product, recurring = {}) {
  if (!trialIsOffered(product)) return '';
  const intro = freeTrialPhase(product);
  const length = periodLabel(intro?.subscriptionPeriod);
  const count = Number(intro?.numberOfPeriods || 1);
  const span = length ? (count > 1 ? `${count} × ${length}` : length) : '';
  const price = recurring.priceString || '';
  const period = recurring.period || '';
  if (span && price && period) return `Free for ${span}, then ${price} per ${period}.`;
  if (span && price) return `Free for ${span}, then ${price}.`;
  return '';
}

function recurringOffer(product) {
  const phase = recurringPhase(product);
  const priceString = product?.priceString || phase?.formattedPrice || phase?.priceString || '';
  const period = periodLabel(product?.subscriptionPeriod) || periodLabel(phase?.subscriptionPeriod || billingPeriodToPeriod(phase?.billingPeriod));
  return {priceString, period};
}

function matchesSlot(product, slot, billing) {
  if (product?.identifier === slot.appleId) return true;
  return product?.planIdentifier === billing.play.subscriptionId && product?.identifier === slot.basePlan;
}

export function selectOffers(products, config = releaseConfig) {
  const billing = billingConfig(config);
  const slots = [
    {key: 'monthly', appleId: billing.apple.monthly, basePlan: billing.play.basePlans.monthly},
    {key: 'yearly', appleId: billing.apple.yearly, basePlan: billing.play.basePlans.yearly}
  ];
  const offers = [];
  for (const slot of slots) {
    const matches = (products || []).filter(product => matchesSlot(product, slot, billing));
    if (!matches.length) continue;
    const trial = matches.find(product => trialIsOffered(product));
    const base = matches.find(product => !product.offerId) || matches.find(product => product.priceString) || matches[0];
    const buying = trial || base;
    const price = recurringOffer(base.priceString ? base : buying);
    const play = buying.planIdentifier === billing.play.subscriptionId;
    offers.push({
      key: slot.key,
      title: base.title || buying.title || 'AuraDome Premium',
      priceString: price.priceString,
      period: price.period,
      intro: trial ? introLine(trial, price) : '',
      storeProductId: play ? buying.planIdentifier : buying.identifier,
      basePlanId: play ? buying.identifier : '',
      offerToken: buying.offerToken || ''
    });
  }
  return offers.filter(offer => offer.priceString);
}
