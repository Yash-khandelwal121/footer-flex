import { json } from "@remix-run/node";
import {
  useLoaderData,
  useNavigate,
  useSubmit,
  useActionData,
  useNavigation,
} from "@remix-run/react";
import { Page, Card, Text, BlockStack, Box, Banner, Tabs } from "@shopify/polaris";
import { CreditCardIcon, QuestionCircleIcon } from "@shopify/polaris-icons";
import { useState, useCallback, useEffect } from "react";
import { authenticate } from "../shopify.server";
import { getFooters, saveInstalledFooter, getFooter } from "../models/Footer.server";
import { isFooterUnlocked } from "../utils/planUtils";
import { updateShopFooterMetafield } from "../services/MetafieldService.server";
import db, { withDatabaseTimeout } from "../db.server";

export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const { getStoredPlan } = await import("../utils/billingUtils.server");

  const [{ currentPlan }, footers, installed] = await Promise.all([
    getStoredPlan(session.shop),
    getFooters(),
    withDatabaseTimeout(
      db.installedFooter.findUnique({ where: { shop: session.shop } }),
      "Installed footer lookup",
    ).catch((error) => {
      console.warn(`Skipping installed footer lookup: ${error.message}`);
      return null;
    }),
  ]);

  return json({
    footers,
    currentPlan,
    installedFooterId: installed?.footerId,
  });
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const actionType = formData.get("actionType");
  const footerId = formData.get("footerId");

  if (actionType !== "apply") {
    return null;
  }

  const footer = await getFooter(footerId);

  if (!footer) {
    return json({ success: false, error: "Footer not found" }, { status: 404 });
  }

  const subscription = await withDatabaseTimeout(
    db.subscription.findUnique({
      where: { shop: session.shop },
    }),
    "Subscription lookup",
  ).catch(() => null);
  const currentPlan = subscription?.plan || "Free";

  if (!isFooterUnlocked(footerId, currentPlan)) {
    return json(
      {
        success: false,
        error:
          "This premium layout is locked under your current plan. Please upgrade to Pro or Advanced.",
      },
      { status: 403 },
    );
  }

  const existingInstall = await withDatabaseTimeout(
    db.installedFooter.findUnique({
      where: { shop: session.shop },
    }),
    "Installed footer lookup",
  ).catch(() => null);
  const customizationToSave =
    existingInstall?.footerId === footerId
      ? existingInstall.customizationData
      : footer.defaultData;

  await saveInstalledFooter(session.shop, footerId, customizationToSave);

  try {
    await updateShopFooterMetafield(admin, {
      footerId,
      customization: JSON.parse(customizationToSave),
    });

    return json({ success: true, appliedFooterId: footerId });
  } catch (error) {
    return json({ success: false, error: error.message }, { status: 400 });
  }
};

