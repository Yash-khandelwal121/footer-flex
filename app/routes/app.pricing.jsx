import { json } from "@remix-run/node";
import { useLoaderData, useSubmit, useNavigate, useNavigation } from "@remix-run/react";
import { Page, Card, Text, BlockStack, Banner } from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { PLAN_PRO, PLAN_ADVANCED } from "../billing.server";
import db, { withDatabaseTimeout } from "../db.server";
import { useState, useEffect } from "react";

const SHOPIFY_BILLING_ACTION_TIMEOUT_MS = 20000;

const withTimeout = (promise, timeoutMs, label) =>
  Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`${label} timed out`)), timeoutMs);
    }),
  ]);

export const loader = async ({ request }) => {
  const { session, billing } = await authenticate.admin(request);
  const { getStoredPlan, syncBillingPlan } = await import(
    "../utils/billingUtils.server"
  );
  const { currentPlan: fallbackPlan } = await getStoredPlan(session.shop);
  const currentPlan = await syncBillingPlan({
    billing,
    shop: session.shop,
    fallbackPlan,
  });

  return json({
    currentPlan,
    shop: session.shop,
  });
};

export const action = async ({ request }) => {
  const { billing, session } = await authenticate.admin(request);
  const { getPlanFromBilling } = await import("../utils/billingUtils.server");
  const formData = await request.formData();
  const plan = formData.get("plan");
  const actionType = formData.get("actionType");

  const shopName = session.shop.replace(".myshopify.com", "");
  const returnUrl = `https://${process.env.SHOP_CUSTOM_DOMAIN || "admin.shopify.com"}/store/${shopName}/apps/footer-flex/app`;

  if (actionType === "upgrade") {
    if (plan === "Pro") {
      await withTimeout(
        billing.request({
          plan: PLAN_PRO,
          isTest: true,
          returnUrl,
        }),
        SHOPIFY_BILLING_ACTION_TIMEOUT_MS,
        "Shopify billing request",
      );

      await withDatabaseTimeout(
        db.subscription.upsert({
          where: { shop: session.shop },
          create: {
            shop: session.shop,
            plan: "Pro",
            active: true,
          },
          update: {
            plan: "Pro",
            active: true,
          },
        }),
        "Subscription save",
      );
    } else if (plan === "Advanced") {
      await withTimeout(
        billing.request({
          plan: PLAN_ADVANCED,
          isTest: true,
          returnUrl,
        }),
        SHOPIFY_BILLING_ACTION_TIMEOUT_MS,
        "Shopify billing request",
      );

      await withDatabaseTimeout(
        db.subscription.upsert({
          where: { shop: session.shop },
          create: {
            shop: session.shop,
            plan: "Advanced",
            active: true,
          },
          update: {
            plan: "Advanced",
            active: true,
          },
        }),
        "Subscription save",
      );
    }

    return json({ success: true, newPlan: plan });
  }

  if (actionType === "downgrade") {
    const billingCheck = await withTimeout(
      billing.check({
        plans: [PLAN_PRO, PLAN_ADVANCED],
        isTest: true,
      }),
      SHOPIFY_BILLING_ACTION_TIMEOUT_MS,
      "Shopify billing check",
    );

    const activeSubs = billingCheck.appSubscriptions || [];

    for (const sub of activeSubs) {
      if (sub.id) {
        await withTimeout(
          billing.cancel({
            subscriptionId: sub.id,
            isTest: true,
            prorate: true,
          }),
          SHOPIFY_BILLING_ACTION_TIMEOUT_MS,
          "Shopify billing cancel",
        );
      }
    }

    await withDatabaseTimeout(
      db.subscription.upsert({
        where: { shop: session.shop },
        create: {
          shop: session.shop,
          plan: "Free",
          active: false,
        },
        update: {
          plan: "Free",
          active: false,
        },
      }),
      "Subscription save",
    );

    return json({ success: true, newPlan: "Free" });
  }

  return null;
};

