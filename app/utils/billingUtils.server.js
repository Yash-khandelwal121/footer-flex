import db, { withDatabaseTimeout } from "../db.server";
import { PLAN_ADVANCED, PLAN_PRO } from "../billing.server";

const BILLING_SYNC_TIMEOUT_MS = 8000;

const withTimeout = (promise, timeoutMs, label) =>
  Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`${label} timed out`)), timeoutMs);
    }),
  ]);

export const getPlanFromBilling = (billingCheck) => {
  const activeSubs = billingCheck.appSubscriptions || [];
  const activePro = activeSubs.some(
    (sub) => sub.name === PLAN_PRO && sub.status === "ACTIVE",
  );
  const activeAdvanced = activeSubs.some(
    (sub) => sub.name === PLAN_ADVANCED && sub.status === "ACTIVE",
  );

  if (activeAdvanced) {
    return "Advanced";
  }

  if (activePro) {
    return "Pro";
  }

  return "Free";
};

export const getStoredPlan = async (shop) => {
  let subscription = null;

  try {
    subscription = await withDatabaseTimeout(
      db.subscription.findUnique({ where: { shop } }),
      "Subscription lookup",
    );
  } catch (error) {
    console.warn(`Skipping subscription lookup for ${shop}: ${error.message}`);
  }

  return {
    currentPlan: subscription?.plan || "Free",
    subscription,
  };
};

export const syncBillingPlan = async ({
  billing,
  shop,
  fallbackPlan = "Free",
  timeoutMs = BILLING_SYNC_TIMEOUT_MS,
}) => {
  try {
    const billingCheck = await withTimeout(
      billing.check({
        plans: [PLAN_PRO, PLAN_ADVANCED],
        isTest: true,
      }),
      timeoutMs,
      "Shopify billing check",
    );

    const currentPlan = getPlanFromBilling(billingCheck);

    await withDatabaseTimeout(
      db.subscription.upsert({
        where: { shop },
        create: {
          shop,
          plan: currentPlan,
          active: currentPlan !== "Free",
        },
        update: {
          plan: currentPlan,
          active: currentPlan !== "Free",
        },
      }),
      "Subscription save",
    );

    return currentPlan;
  } catch (error) {
    console.warn(
      `Skipping billing sync for ${shop}: ${error.message}. Using ${fallbackPlan}.`,
    );

    return fallbackPlan;
  }
};
