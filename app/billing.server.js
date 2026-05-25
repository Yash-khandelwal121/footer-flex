import { BillingInterval } from "@shopify/shopify-app-remix/server";

export const PLAN_PRO = 'Pro Plan';
export const PLAN_ADVANCED = 'Advanced Plan';

export const billingConfig = {
  [PLAN_PRO]: {
    amount: 9.00,
    currencyCode: 'USD',
    interval: BillingInterval.Every30Days,
  },
  [PLAN_ADVANCED]: {
    amount: 19.00,
    currencyCode: 'USD',
    interval: BillingInterval.Every30Days,
  },
};