export default function Index() {
  const { footers, currentPlan, installedFooterId } = useLoaderData();
  const actionData = useActionData();
  const submit = useSubmit();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const [selectedTab, setSelectedTab] = useState(0);
  const [toastMessage, setToastMessage] = useState(null);
  const [toastTone, setToastTone] = useState("success");

  const isSubmitting = navigation.state === "submitting";

  const handleTabChange = useCallback((index) => setSelectedTab(index), []);

  useEffect(() => {
    if (!actionData) {
      return;
    }

    if (actionData.success) {
      const appliedName =
        footers.find((footer) => footer.id === actionData.appliedFooterId)?.name ||
        "Footer";
      setToastMessage(
        `✨ Applied "${appliedName}" design instantly to your store storefront!`,
      );
      setToastTone("success");
      return;
    }

    if (actionData.error) {
      setToastMessage(`⚠️ ${actionData.error}`);
      setToastTone("critical");
    }
  }, [actionData, footers]);

  const tabs = [
    { id: "all", content: `All Templates (${footers.length})` },
    {
      id: "free",
      content: `Free (${footers.filter((footer) => !footer.premium).length})`,
    },
    {
      id: "premium",
      content: `Premium (${footers.filter((footer) => footer.premium).length})`,
    },
  ];

  const filteredFooters = footers.filter((footer) => {
    if (selectedTab === 1) {
      return !footer.premium;
    }

    if (selectedTab === 2) {
      return footer.premium;
    }

    return true;
  });

  return (
    <Page
      title="Footer Templates Library"
      subtitle="Browse, preview, and activate stunning premium footer layouts for your storefront."
      primaryAction={{
        content: "Pricing Plans",
        icon: CreditCardIcon,
        onAction: () => navigate("/app/pricing"),
      }}
      secondaryActions={[
        {
          content: "Global Settings",
          onAction: () => navigate("/app/settings"),
        },
        {
          content: "Help & Setup",
          icon: QuestionCircleIcon,
          onAction: () => navigate("/app/settings#help"),
        },
      ]}
    >
      <BlockStack gap="600">
        {toastMessage && (
          <Banner
            title="Action Processed"
            tone={toastTone}
            onDismiss={() => setToastMessage(null)}
          >
            <p>{toastMessage}</p>
          </Banner>
        )}

        <div style={styles.topStatusCard}>
          <div style={styles.topStatusLeft}>
            <Text variant="headingMd" as="h4">
              Current Plan: <span style={{ color: "#4f46e5", fontWeight: 700 }}>{currentPlan}</span>
            </Text>
            <p style={{ fontSize: 13, color: "#6d7175", marginTop: 2 }}>
              {currentPlan === "Free" &&
                "Upgrade to Pro or Advanced to unlock beautiful interactive layouts."}
              {currentPlan === "Pro" &&
                "Enjoy Pro features! Locked designs require the Advanced tier."}
              {currentPlan === "Advanced" &&
                "Ultimate subscription active — all custom integrations fully unlocked!"}
            </p>
          </div>
          {currentPlan !== "Advanced" && (
            <button
              style={styles.topStatusBtn}
              onClick={() => navigate("/app/pricing")}
            >
              ⚡ Upgrade Plan
            </button>
          )}
        </div>

        <Card padding="0">
          <Tabs tabs={tabs} selected={selectedTab} onSelect={handleTabChange}>
            <Box padding="400">
              <div style={styles.grid}>
                {filteredFooters.map((footer) => {
                  const isLocked =
                    footer.premium && !isFooterUnlocked(footer.id, currentPlan);
                  const isActive = installedFooterId === footer.id;
                  const data = JSON.parse(footer.defaultData);

                  return (
                    <div key={footer.id} style={styles.cardWrapper}>
                      <div
                        style={{
                          ...styles.card,
                          ...(isActive ? styles.activeCardBorder : {}),
                        }}
                      >
                        <div style={styles.imageWrapper}>
                          <img
                            src={footer.image}
                            alt={footer.name}
                            style={{
                              ...styles.image,
                              opacity: isLocked ? 0.4 : 1,
                              filter: isLocked ? "blur(2.5px)" : "none",
                            }}
                          />
                        </div>

                        <div style={styles.contentArea}>
                          <div>
                            <Text variant="headingMd" as="h3">
                              {footer.name}
                            </Text>
                            <p style={styles.description}>{data.description}</p>
                          </div>

                          <div style={styles.metaRow}>
                            <span style={styles.metaPill}>
                              {footer.premium ? "Premium" : "Free"}
                            </span>
                            {isActive && (
                              <span style={styles.activePill}>Currently Active</span>
                            )}
                          </div>

                          <div style={styles.actionsRow}>
                            <button
                              style={styles.previewBtn}
                              onClick={() => navigate(`/app/footer/${footer.id}`)}
                            >
                              Preview
                            </button>
                            <button
                              style={styles.applyBtn}
                              disabled={isSubmitting || isLocked}
                              onClick={() =>
                                submit(
                                  { actionType: "apply", footerId: footer.id },
                                  { method: "post" },
                                )
                              }
                            >
                              {isActive ? "Applied" : isLocked ? "Locked" : "Apply"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Box>
          </Tabs>
        </Card>
      </BlockStack>
    </Page>
  );
}

const styles = {
  topStatusCard: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "18px 20px",
    background: "linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)",
    borderRadius: 16,
    border: "1px solid #e2e8f0",
  },
  topStatusLeft: { flex: 1 },
  topStatusBtn: {
    border: 0,
    borderRadius: 999,
    padding: "10px 16px",
    background: "#4f46e5",
    color: "#fff",
    fontWeight: 700,
    cursor: "pointer",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
    gap: 16,
  },
  cardWrapper: { minHeight: 320 },
  card: {
    height: "100%",
    borderRadius: 16,
    border: "1px solid #e5e7eb",
    overflow: "hidden",
    background: "#fff",
    display: "flex",
    flexDirection: "column",
  },
  activeCardBorder: { borderColor: "#4f46e5", boxShadow: "0 0 0 1px #4f46e5" },
  imageWrapper: { height: 180, overflow: "hidden", background: "#f8fafc" },
  image: { width: "100%", height: "100%", objectFit: "cover" },
  contentArea: { padding: 16, display: "flex", flexDirection: "column", gap: 14, flex: 1 },
  description: { marginTop: 6, color: "#6d7175", fontSize: 14, lineHeight: 1.5 },
  metaRow: { display: "flex", gap: 8, flexWrap: "wrap" },
  metaPill: {
    display: "inline-flex",
    alignItems: "center",
    borderRadius: 999,
    padding: "4px 10px",
    background: "#eef2ff",
    color: "#3730a3",
    fontSize: 12,
    fontWeight: 700,
  },
  activePill: {
    display: "inline-flex",
    alignItems: "center",
    borderRadius: 999,
    padding: "4px 10px",
    background: "#ecfdf5",
    color: "#047857",
    fontSize: 12,
    fontWeight: 700,
  },
  actionsRow: { display: "flex", gap: 10, marginTop: "auto" },
  previewBtn: {
    flex: 1,
    borderRadius: 10,
    border: "1px solid #cbd5e1",
    background: "#fff",
    padding: "10px 12px",
    fontWeight: 700,
    cursor: "pointer",
  },
  applyBtn: {
    flex: 1,
    borderRadius: 10,
    border: 0,
    background: "#111827",
    color: "#fff",
    padding: "10px 12px",
    fontWeight: 700,
    cursor: "pointer",
  },
};
