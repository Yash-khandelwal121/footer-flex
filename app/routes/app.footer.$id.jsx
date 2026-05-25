import { json } from "@remix-run/node";
import {
  useLoaderData,
  useNavigate,
  useSubmit,
  useActionData,
  useNavigation,
} from "@remix-run/react";
import {
  Page,
  Card,
  Text,
  BlockStack,
  InlineStack,
  Badge,
  Banner,
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { getFooter, saveInstalledFooter, getInstalledFooter } from "../models/Footer.server";
import { isFooterUnlocked } from "../utils/planUtils";
import { updateShopFooterMetafield } from "../services/MetafieldService.server";
import db, { withDatabaseTimeout } from "../db.server";
import { useState, useEffect } from "react";

export const loader = async ({ request, params }) => {
  const { session, billing } = await authenticate.admin(request);
  const { getStoredPlan, syncBillingPlan } = await import(
    "../utils/billingUtils.server"
  );
  const footerId = params.id;

  const [footer, storedPlan, installed] = await Promise.all([
    getFooter(footerId),
    getStoredPlan(session.shop),
    getInstalledFooter(session.shop),
  ]);

  if (!footer) {
    throw new Response("Not Found", { status: 404 });
  }

  const currentPlan = await syncBillingPlan({
    billing,
    shop: session.shop,
    fallbackPlan: storedPlan.currentPlan,
  });

  const isLocked = footer.premium && !isFooterUnlocked(footer.id, currentPlan);
  const isActive = installed?.footerId === footer.id;
  const installedCustomization = isActive ? installed.customizationData : null;

  return json({
    footer,
    currentPlan,
    isLocked,
    isActive,
    installedCustomization,
  });
};

export const action = async ({ request, params }) => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const actionType = formData.get("actionType");
  const footerId = params.id;
  const footer = await getFooter(footerId);

  if (!footer) {
    return json({ success: false, error: "Footer not found" }, { status: 404 });
  }

  if (actionType !== "apply") {
    return null;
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
        error: "This premium layout is locked. Please upgrade to Pro or Advanced.",
      },
      { status: 403 },
    );
  }

  const existingInstall = await getInstalledFooter(session.shop);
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

    return json({ success: true });
  } catch (error) {
    return json({ success: false, error: error.message }, { status: 400 });
  }
};