export default function Pricing() {
  const { currentPlan } = useLoaderData();
  const submit = useSubmit();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const [toastMessage, setToastMessage] = useState(null);

  const isSubmitting = navigation.state === "submitting";

  const handleSelectPlan = (planName) => {
    if (planName === "Free") {
      if (currentPlan === "Free") {
        return;
      }

      if (
        confirm(
          "Are you sure you want to cancel your Premium subscription and downgrade to the Free plan? This will limit your footer access.",
        )
      ) {
        submit({ actionType: "downgrade" }, { method: "post" });
        setToastMessage("Subscription cancelled successfully!");
      }

      return;
    }

    submit({ actionType: "upgrade", plan: planName }, { method: "post" });
  };

  useEffect(() => {
    if (!toastMessage) {
      return undefined;
    }

    const timer = setTimeout(() => setToastMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  return (
    <Page
      title="SaaS Pricing Plans"
      subtitle="Elevate your storefront with premium interactive layouts and advanced customizations."
      backAction={{ content: "Library", onAction: () => navigate("/app") }}
    >
      <BlockStack gap="500">
        {toastMessage && (
          <Banner
            title="Status Updated"
            tone="info"
            onDismiss={() => setToastMessage(null)}
          >
            <p>{toastMessage}</p>
          </Banner>
        )}

        <div style={styles.headerBanner}>
          <div style={styles.headerGradient} />
          <div style={styles.headerContent}>
            <Text variant="headingLg" as="h3" color="white">
              🚀 Flexible Plans for Growing Stores
            </Text>
            <Text
              variant="bodyMd"
              as="p"
              style={{ color: "rgba(255, 255, 255, 0.85)", marginTop: 4 }}
            >
              Upgrade to unlock interactive footers, social badges, newsletter
              subscriptions, and full custom styling.
            </Text>
          </div>
        </div>

        <div style={styles.gridContainer}>
          <div
            style={{
              ...styles.planCard,
              ...(currentPlan === "Free" ? styles.activePlanCard : {}),
            }}
          >
            {currentPlan === "Free" && <div style={styles.activeBadge}>Current Plan</div>}

            <div style={styles.planHeader}>
              <Text variant="headingLg" as="h3">
                Free Tier
              </Text>
              <Text variant="bodySm" tone="subdued">
                Ideal for starting out
              </Text>
            </div>

            <div style={styles.priceSection}>
              <span style={styles.currency}>$</span>
              <span style={styles.price}>0</span>
              <span style={styles.period}>/month</span>
            </div>

            <div style={styles.divider} />

            <div style={styles.featuresList}>
              <div style={styles.featureItem}>
                <span style={styles.checkIcon}>✓</span>
                <Text variant="bodySm">1 Minimal Clean Footer template</Text>
              </div>
              <div style={styles.featureItem}>
                <span style={styles.checkIcon}>✓</span>
                <Text variant="bodySm">Basic custom branding (Logo, Links)</Text>
              </div>
              <div style={styles.featureItem}>
                <span style={styles.checkIcon}>✓</span>
                <Text variant="bodySm">Standard CSS styling controls</Text>
              </div>
              <div style={{ ...styles.featureItem, opacity: 0.4 }}>
                <span style={styles.crossIcon}>✕</span>
                <Text variant="bodySm">No Premium layouts</Text>
              </div>
              <div style={{ ...styles.featureItem, opacity: 0.4 }}>
                <span style={styles.crossIcon}>✕</span>
                <Text variant="bodySm">No newsletter subscription sync</Text>
              </div>
            </div>

            <button
              style={{
                ...styles.ctaButton,
                ...(currentPlan === "Free"
                  ? styles.activeCtaButton
                  : styles.freeCtaButton),
              }}
              disabled={currentPlan === "Free" || isSubmitting}
              onClick={() => handleSelectPlan("Free")}
            >
              {currentPlan === "Free" ? "Current Plan" : "Downgrade to Free"}
            </button>
          </div>

          <div
            style={{
              ...styles.planCard,
              ...styles.recommendedCard,
              ...(currentPlan === "Pro" ? styles.activePlanCard : {}),
            }}
          >
            <div style={styles.recommendedRibbon}>★ MOST POPULAR</div>
            {currentPlan === "Pro" && <div style={styles.activeBadge}>Current Plan</div>}

            <div style={styles.planHeader}>
              <Text variant="headingLg" as="h3">
                Pro Plan
              </Text>
              <Text variant="bodySm" style={{ color: "rgba(255,255,255,0.7)" }}>
                For ambitious growing brands
              </Text>
            </div>

            <div style={styles.priceSection}>
              <span style={{ ...styles.currency, color: "#fff" }}>$</span>
              <span style={{ ...styles.price, color: "#fff" }}>9</span>
              <span style={{ ...styles.period, color: "rgba(255,255,255,0.7)" }}>
                /month
              </span>
            </div>

            <div style={styles.divider} />

            <div style={styles.featuresList}>
              <div style={styles.featureItem}>
                <span style={styles.checkIcon}>✓</span>
                <Text variant="bodySm" color="white">
                  Access to 3 premium templates
                </Text>
              </div>
              <div style={styles.featureItem}>
                <span style={styles.checkIcon}>✓</span>
                <Text variant="bodySm" color="white">
                  Newsletter subscription sync
                </Text>
              </div>
              <div style={styles.featureItem}>
                <span style={styles.checkIcon}>✓</span>
                <Text variant="bodySm" color="white">
                  Live theme customization tools
                </Text>
              </div>
              <div style={styles.featureItem}>
                <span style={styles.checkIcon}>✓</span>
                <Text variant="bodySm" color="white">
                  Priority support
                </Text>
              </div>
            </div>

            <button
              style={{
                ...styles.ctaButton,
                ...(currentPlan === "Pro"
                  ? styles.activeCtaButton
                  : styles.proCtaButton),
              }}
              disabled={currentPlan === "Pro" || isSubmitting}
              onClick={() => handleSelectPlan("Pro")}
            >
              {currentPlan === "Pro" ? "Current Plan" : "Upgrade to Pro"}
            </button>
          </div>

          <div
            style={{
              ...styles.planCard,
              ...(currentPlan === "Advanced" ? styles.activePlanCard : {}),
            }}
          >
            {currentPlan === "Advanced" && <div style={styles.activeBadge}>Current Plan</div>}

            <div style={styles.planHeader}>
              <Text variant="headingLg" as="h3">
                Advanced Plan
              </Text>
              <Text variant="bodySm" tone="subdued">
                For scaling commerce teams
              </Text>
            </div>

            <div style={styles.priceSection}>
              <span style={styles.currency}>$</span>
              <span style={styles.price}>19</span>
              <span style={styles.period}>/month</span>
            </div>

            <div style={styles.divider} />

            <div style={styles.featuresList}>
              <div style={styles.featureItem}>
                <span style={styles.checkIcon}>✓</span>
                <Text variant="bodySm">All Pro benefits</Text>
              </div>
              <div style={styles.featureItem}>
                <span style={styles.checkIcon}>✓</span>
                <Text variant="bodySm">Unlock all premium layouts</Text>
              </div>
              <div style={styles.featureItem}>
                <span style={styles.checkIcon}>✓</span>
                <Text variant="bodySm">Advanced analytics & tracking</Text>
              </div>
              <div style={styles.featureItem}>
                <span style={styles.checkIcon}>✓</span>
                <Text variant="bodySm">Priority onboarding</Text>
              </div>
            </div>

            <button
              style={{
                ...styles.ctaButton,
                ...(currentPlan === "Advanced"
                  ? styles.activeCtaButton
                  : styles.advancedCtaButton),
              }}
              disabled={currentPlan === "Advanced" || isSubmitting}
              onClick={() => handleSelectPlan("Advanced")}
            >
              {currentPlan === "Advanced" ? "Current Plan" : "Upgrade to Advanced"}
            </button>
          </div>
        </div>
      </BlockStack>
    </Page>
  );
}

const styles = {
  headerBanner: {
    position: "relative",
    overflow: "hidden",
    borderRadius: 24,
    minHeight: 150,
    background: "linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)",
  },
  headerGradient: {
    position: "absolute",
    inset: 0,
    background:
      "radial-gradient(circle at top right, rgba(59,130,246,0.44), transparent 26%), radial-gradient(circle at bottom left, rgba(129,140,248,0.35), transparent 24%)",
  },
  headerContent: {
    position: "relative",
    padding: "28px 26px",
    zIndex: 1,
  },
  gridContainer: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
    gap: 18,
  },
  planCard: {
    borderRadius: 22,
    padding: 20,
    border: "1px solid #e5e7eb",
    background: "#fff",
    boxShadow: "0 10px 30px rgba(15, 23, 42, 0.05)",
    display: "flex",
    flexDirection: "column",
    gap: 16,
    position: "relative",
  },
  recommendedCard: {
    background: "linear-gradient(180deg, #0f172a 0%, #1d4ed8 100%)",
    color: "#fff",
  },
  activePlanCard: {
    borderColor: "#4f46e5",
    boxShadow: "0 0 0 1px #4f46e5",
  },
  activeBadge: {
    position: "absolute",
    top: 16,
    right: 16,
    background: "#ecfdf5",
    color: "#047857",
    borderRadius: 999,
    padding: "4px 10px",
    fontSize: 12,
    fontWeight: 700,
  },
  recommendedRibbon: {
    position: "absolute",
    top: 12,
    right: -2,
    background: "#f59e0b",
    color: "#111827",
    padding: "4px 12px",
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 800,
  },
  planHeader: { display: "flex", flexDirection: "column", gap: 4 },
  priceSection: { display: "flex", alignItems: "baseline", gap: 4 },
  currency: { fontSize: 22, fontWeight: 700, color: "#111827" },
  price: { fontSize: 42, fontWeight: 800, color: "#111827" },
  period: { fontSize: 14, color: "#6b7280" },
  divider: { height: 1, backgroundColor: "rgba(255,255,255,0.12)", margin: "4px 0" },
  featuresList: { display: "flex", flexDirection: "column", gap: 12, marginTop: 4 },
  featureItem: { display: "flex", gap: 10, alignItems: "flex-start" },
  checkIcon: { color: "#22c55e", fontWeight: 800 },
  crossIcon: { color: "#f87171", fontWeight: 800 },
  ctaButton: {
    marginTop: "auto",
    borderRadius: 12,
    padding: "12px 14px",
    fontWeight: 700,
    border: 0,
    cursor: "pointer",
  },
  freeCtaButton: { background: "#e5e7eb", color: "#111827" },
  proCtaButton: { background: "#f8fafc", color: "#0f172a" },
  advancedCtaButton: { background: "#dbeafe", color: "#1d4ed8" },
  activeCtaButton: { background: "#4f46e5", color: "#fff" },
};