export default function FooterPreviewPage() {
  const { footer, currentPlan, isLocked, isActive, installedCustomization } =
    useLoaderData();
  const actionData = useActionData();
  const submit = useSubmit();
  const navigate = useNavigate();
  const navigation = useNavigation();

  const [viewportMode, setViewportMode] = useState("desktop");
  const [toastMessage, setToastMessage] = useState(null);
  const [toastTone, setToastTone] = useState("success");

  const isSubmitting = navigation.state === "submitting";
  const data = installedCustomization
    ? JSON.parse(installedCustomization)
    : JSON.parse(footer.defaultData);

  useEffect(() => {
    if (!actionData) {
      return;
    }

    if (actionData.success) {
      setToastMessage(
        `✨ Successfully applied "${footer.name}" layout to your Shopify store!`,
      );
      setToastTone("success");
      return;
    }

    if (actionData.error) {
      setToastMessage(`⚠️ ${actionData.error}`);
      setToastTone("critical");
    }
  }, [actionData, footer]);

  const handleApply = () => {
    submit({ actionType: "apply" }, { method: "post" });
  };

  return (
    <Page
      backAction={{ content: "Library", onAction: () => navigate("/app") }}
      title={`Live Preview: ${footer.name}`}
      subtitle="Preview how this design appears on different screen viewports."
      primaryAction={
        isLocked
          ? {
              content: "Upgrade to Use This Design",
              onAction: () => navigate("/app/pricing"),
            }
          : {
              content: isActive ? "Customize Active Footer" : "Apply Design Instantly",
              onAction: isActive
                ? () => navigate(`/app/customize/${footer.id}`)
                : handleApply,
              disabled: isSubmitting,
            }
      }
    >
      <BlockStack gap="400">
        {toastMessage && (
          <Banner
            title="Design Updated"
            tone={toastTone}
            onDismiss={() => setToastMessage(null)}
          >
            <p>{toastMessage}</p>
          </Banner>
        )}

        {isLocked && (
          <Banner title="Premium Template Locked" tone="warning">
            <p>
              This template requires a <strong>{footer.id === "ft_4" || footer.id === "ft_6" ? "Advanced Plan" : "Pro Plan"}</strong>.
              Upgrade your subscription to unlock this layout and get full customization rights.
            </p>
          </Banner>
        )}

        <Card>
          <InlineStack align="space-between" blockAlign="center">
            <InlineStack gap="300" blockAlign="center">
              <Text variant="headingSm" as="h3">
                Device Simulator:
              </Text>
              <div style={styles.toggleGroup}>
                <button
                  style={{
                    ...styles.toggleBtn,
                    ...(viewportMode === "desktop"
                      ? styles.activeToggleBtn
                      : {}),
                  }}
                  onClick={() => setViewportMode("desktop")}
                >
                  🖥️ Desktop (Full Width)
                </button>
                <button
                  style={{
                    ...styles.toggleBtn,
                    ...(viewportMode === "mobile"
                      ? styles.activeToggleBtn
                      : {}),
                  }}
                  onClick={() => setViewportMode("mobile")}
                >
                  📱 Mobile (Responsive Portrait)
                </button>
              </div>
            </InlineStack>
            <InlineStack gap="200" blockAlign="center">
              <span style={styles.badgeLabel}>Status:</span>
              {isActive ? (
                <Badge tone="info">Active on storefront</Badge>
              ) : isLocked ? (
                <Badge tone="warning">Locked (Premium)</Badge>
              ) : (
                <Badge tone="success">Unlocked (Usable)</Badge>
              )}
            </InlineStack>
          </InlineStack>
        </Card>

        <div style={styles.viewportContainer}>
          <div
            style={{
              ...styles.simulatorFrame,
              width: viewportMode === "desktop" ? "100%" : "375px",
              borderRadius: viewportMode === "desktop" ? 8 : 36,
              border:
                viewportMode === "desktop"
                  ? "1px solid #e1e3e5"
                  : "12px solid #1f2937",
              boxShadow: "0 10px 30px rgba(0, 0, 0, 0.08)",
            }}
          >
            {/* Mock website header */}
            <div style={styles.mockNav}>
              <span style={styles.mockLogo}>🛒 StoreFront</span>
              {viewportMode === "desktop" && (
                <div style={styles.mockNavLinks}>
                  <span>Home</span>
                  <span>Shop</span>
                  <span>About</span>
                  <span>Contact</span>
                </div>
              )}
              <span style={styles.mockCart}>🛍️</span>
            </div>

            {/* Mock page body content */}
            <div style={styles.mockBody}>
              <div style={styles.mockHero}>
                <Text variant="headingXl" as="p">
                  Store Content
                </Text>
                <div style={{ marginTop: "8px" }}>
                  <Text variant="bodyMd" tone="subdued">
                    Scroll down to see your beautiful {footer.name} footer layout live.
                  </Text>
                </div>
              </div>
              <div style={styles.mockArrow}>↓</div>
            </div>

            {/* The actual footer preview container */}
            <div
              style={{
                position: "relative",
                backgroundColor: data.bgColor,
                color: data.textColor,
                padding: viewportMode === "desktop" ? "48px 40px 24px" : "32px 20px 16px",
                transition: "all 0.3s ease",
              }}
            >
              {isLocked && (
                <div style={styles.lockedOverlay}>
                  <div style={styles.lockBadge}>
                    <span style={{ fontSize: "28px" }}>🔒</span>
                    <span style={styles.lockTitle}>Premium Template</span>
                    <span style={styles.lockSubtitle}>
                      This design is locked under your current plan
                    </span>
                    <button
                      style={styles.unlockBtn}
                      onClick={() => navigate("/app/pricing")}
                    >
                      Unlock Now
                    </button>
                  </div>
                </div>
              )}

              {data.customCss && (
                <style dangerouslySetInnerHTML={{ __html: data.customCss }} />
              )}

              <FooterRender data={data} isMobile={viewportMode === "mobile"} footerId={footer.id} />

              {!data.hideCredits && (
                <div style={{
                  textAlign: "center",
                  marginTop: "32px",
                  fontSize: "11px",
                  opacity: 0.6,
                  borderTop: `1px solid ${data.textColor}11`,
                  paddingTop: "16px",
                  fontFamily: "Inter, sans-serif"
                }}>
                  <a href="https://apps.shopify.com" target="_blank" rel="noopener noreferrer" style={{
                    color: data.textColor,
                    textDecoration: "none",
                    fontWeight: 500,
                    letterSpacing: "0.5px"
                  }}>
                    Powered by <span style={{ fontWeight: 700, color: data.accentColor || data.textColor }}>Footer Flex</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </BlockStack>
    </Page>
  );
}

function socialIcon(network) {
  const map = {
    facebook: "📘",
    instagram: "📸",
    twitter: "🐦",
    tiktok: "🎵",
    youtube: "🎬",
    linkedin: "💼",
    pinterest: "📌",
  };
  return map[network] || "🔗";
}

function FooterRender({ data, isMobile, footerId }) {
  switch (footerId) {
    case "ft_1":
      return <MinimalCleanRender data={data} isMobile={isMobile} />;
    case "ft_2":
      return <DarkEleganceRender data={data} isMobile={isMobile} />;
    case "ft_3":
      return <VibrantBoldRender data={data} isMobile={isMobile} />;
    case "ft_4":
      return <CorporateTrustRender data={data} isMobile={isMobile} />;
    case "ft_5":
      return <PlayfulFunRender data={data} isMobile={isMobile} />;
    case "ft_6":
      return <ClassicEcomRender data={data} isMobile={isMobile} />;
    default:
      return <MinimalCleanRender data={data} isMobile={isMobile} />;
  }
}

function MinimalCleanRender({ data, isMobile }) {
  return (
    <div style={{ fontFamily: "Inter, sans-serif" }}>
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", flexWrap: "wrap", justifyContent: "space-between", gap: isMobile ? "24px" : "40px" }}>
        {/* Brand Column */}
        <div style={{ flex: isMobile ? "1 1 100%" : "1 1 280px" }}>
          <div style={{ fontSize: "20px", fontWeight: "700", color: data.textColor, marginBottom: "12px" }}>
            {data.logo}
          </div>
          <div style={{ fontSize: "13px", color: data.textColor, opacity: 0.8, lineHeight: "1.6", maxWidth: "320px", marginBottom: "16px" }}>
            {data.description}
          </div>
          {Object.keys(data.socials || {}).length > 0 && (
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {Object.keys(data.socials).map((network) => (
                <div key={network} style={{ width: "32px", height: "32px", borderRadius: "50%", background: `${data.accentColor || data.textColor}20`, border: `1px solid ${data.accentColor || data.textColor}35`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "13px" }}>
                  {socialIcon(network)}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Links Column */}
        <div style={{ flex: isMobile ? "1 1 100%" : "1 1 150px" }}>
          <div style={{ fontSize: "13px", fontWeight: "600", color: data.textColor, marginBottom: "14px", textTransform: "uppercase", letterSpacing: "1px" }}>
            Quick Links
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {data.links?.map((link, i) => (
              <div key={i} style={{ color: data.textColor, opacity: 0.7, fontSize: "13px" }}>
                {link.title}
              </div>
            ))}
          </div>
        </div>

        {/* Newsletter Column */}
        {data.newsletterEnabled && (
          <div style={{ flex: isMobile ? "1 1 100%" : "1 1 220px" }}>
            <div style={{ fontSize: "13px", fontWeight: "600", color: data.textColor, marginBottom: "14px", textTransform: "uppercase", letterSpacing: "1px" }}>
              {data.newsletterTitle || "Newsletter"}
            </div>
            <div style={{ display: "flex", borderRadius: "8px", overflow: "hidden", border: `1px solid ${data.textColor}33` }}>
              <input type="text" placeholder="your@email.com" disabled style={{ flex: 1, padding: "8px 12px", background: `${data.textColor}11`, border: "none", color: data.textColor, fontSize: "12px", outline: "none" }} />
              <button disabled style={{ padding: "8px 14px", background: data.accentColor || data.textColor, color: "#fff", border: "none", fontWeight: "600", fontSize: "12px" }}>
                Join
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Copyright */}
      {data.copyrightText && (
        <div style={{ marginTop: "32px", paddingTop: "16px", borderTop: `1px solid ${data.textColor}20`, fontSize: "11px", color: data.textColor, opacity: 0.6, textAlign: "center" }}>
          {data.copyrightText}
        </div>
      )}
    </div>
  );
}

function DarkEleganceRender({ data, isMobile }) {
  return (
    <div style={{ fontFamily: "'Playfair Display', Georgia, serif", textAlign: "center", padding: "10px 0" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "32px" }}>
        {/* Brand section with gold top and bottom border lines */}
        <div style={{ borderTop: `1px solid ${data.accentColor || '#c9a84c'}55`, borderBottom: `1px solid ${data.accentColor || '#c9a84c'}55`, padding: "24px 40px", maxWidth: "600px", width: "100%" }}>
          <div style={{ fontSize: "26px", fontWeight: "400", letterSpacing: "3px", textTransform: "uppercase", marginBottom: "12px", color: data.accentColor || data.textColor }}>
            {data.logo}
          </div>
          <div style={{ fontSize: "13px", fontStyle: "italic", opacity: 0.8, lineHeight: "1.8", letterSpacing: "0.5px" }}>
            {data.description}
          </div>
        </div>

        {/* Links section: horizontal list for elegance */}
        <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", flexWrap: "wrap", justifyContent: "center", gap: isMobile ? "12px" : "16px 32px", fontSize: "12px", textTransform: "uppercase", letterSpacing: "1.5px" }}>
          {data.links?.map((link, i) => (
            <div key={i} style={{ opacity: 0.8 }}>
              {link.title}
            </div>
          ))}
        </div>

        {/* Newsletter Section */}
        {data.newsletterEnabled && (
          <div style={{ maxWidth: "400px", width: "100%" }}>
            <div style={{ fontSize: "11px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "2px", marginBottom: "12px", color: data.accentColor || data.textColor }}>
              {data.newsletterTitle || "Join the Inner Circle"}
            </div>
            <div style={{ display: "flex", borderBottom: `1px solid ${data.textColor}66`, paddingBottom: "6px" }}>
              <input type="text" placeholder="Enter your email address" disabled style={{ flex: 1, padding: "8px 0", background: "transparent", border: "none", color: data.textColor, fontSize: "12px", outline: "none", fontFamily: "inherit", fontStyle: "italic", textAlign: "center" }} />
              <button disabled style={{ background: "transparent", color: data.accentColor || data.textColor, border: "none", fontWeight: "600", fontSize: "11px", textTransform: "uppercase", letterSpacing: "1px", padding: "0 8px" }}>
                Join
              </button>
            </div>
          </div>
        )}

        {/* Socials section */}
        {Object.keys(data.socials || {}).length > 0 && (
          <div style={{ display: "flex", gap: "16px", justifyContent: "center" }}>
            {Object.keys(data.socials).map((network) => (
              <div key={network} style={{ width: "32px", height: "32px", borderRadius: "50%", border: `1px solid ${data.accentColor || data.textColor}44`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "13px", color: data.accentColor || data.textColor }}>
                {socialIcon(network)}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Copyright */}
      {data.copyrightText && (
        <div style={{ marginTop: "40px", paddingTop: "20px", borderTop: `1px solid ${data.textColor}11`, fontSize: "10px", letterSpacing: "1px", textTransform: "uppercase", opacity: 0.5 }}>
          {data.copyrightText}
        </div>
      )}
    </div>
  );
}

function VibrantBoldRender({ data, isMobile }) {
  return (
    <div style={{ fontFamily: "'Outfit', 'Montserrat', sans-serif", textTransform: "uppercase", padding: "10px 0" }}>
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", flexWrap: "wrap", justifyContent: "space-between", gap: "32px" }}>
        {/* Brand details */}
        <div style={{ flex: isMobile ? "1 1 100%" : "1 1 300px" }}>
          <div style={{ fontSize: "32px", fontWeight: "900", letterSpacing: "-1px", lineHeight: "1", marginBottom: "8px", borderBottom: `6px solid ${data.accentColor || '#fff'}`, display: "inline-block", paddingBottom: "4px" }}>
            {data.logo}
          </div>
          <div style={{ fontSize: "12px", fontWeight: "800", opacity: 0.9, lineHeight: "1.6", maxWidth: "340px", marginTop: "12px" }}>
            {data.description}
          </div>
        </div>

        {/* Links Grid */}
        <div style={{ flex: isMobile ? "1 1 100%" : "1 1 180px" }}>
          <div style={{ fontSize: "14px", fontWeight: "800", letterSpacing: "1px", marginBottom: "16px", borderLeft: `4px solid ${data.accentColor || '#fff'}`, paddingLeft: "8px" }}>
            Directory
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "10px", fontWeight: "800" }}>
            {data.links?.map((link, i) => (
              <div key={i} style={{ fontSize: "12px", padding: "4px 0" }}>
                👉 {link.title}
              </div>
            ))}
          </div>
        </div>

        {/* Newsletter Box */}
        {data.newsletterEnabled && (
          <div style={{ flex: isMobile ? "1 1 100%" : "1 1 240px" }}>
            <div style={{ fontSize: "14px", fontWeight: "800", letterSpacing: "1px", marginBottom: "16px", borderLeft: `4px solid ${data.accentColor || '#fff'}`, paddingLeft: "8px" }}>
              {data.newsletterTitle || "Stay updated"}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <input type="text" placeholder="YOUR EMAIL ADDRESS" disabled style={{ padding: "10px", background: "#fff", border: `3px solid ${data.textColor}`, color: "#000", fontWeight: "800", fontSize: "11px", outline: "none" }} />
              <button disabled style={{ padding: "10px", background: data.accentColor || '#fff', color: data.bgColor === '#ffffff' ? '#000' : data.bgColor, border: `3px solid ${data.textColor}`, fontWeight: "900", letterSpacing: "1px" }}>
                SUBSCRIBE NOW
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Social Media Row */}
      {Object.keys(data.socials || {}).length > 0 && (
        <div style={{ display: "flex", gap: "12px", marginTop: "32px", flexWrap: "wrap", justifyContent: isMobile ? "center" : "flex-start" }}>
          {Object.keys(data.socials).map((network) => (
            <div key={network} style={{ padding: "6px 12px", background: "#fff", color: "#000", fontWeight: "800", border: `3px solid ${data.textColor}`, display: "inline-flex", gap: "6px", alignItems: "center", fontSize: "11px" }}>
              {socialIcon(network)} {network}
            </div>
          ))}
        </div>
      )}

      {/* Copyright */}
      {data.copyrightText && (
        <div style={{ marginTop: "40px", paddingTop: "20px", borderTop: `4px solid ${data.textColor}`, fontSize: "10px", fontWeight: "800", textAlign: "center", opacity: 0.9 }}>
          {data.copyrightText}
        </div>
      )}
    </div>
  );
}

function CorporateTrustRender({ data, isMobile }) {
  return (
    <div style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", flexWrap: "wrap", justifyContent: "space-between", gap: isMobile ? "32px" : "40px" }}>
        {/* Info Column */}
        <div style={{ flex: isMobile ? "1 1 100%" : "1 1 300px" }}>
          <div style={{ fontSize: "18px", fontWeight: "bold", letterSpacing: "0.5px", marginBottom: "12px" }}>
            🏢 {data.logo}
          </div>
          <div style={{ fontSize: "12px", opacity: 0.8, lineHeight: "1.6", marginBottom: "20px" }}>
            {data.description}
          </div>
          
          {/* Trust Signals */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "11px", fontWeight: "600" }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: data.accentColor || '#42a5f5' }}>
              🛡️ <span>100% Secure Shopping Guarantee</span>
            </div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              ⭐ <span>Authorized Direct Retailer</span>
            </div>
          </div>
        </div>

        {/* Quick Links Column */}
        <div style={{ flex: isMobile ? "1 1 100%" : "1 1 150px" }}>
          <div style={{ fontSize: "12px", fontWeight: "bold", borderBottom: `2px solid ${data.accentColor || '#42a5f5'}`, paddingBottom: "6px", marginBottom: "14px", textTransform: "uppercase" }}>
            Resources
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "12px" }}>
            {data.links?.map((link, i) => (
              <div key={i} style={{ color: data.textColor, opacity: 0.8 }}>
                • {link.title}
              </div>
            ))}
          </div>
        </div>

        {/* Newsletter Column */}
        {data.newsletterEnabled && (
          <div style={{ flex: isMobile ? "1 1 100%" : "1 1 240px" }}>
            <div style={{ fontSize: "12px", fontWeight: "bold", borderBottom: `2px solid ${data.accentColor || '#42a5f5'}`, paddingBottom: "6px", marginBottom: "14px", textTransform: "uppercase" }}>
              {data.newsletterTitle || "Corporate Newsletter"}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <input type="text" placeholder="Enter business email" disabled style={{ padding: "8px 12px", background: `${data.textColor}11`, border: `1px solid ${data.textColor}44`, color: data.textColor, fontSize: "12px", outline: "none" }} />
              <button disabled style={{ padding: "8px 16px", background: data.accentColor || '#42a5f5', color: "#fff", border: "none", fontWeight: "bold", fontSize: "12px" }}>
                Submit
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Social links & Copyright */}
      <div style={{ marginTop: "40px", paddingTop: "20px", borderTop: `1px solid ${data.textColor}22`, display: "flex", flexDirection: isMobile ? "column" : "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "20px" }}>
        {data.copyrightText && (
          <span style={{ fontSize: "11px", opacity: 0.7, textAlign: isMobile ? "center" : "left", width: isMobile ? "100%" : "auto" }}>
            {data.copyrightText}
          </span>
        )}

        {Object.keys(data.socials || {}).length > 0 && (
          <div style={{ display: "flex", gap: "10px", justifyContent: isMobile ? "center" : "flex-end", width: isMobile ? "100%" : "auto" }}>
            {Object.keys(data.socials).map((network) => (
              <div key={network} style={{ width: "30px", height: "30px", border: `1px solid ${data.textColor}33`, background: `${data.textColor}0a`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12px" }}>
                {socialIcon(network)}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PlayfulFunRender({ data, isMobile }) {
  return (
    <div style={{ fontFamily: "inherit" }}>
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", flexWrap: "wrap", justifyContent: "space-between", gap: "32px" }}>
        {/* Brand Details */}
        <div style={{ flex: isMobile ? "1 1 100%" : "1 1 280px" }}>
          <div style={{ fontSize: "24px", fontWeight: "bold", color: data.accentColor || '#e91e63', marginBottom: "8px" }}>
            ✨ {data.logo} ✨
          </div>
          <div style={{ fontSize: "13px", opacity: 0.9, lineHeight: "1.6", background: "rgba(255,255,255,0.4)", padding: "12px 16px", borderRadius: "16px", border: `2px dashed ${data.textColor}44`, color: "#000" }}>
            {data.description}
          </div>
        </div>

        {/* Links */}
        <div style={{ flex: isMobile ? "1 1 100%" : "1 1 150px" }}>
          <div style={{ fontSize: "13px", fontWeight: "800", color: data.textColor, marginBottom: "14px" }}>
            🎈 Quick Fun Links
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {data.links?.map((link, i) => (
              <div key={i} style={{ color: data.textColor, opacity: 0.9, fontSize: "13px", background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: "10px", display: "inline-block", alignSelf: "flex-start", border: `1px solid ${data.textColor}11`, fontWeight: "600" }}>
                🌸 {link.title}
              </div>
            ))}
          </div>
        </div>

        {/* Newsletter */}
        {data.newsletterEnabled && (
          <div style={{ flex: isMobile ? "1 1 100%" : "1 1 240px" }}>
            <div style={{ fontSize: "13px", fontWeight: "800", color: data.textColor, marginBottom: "14px" }}>
              ✉️ {data.newsletterTitle || "Join the Fun!"}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <input type="text" placeholder="your.lovely.email@here.com" disabled style={{ padding: "8px 14px", background: "#fff", border: `2px solid ${data.textColor}44`, color: "#000", fontSize: "12px", borderRadius: "20px", outline: "none" }} />
              <button disabled style={{ padding: "8px 16px", background: data.accentColor || '#e91e63', color: "#fff", border: "none", fontWeight: "800", fontSize: "12px", borderRadius: "20px", boxShadow: "0 4px 8px rgba(0,0,0,0.05)" }}>
                Let's Go! 🚀
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Social Network & Copyright */}
      <div style={{ marginTop: "40px", display: "flex", flexDirection: "column", alignItems: "center", gap: "16px" }}>
        {Object.keys(data.socials || {}).length > 0 && (
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "center" }}>
            {Object.keys(data.socials).map((network) => (
              <div key={network} style={{ width: "32px", height: "32px", borderRadius: "50%", background: "#fff", border: `2px solid ${data.accentColor || data.textColor}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "14px" }}>
                {socialIcon(network)}
              </div>
            ))}
          </div>
        )}

        {data.copyrightText && (
          <div style={{ fontSize: "11px", opacity: 0.7, fontStyle: "italic", fontWeight: "600", textAlign: "center" }}>
            {data.copyrightText}
          </div>
        )}
      </div>
    </div>
  );
}

function ClassicEcomRender({ data, isMobile }) {
  // Split links into two columns dynamically
  const half = Math.ceil((data.links?.length || 0) / 2);
  const linksCol1 = data.links?.slice(0, half) || [];
  const linksCol2 = data.links?.slice(half) || [];

  return (
    <div style={{ fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif" }}>
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(180px, 1fr))", gap: "40px", marginBottom: "40px" }}>
        {/* Info Col */}
        <div style={{ gridColumn: isMobile ? "span 1" : "span 2" }}>
          <div style={{ fontSize: "18px", fontWeight: "bold", color: data.textColor, marginBottom: "14px" }}>
            {data.logo}
          </div>
          <div style={{ fontSize: "12px", color: data.textColor, opacity: 0.8, lineHeight: "1.6", maxWidth: "340px", marginBottom: "16px" }}>
            {data.description}
          </div>
          {Object.keys(data.socials || {}).length > 0 && (
            <div style={{ display: "flex", gap: "8px", justifyContent: isMobile ? "center" : "flex-start" }}>
              {Object.keys(data.socials).map((network) => (
                <div key={network} style={{ width: "30px", height: "30px", borderRadius: "4px", background: `${data.textColor}11`, border: `1px solid ${data.textColor}22`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12px" }}>
                  {socialIcon(network)}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Links 1 */}
        <div>
          <div style={{ fontSize: "12px", fontWeight: "700", color: data.textColor, marginBottom: "14px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
            Shop Rules
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "12px" }}>
            {linksCol1.map((link, i) => (
              <div key={i} style={{ color: data.textColor, opacity: 0.7 }}>
                {link.title}
              </div>
            ))}
          </div>
        </div>

        {/* Quick Links 2 */}
        <div>
          <div style={{ fontSize: "12px", fontWeight: "700", color: data.textColor, marginBottom: "14px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
            Information
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "12px" }}>
            {linksCol2.map((link, i) => (
              <div key={i} style={{ color: data.textColor, opacity: 0.7 }}>
                {link.title}
              </div>
            ))}
          </div>
        </div>

        {/* Newsletter */}
        {data.newsletterEnabled && (
          <div style={{ gridColumn: isMobile ? "span 1" : "span 2" }}>
            <div style={{ fontSize: "12px", fontWeight: "700", color: data.textColor, marginBottom: "14px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
              {data.newsletterTitle || "Subscribe & Save 10%"}
            </div>
            <p style={{ fontSize: "11px", opacity: 0.7, marginBottom: "12px" }}>
              Receive exclusive offers, new product launches, and shopping drops straight to your inbox.
            </p>
            <div style={{ display: "flex", maxWidth: "320px", borderRadius: "4px", overflow: "hidden", border: `1px solid ${data.textColor}33` }}>
              <input type="text" placeholder="your@email.com" disabled style={{ flex: 1, padding: "8px 12px", background: `${data.textColor}11`, border: "none", color: data.textColor, fontSize: "12px", outline: "none" }} />
              <button disabled style={{ padding: "8px 14px", background: data.accentColor || data.textColor, color: "#fff", border: "none", fontWeight: "bold", fontSize: "12px" }}>
                Join
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Bar */}
      <div style={{ borderTop: `1px solid ${data.textColor}22`, paddingTop: "20px", display: "flex", flexDirection: isMobile ? "column" : "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "20px" }}>
        {data.copyrightText && (
          <span style={{ fontSize: "11px", opacity: 0.6, textAlign: isMobile ? "center" : "left", width: isMobile ? "100%" : "auto" }}>
            {data.copyrightText}
          </span>
        )}

        {/* Payment Icons */}
        <div style={{ display: "flex", gap: "6px", alignItems: "center", justifyContent: isMobile ? "center" : "flex-end", width: isMobile ? "100%" : "auto" }}>
          {["Visa", "Mastercard", "Amex", "PayPal", "ApplePay", "ShopifyPay"].map((card) => (
            <div key={card} style={{ fontSize: "9px", fontWeight: "bold", padding: "3px 6px", background: "rgba(0,0,0,0.05)", border: `1px solid ${data.textColor}22`, borderRadius: "3px", color: data.textColor, opacity: 0.75 }}>
              {card}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const styles = {
  toggleGroup: {
    display: "flex",
    background: "#f1f2f4",
    padding: "3px",
    borderRadius: "8px",
    border: "1px solid #e1e3e5",
  },
  toggleBtn: {
    padding: "6px 12px",
    fontSize: "12px",
    fontWeight: "600",
    border: "none",
    background: "transparent",
    color: "#6d7175",
    cursor: "pointer",
    borderRadius: "6px",
    transition: "all 0.15s ease",
  },
  activeToggleBtn: {
    background: "#ffffff",
    color: "#202223",
    boxShadow: "0 1px 3px rgba(0, 0, 0, 0.08)",
  },
  badgeLabel: {
    fontSize: "13px",
    color: "#6d7175",
  },
  viewportContainer: {
    display: "flex",
    justifyContent: "center",
    alignItems: "flex-start",
    background: "#f1f2f4",
    padding: "40px 20px",
    borderRadius: "12px",
    minHeight: "65vh",
    overflowX: "auto",
  },
  simulatorFrame: {
    background: "#ffffff",
    transition: "all 0.35s cubic-bezier(0.4, 0, 0.2, 1)",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
  mockNav: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "12px 24px",
    borderBottom: "1px solid #e5e7eb",
    background: "#ffffff",
  },
  mockLogo: {
    fontWeight: "700",
    fontSize: "14px",
    color: "#1f2937",
  },
  mockNavLinks: {
    display: "flex",
    gap: "20px",
    fontSize: "13px",
    color: "#6b7280",
  },
  mockCart: {
    fontSize: "16px",
  },
  mockBody: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "60px 20px",
    color: "#9ca3af",
    textAlign: "center",
  },
  mockHero: {
    maxWidth: "400px",
  },
  mockArrow: {
    fontSize: "24px",
    marginTop: "16px",
    color: "#d1d5db",
  },
  lockedOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background:
      "linear-gradient(135deg, rgba(15, 23, 42, 0.6), rgba(15, 23, 42, 0.9))",
    backdropFilter: "blur(4px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  lockBadge: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    padding: "24px 32px",
    borderRadius: "16px",
    background: "rgba(255, 255, 255, 0.1)",
    border: "1px solid rgba(255, 255, 255, 0.2)",
    backdropFilter: "blur(8px)",
    maxWidth: "280px",
    textAlign: "center",
  },
  lockTitle: {
    color: "#ffffff",
    fontSize: "16px",
    fontWeight: "700",
  },
  lockSubtitle: {
    color: "rgba(255, 255, 255, 0.75)",
    fontSize: "12px",
    lineHeight: "1.4",
  },
  unlockBtn: {
    marginTop: "12px",
    padding: "8px 20px",
    borderRadius: "6px",
    background: "linear-gradient(135deg, #7c3aed, #a855f7)",
    color: "#ffffff",
    border: "none",
    fontWeight: "600",
    fontSize: "13px",
    cursor: "pointer",
    boxShadow: "0 4px 12px rgba(124, 58, 237, 0.3)",
    transition: "all 0.2s ease",
  },
};
