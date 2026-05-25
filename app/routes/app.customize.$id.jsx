import { json } from "@remix-run/node";
import {
  useLoaderData,
  useSubmit,
  useNavigate,
  useNavigation,
  useActionData,
} from "@remix-run/react";
import {
  Page,
  Layout,
  Card,
  Text,
  TextField,
  Button,
  BlockStack,
  InlineStack,
  FormLayout,
  Divider,
  Banner,
  Box,
  Badge,
  Checkbox,
} from "@shopify/polaris";
import { useState, useEffect } from "react";
import { authenticate } from "../shopify.server";
import { updateShopFooterMetafield } from "../services/MetafieldService.server";
import { getFooter, saveInstalledFooter, getInstalledFooter } from "../models/Footer.server";
import { isFooterUnlocked } from "../utils/planUtils";

export const loader = async ({ request, params }) => {
  const { billing, redirect, session } = await authenticate.admin(request);
  const footerId = params.id;
  const footer = await getFooter(footerId);

  if (!footer) {
    throw new Response("Not Found", { status: 404 });
  }

  if (footer.premium) {
    const { getStoredPlan, syncBillingPlan } = await import(
      "../utils/billingUtils.server"
    );
    const { currentPlan: fallbackPlan } = await getStoredPlan(session.shop);
    const currentPlan = await syncBillingPlan({
      billing,
      shop: session.shop,
      fallbackPlan,
    });

    if (!isFooterUnlocked(footerId, currentPlan)) {
      return redirect("/app/pricing");
    }
  }

  // Load the shop's saved customization for this footer if it exists
  const installed = await getInstalledFooter(session.shop);

  // Use saved customization if the installed footer matches, otherwise use defaults
  const savedCustomization =
    installed?.footerId === footerId ? installed.customizationData : null;

  return json({ footer, savedCustomization });
};

export const action = async ({ request, params }) => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();

  const footerId = params.id;
  const customizationData = formData.get("customizationData");

  await saveInstalledFooter(session.shop, footerId, customizationData);

  const payload = {
    footerId,
    customization: JSON.parse(customizationData),
  };

  try {
    await updateShopFooterMetafield(admin, payload);
    return json({ success: true });
  } catch (err) {
    return json({ success: false, error: err.message }, { status: 400 });
  }
};

export default function Customize() {
  const { footer, savedCustomization } = useLoaderData();
  const actionData = useActionData();
  const submit = useSubmit();
  const navigation = useNavigation();
  const navigate = useNavigate();

  const isSaving = navigation.state === "submitting";

  // Use saved customization if available, otherwise fall back to template defaults
  const initialData = savedCustomization
    ? JSON.parse(savedCustomization)
    : JSON.parse(footer.defaultData);
  const [formData, setFormData] = useState(initialData);
  const [showSaved, setShowSaved] = useState(false);

  useEffect(() => {
    if (actionData?.success) {
      setShowSaved(true);
      const timer = setTimeout(() => setShowSaved(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [actionData]);

  const handleFieldChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleLinkChange = (index, key, value) => {
    setFormData((prev) => {
      const newLinks = [...(prev.links || [])];
      newLinks[index] = { ...newLinks[index], [key]: value };
      return { ...prev, links: newLinks };
    });
  };

  const handleAddLink = () => {
    setFormData((prev) => ({
      ...prev,
      links: [...(prev.links || []), { title: "New Link", url: "/" }],
    }));
  };

  const handleRemoveLink = (index) => {
    setFormData((prev) => ({
      ...prev,
      links: prev.links.filter((_, i) => i !== index),
    }));
  };

  const handleSocialChange = (network, value) => {
    setFormData((prev) => ({
      ...prev,
      socials: { ...prev.socials, [network]: value },
    }));
  };

  const handleAddSocial = (network) => {
    setFormData((prev) => ({
      ...prev,
      socials: { ...prev.socials, [network]: "#" },
    }));
  };

  const handleRemoveSocial = (network) => {
    setFormData((prev) => {
      const newSocials = { ...prev.socials };
      delete newSocials[network];
      return { ...prev, socials: newSocials };
    });
  };

  const handleSave = () => {
    submit(
      { customizationData: JSON.stringify(formData) },
      { method: "post" }
    );
  };

  const allSocialNetworks = [
    "facebook",
    "instagram",
    "twitter",
    "tiktok",
    "youtube",
    "linkedin",
    "pinterest",
  ];
  const availableNetworks = allSocialNetworks.filter(
    (n) => !formData.socials?.[n]
  );

  return (
    <Page
      backAction={{ content: "Library", onAction: () => navigate("/app") }}
      title={`Customize: ${footer.name}`}
      subtitle="Edit the content below — the design layout stays intact."
      primaryAction={{
        content: "Save & Publish",
        onAction: handleSave,
        loading: isSaving,
      }}
    >
      <BlockStack gap="400">
        {showSaved && (
          <Banner
            title="Footer published successfully!"
            tone="success"
            onDismiss={() => setShowSaved(false)}
          >
            <p>
              Your customized footer is now live on your storefront.
            </p>
          </Banner>
        )}

        {actionData?.success === false && (
          <Banner title="Error saving footer" tone="critical">
            <p>{actionData.error || "Please try again."}</p>
          </Banner>
        )}

        <Layout>
          {/* Editor Sidebar */}
          <Layout.Section variant="oneThird">
            <BlockStack gap="400">
              {/* Branding Section */}
              <Card padding="400">
                <BlockStack gap="400">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text variant="headingMd" as="h2">
                      Branding
                    </Text>
                    <Badge tone="info">Identity</Badge>
                  </InlineStack>

                  <FormLayout>
                    <TextField
                      label="Logo / Brand Name"
                      value={formData.logo}
                      onChange={(val) => handleFieldChange("logo", val)}
                      autoComplete="off"
                      helpText="Displayed as the footer heading"
                    />
                    <TextField
                      label="Description"
                      value={formData.description}
                      onChange={(val) => handleFieldChange("description", val)}
                      multiline={3}
                      autoComplete="off"
                    />
                    <TextField
                      label="Copyright Text"
                      value={formData.copyrightText}
                      onChange={(val) =>
                        handleFieldChange("copyrightText", val)
                      }
                      autoComplete="off"
                    />
                  </FormLayout>
                </BlockStack>
              </Card>

              {/* Colors Section */}
              <Card padding="400">
                <BlockStack gap="400">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text variant="headingMd" as="h2">
                      Colors
                    </Text>
                    <Badge tone="warning">Style</Badge>
                  </InlineStack>

                  <FormLayout>
                    <div style={styles.colorFieldRow}>
                      <div
                        style={{
                          ...styles.colorSwatch,
                          backgroundColor: formData.bgColor,
                        }}
                      />
                      <div style={{ flex: 1 }}>
                        <TextField
                          label="Background Color"
                          value={formData.bgColor}
                          onChange={(val) => handleFieldChange("bgColor", val)}
                          autoComplete="off"
                        />
                      </div>
                    </div>
                    <div style={styles.colorFieldRow}>
                      <div
                        style={{
                          ...styles.colorSwatch,
                          backgroundColor: formData.textColor,
                        }}
                      />
                      <div style={{ flex: 1 }}>
                        <TextField
                          label="Text Color"
                          value={formData.textColor}
                          onChange={(val) =>
                            handleFieldChange("textColor", val)
                          }
                          autoComplete="off"
                        />
                      </div>
                    </div>
                    <div style={styles.colorFieldRow}>
                      <div
                        style={{
                          ...styles.colorSwatch,
                          backgroundColor: formData.accentColor || "#6366f1",
                        }}
                      />
                      <div style={{ flex: 1 }}>
                        <TextField
                          label="Accent Color"
                          value={formData.accentColor || ""}
                          onChange={(val) =>
                            handleFieldChange("accentColor", val)
                          }
                          autoComplete="off"
                        />
                      </div>
                    </div>
                  </FormLayout>
                </BlockStack>
              </Card>

              {/* Links Section */}
              <Card padding="400">
                <BlockStack gap="400">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text variant="headingMd" as="h2">
                      Navigation Links
                    </Text>
                    <Badge>{formData.links?.length || 0}</Badge>
                  </InlineStack>

                  {formData.links?.map((link, index) => (
                    <div key={index} style={styles.linkRow}>
                      <div style={styles.linkFields}>
                        <TextField
                          label={`Link ${index + 1} Title`}
                          value={link.title}
                          onChange={(val) =>
                            handleLinkChange(index, "title", val)
                          }
                          autoComplete="off"
                          labelHidden
                          placeholder="Link title"
                        />
                        <TextField
                          label={`Link ${index + 1} URL`}
                          value={link.url}
                          onChange={(val) =>
                            handleLinkChange(index, "url", val)
                          }
                          autoComplete="off"
                          labelHidden
                          placeholder="/pages/about"
                        />
                      </div>
                      <button
                        style={styles.removeBtn}
                        onClick={() => handleRemoveLink(index)}
                        title="Remove link"
                      >
                        ✕
                      </button>
                    </div>
                  ))}

                  <Button onClick={handleAddLink} variant="plain">
                    + Add Link
                  </Button>
                </BlockStack>
              </Card>

              {/* Social Media Section */}
              <Card padding="400">
                <BlockStack gap="400">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text variant="headingMd" as="h2">
                      Social Media
                    </Text>
                    <Badge tone="success">
                      {Object.keys(formData.socials || {}).length} Active
                    </Badge>
                  </InlineStack>

                  {Object.entries(formData.socials || {}).map(
                    ([network, url]) => (
                      <div key={network} style={styles.linkRow}>
                        <div style={styles.socialLabel}>
                          {socialEmoji(network)}
                          <span style={styles.socialName}>{network}</span>
                        </div>
                        <div style={{ flex: 1 }}>
                          <TextField
                            label={network}
                            value={url}
                            onChange={(val) =>
                              handleSocialChange(network, val)
                            }
                            autoComplete="off"
                            labelHidden
                            placeholder={`https://${network}.com/...`}
                          />
                        </div>
                        <button
                          style={styles.removeBtn}
                          onClick={() => handleRemoveSocial(network)}
                          title={`Remove ${network}`}
                        >
                          ✕
                        </button>
                      </div>
                    )
                  )}

                  {availableNetworks.length > 0 && (
                    <InlineStack gap="200" wrap>
                      {availableNetworks.map((network) => (
                        <button
                          key={network}
                          style={styles.addSocialBtn}
                          onClick={() => handleAddSocial(network)}
                        >
                          {socialEmoji(network)} {network}
                        </button>
                      ))}
                    </InlineStack>
                  )}
                </BlockStack>
              </Card>

              {/* Newsletter Toggle */}
              <Card padding="400">
                <BlockStack gap="300">
                  <Text variant="headingMd" as="h2">
                    Newsletter
                  </Text>
                  <Checkbox
                    label="Enable newsletter signup section"
                    checked={formData.newsletterEnabled || false}
                    onChange={(val) =>
                      handleFieldChange("newsletterEnabled", val)
                    }
                  />
                  {formData.newsletterEnabled && (
                    <TextField
                      label="Newsletter Heading"
                      value={formData.newsletterTitle || ""}
                      onChange={(val) =>
                        handleFieldChange("newsletterTitle", val)
                      }
                      autoComplete="off"
                    />
                  )}
                </BlockStack>
              </Card>
            </BlockStack>
          </Layout.Section>

          {/* Live Preview Area */}
          <Layout.Section>
            <Card padding="0">
              <div style={styles.previewContainer}>
                {/* Mock store content */}
                <div style={styles.mockContent}>
                  <div style={styles.mockNav}>
                    <span style={styles.mockLogo}>🛒 Your Store</span>
                    <div style={styles.mockNavLinks}>
                      <span>Home</span>
                      <span>Shop</span>
                      <span>About</span>
                    </div>
                  </div>
                  <div style={styles.mockBody}>
                    <Text variant="headingXl" as="p" alignment="center">
                      Live Preview
                    </Text>
                    <div style={{ marginTop: "8px", textAlign: "center" }}>
                      <Text variant="bodyMd" tone="subdued">
                        Your footer will appear exactly like this on your
                        storefront
                      </Text>
                    </div>
                  </div>
                </div>

                {/* The actual footer preview */}
                <div
                  style={{
                    backgroundColor: formData.bgColor,
                    color: formData.textColor,
                    padding: "48px 40px 24px",
                    transition: "all 0.3s ease",
                  }}
                >
                  {formData.customCss && (
                    <style dangerouslySetInnerHTML={{ __html: formData.customCss }} />
                  )}
                  <LivePreview data={formData} footerId={footer.id} />

                  {!formData.hideCredits && (
                    <div style={{
                      textAlign: "center",
                      marginTop: "32px",
                      fontSize: "11px",
                      opacity: 0.6,
                      borderTop: `1px solid ${formData.textColor}11`,
                      paddingTop: "16px",
                      fontFamily: "Inter, sans-serif"
                    }}>
                      <a href="https://apps.shopify.com" target="_blank" rel="noopener noreferrer" style={{
                        color: formData.textColor,
                        textDecoration: "none",
                        fontWeight: 500,
                        letterSpacing: "0.5px"
                      }}>
                        Powered by <span style={{ fontWeight: 700, color: formData.accentColor || formData.textColor }}>Footer Flex</span>
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}

function socialEmoji(network) {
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

function LivePreview({ data, footerId }) {
  switch (footerId) {
    case "ft_1":
      return <MinimalCleanPreview data={data} />;
    case "ft_2":
      return <DarkElegancePreview data={data} />;
    case "ft_3":
      return <VibrantBoldPreview data={data} />;
    case "ft_4":
      return <CorporateTrustPreview data={data} />;
    case "ft_5":
      return <PlayfulFunPreview data={data} />;
    case "ft_6":
      return <ClassicEcomPreview data={data} />;
    default:
      return <MinimalCleanPreview data={data} />;
  }
}

function MinimalCleanPreview({ data }) {
  return (
    <div style={{ fontFamily: "Inter, sans-serif" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "40px" }}>
        {/* Brand Column */}
        <div style={{ flex: "1 1 280px" }}>
          <div style={{ fontSize: "22px", fontWeight: "700", color: data.textColor, marginBottom: "12px" }}>
            {data.logo}
          </div>
          <div style={{ fontSize: "14px", color: data.textColor, opacity: 0.75, lineHeight: "1.6", maxWidth: "320px", marginBottom: "16px" }}>
            {data.description}
          </div>
          {Object.keys(data.socials || {}).length > 0 && (
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              {Object.keys(data.socials).map((network) => (
                <div key={network} style={{ width: "36px", height: "36px", borderRadius: "50%", background: `${data.accentColor || data.textColor}22`, border: `1px solid ${data.accentColor || data.textColor}44`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "14px" }}>
                  {socialEmoji(network)}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Links Column */}
        <div style={{ flex: "1 1 150px" }}>
          <div style={{ fontSize: "14px", fontWeight: "600", color: data.textColor, marginBottom: "14px", textTransform: "uppercase", letterSpacing: "1px" }}>
            Quick Links
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {data.links?.map((link, i) => (
              <div key={i} style={{ color: data.textColor, opacity: 0.7, fontSize: "14px" }}>
                {link.title}
              </div>
            ))}
          </div>
        </div>

        {/* Newsletter Column */}
        {data.newsletterEnabled && (
          <div style={{ flex: "1 1 220px" }}>
            <div style={{ fontSize: "14px", fontWeight: "600", color: data.textColor, marginBottom: "14px", textTransform: "uppercase", letterSpacing: "1px" }}>
              {data.newsletterTitle || "Newsletter"}
            </div>
            <div style={{ display: "flex", borderRadius: "8px", overflow: "hidden", border: `1px solid ${data.textColor}33` }}>
              <input type="text" placeholder="your@email.com" disabled style={{ flex: 1, padding: "10px 14px", background: `${data.textColor}11`, border: "none", color: data.textColor, fontSize: "13px", outline: "none" }} />
              <button disabled style={{ padding: "10px 18px", background: data.accentColor || data.textColor, color: "#fff", border: "none", fontWeight: "600", fontSize: "13px" }}>
                Subscribe
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Copyright */}
      {data.copyrightText && (
        <div style={{ marginTop: "32px", paddingTop: "16px", borderTop: `1px solid ${data.textColor}22`, fontSize: "12px", color: data.textColor, opacity: 0.5, textAlign: "center" }}>
          {data.copyrightText}
        </div>
      )}
    </div>
  );
}

function DarkElegancePreview({ data }) {
  return (
    <div style={{ fontFamily: "'Playfair Display', Georgia, serif", textAlign: "center", padding: "10px 0" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "32px" }}>
        {/* Brand section with gold top and bottom border lines */}
        <div style={{ borderTop: `1px solid ${data.accentColor || '#c9a84c'}55`, borderBottom: `1px solid ${data.accentColor || '#c9a84c'}55`, padding: "24px 40px", maxWidth: "600px", width: "100%" }}>
          <div style={{ fontSize: "28px", fontWeight: "400", letterSpacing: "3px", textTransform: "uppercase", marginBottom: "12px", color: data.accentColor || data.textColor }}>
            {data.logo}
          </div>
          <div style={{ fontSize: "14px", fontStyle: "italic", opacity: 0.8, lineHeight: "1.8", letterSpacing: "0.5px" }}>
            {data.description}
          </div>
        </div>

        {/* Links section: horizontal list for elegance */}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "16px 32px", fontSize: "13px", textTransform: "uppercase", letterSpacing: "1.5px" }}>
          {data.links?.map((link, i) => (
            <div key={i} style={{ opacity: 0.8, cursor: "pointer" }}>
              {link.title}
            </div>
          ))}
        </div>

        {/* Newsletter Section */}
        {data.newsletterEnabled && (
          <div style={{ maxWidth: "400px", width: "100%" }}>
            <div style={{ fontSize: "12px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "2px", marginBottom: "12px", color: data.accentColor || data.textColor }}>
              {data.newsletterTitle || "Join the Inner Circle"}
            </div>
            <div style={{ display: "flex", borderBottom: `1px solid ${data.textColor}66`, paddingBottom: "6px" }}>
              <input type="text" placeholder="Enter your email address" disabled style={{ flex: 1, padding: "8px 0", background: "transparent", border: "none", color: data.textColor, fontSize: "13px", outline: "none", fontFamily: "inherit", fontStyle: "italic", textAlign: "center" }} />
              <button disabled style={{ background: "transparent", color: data.accentColor || data.textColor, border: "none", fontWeight: "600", fontSize: "12px", textTransform: "uppercase", letterSpacing: "1px", padding: "0 8px" }}>
                Join
              </button>
            </div>
          </div>
        )}

        {/* Socials section */}
        {Object.keys(data.socials || {}).length > 0 && (
          <div style={{ display: "flex", gap: "16px", justifyContent: "center" }}>
            {Object.keys(data.socials).map((network) => (
              <div key={network} style={{ width: "36px", height: "36px", borderRadius: "50%", border: `1px solid ${data.accentColor || data.textColor}44`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "14px", color: data.accentColor || data.textColor }}>
                {socialEmoji(network)}
              </div>
            ))}
          </div>
        )}
      </div>

      {data.copyrightText && (
        <div style={{ marginTop: "40px", paddingTop: "20px", borderTop: `1px solid ${data.textColor}11`, fontSize: "11px", letterSpacing: "1px", textTransform: "uppercase", opacity: 0.5 }}>
          {data.copyrightText}
        </div>
      )}
    </div>
  );
}

function VibrantBoldPreview({ data }) {
  return (
    <div style={{ fontFamily: "'Outfit', 'Montserrat', sans-serif", textTransform: "uppercase", padding: "10px 0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "32px" }}>
        {/* Brand details */}
        <div style={{ flex: "1 1 300px" }}>
          <div style={{ fontSize: "36px", fontWeight: "900", letterSpacing: "-1px", lineHeight: "1", marginBottom: "8px", borderBottom: `6px solid ${data.accentColor || '#fff'}`, display: "inline-block", paddingBottom: "4px" }}>
            {data.logo}
          </div>
          <div style={{ fontSize: "13px", fontWeight: "800", opacity: 0.9, lineHeight: "1.6", maxWidth: "340px", marginTop: "12px" }}>
            {data.description}
          </div>
        </div>

        {/* Links Grid */}
        <div style={{ flex: "1 1 180px" }}>
          <div style={{ fontSize: "15px", fontWeight: "800", letterSpacing: "1px", marginBottom: "16px", borderLeft: `4px solid ${data.accentColor || '#fff'}`, paddingLeft: "8px" }}>
            Directory
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "10px", fontWeight: "800" }}>
            {data.links?.map((link, i) => (
              <div key={i} style={{ fontSize: "13px", cursor: "pointer", padding: "4px 0" }}>
                👉 {link.title}
              </div>
            ))}
          </div>
        </div>

        {/* Newsletter Box */}
        {data.newsletterEnabled && (
          <div style={{ flex: "1 1 240px" }}>
            <div style={{ fontSize: "15px", fontWeight: "800", letterSpacing: "1px", marginBottom: "16px", borderLeft: `4px solid ${data.accentColor || '#fff'}`, paddingLeft: "8px" }}>
              {data.newsletterTitle || "Stay updated"}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <input type="text" placeholder="YOUR EMAIL ADDRESS" disabled style={{ padding: "12px", background: "#fff", border: `3px solid ${data.textColor}`, color: "#000", fontWeight: "800", fontSize: "12px", outline: "none" }} />
              <button disabled style={{ padding: "12px", background: data.accentColor || '#fff', color: data.bgColor === '#ffffff' ? '#000' : data.bgColor, border: `3px solid ${data.textColor}`, fontWeight: "900", letterSpacing: "1px" }}>
                SUBSCRIBE NOW
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Social Media Row */}
      {Object.keys(data.socials || {}).length > 0 && (
        <div style={{ display: "flex", gap: "12px", marginTop: "32px", flexWrap: "wrap" }}>
          {Object.keys(data.socials).map((network) => (
            <div key={network} style={{ padding: "8px 16px", background: "#fff", color: "#000", fontWeight: "800", border: `3px solid ${data.textColor}`, display: "inline-flex", gap: "6px", alignItems: "center" }}>
              {socialEmoji(network)} {network}
            </div>
          ))}
        </div>
      )}

      {data.copyrightText && (
        <div style={{ marginTop: "40px", paddingTop: "20px", borderTop: `4px solid ${data.textColor}`, fontSize: "11px", fontWeight: "800", textAlign: "center", opacity: 0.9 }}>
          {data.copyrightText}
        </div>
      )}
    </div>
  );
}

function CorporateTrustPreview({ data }) {
  return (
    <div style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "40px" }}>
        {/* Info Column */}
        <div style={{ flex: "1 1 300px" }}>
          <div style={{ fontSize: "20px", fontWeight: "bold", letterSpacing: "0.5px", marginBottom: "12px" }}>
            🏢 {data.logo}
          </div>
          <div style={{ fontSize: "13px", opacity: 0.8, lineHeight: "1.6", marginBottom: "20px" }}>
            {data.description}
          </div>
          
          {/* Trust Signals */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "12px", fontWeight: "600" }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: data.accentColor || '#42a5f5' }}>
              🛡️ <span>100% Secure Shopping Guarantee</span>
            </div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              ⭐ <span>Authorized Direct Retailer</span>
            </div>
          </div>
        </div>

        {/* Quick Links Column */}
        <div style={{ flex: "1 1 150px" }}>
          <div style={{ fontSize: "13px", fontWeight: "bold", borderBottom: `2px solid ${data.accentColor || '#42a5f5'}`, paddingBottom: "6px", marginBottom: "14px", textTransform: "uppercase" }}>
            Resources
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "13px" }}>
            {data.links?.map((link, i) => (
              <div key={i} style={{ color: data.textColor, opacity: 0.8 }}>
                • {link.title}
              </div>
            ))}
          </div>
        </div>

        {/* Newsletter Column */}
        {data.newsletterEnabled && (
          <div style={{ flex: "1 1 240px" }}>
            <div style={{ fontSize: "13px", fontWeight: "bold", borderBottom: `2px solid ${data.accentColor || '#42a5f5'}`, paddingBottom: "6px", marginBottom: "14px", textTransform: "uppercase" }}>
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
      <div style={{ marginTop: "40px", paddingTop: "20px", borderTop: `1px solid ${data.textColor}22`, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "20px" }}>
        {data.copyrightText && (
          <span style={{ fontSize: "12px", opacity: 0.7 }}>
            {data.copyrightText}
          </span>
        )}

        {Object.keys(data.socials || {}).length > 0 && (
          <div style={{ display: "flex", gap: "10px" }}>
            {Object.keys(data.socials).map((network) => (
              <div key={network} style={{ width: "30px", height: "30px", border: `1px solid ${data.textColor}33`, background: `${data.textColor}0a`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12px" }}>
                {socialEmoji(network)}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PlayfulFunPreview({ data }) {
  return (
    <div style={{ fontFamily: "inherit" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "32px" }}>
        {/* Brand Details */}
        <div style={{ flex: "1 1 280px" }}>
          <div style={{ fontSize: "26px", fontWeight: "bold", color: data.accentColor || '#e91e63', marginBottom: "8px" }}>
            ✨ {data.logo} ✨
          </div>
          <div style={{ fontSize: "14px", opacity: 0.9, lineHeight: "1.6", background: "rgba(255,255,255,0.4)", padding: "12px 16px", borderRadius: "16px", border: `2px dashed ${data.textColor}44`, color: "#000" }}>
            {data.description}
          </div>
        </div>

        {/* Links */}
        <div style={{ flex: "1 1 150px" }}>
          <div style={{ fontSize: "14px", fontWeight: "800", color: data.textColor, marginBottom: "14px" }}>
            🎈 Quick Fun Links
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {data.links?.map((link, i) => (
              <div key={i} style={{ color: data.textColor, opacity: 0.9, fontSize: "14px", background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: "10px", display: "inline-block", alignSelf: "flex-start", border: `1px solid ${data.textColor}11`, fontWeight: "600" }}>
                🌸 {link.title}
              </div>
            ))}
          </div>
        </div>

        {/* Newsletter */}
        {data.newsletterEnabled && (
          <div style={{ flex: "1 1 240px" }}>
            <div style={{ fontSize: "14px", fontWeight: "800", color: data.textColor, marginBottom: "14px" }}>
              ✉️ {data.newsletterTitle || "Join the Fun!"}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <input type="text" placeholder="your.lovely.email@here.com" disabled style={{ padding: "10px 16px", background: "#fff", border: `2px solid ${data.textColor}44`, color: "#000", fontSize: "13px", borderRadius: "20px", outline: "none" }} />
              <button disabled style={{ padding: "10px 20px", background: data.accentColor || '#e91e63', color: "#fff", border: "none", fontWeight: "800", fontSize: "13px", borderRadius: "20px", boxShadow: "0 4px 8px rgba(0,0,0,0.05)" }}>
                Let's Go! 🚀
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Social Network & Copyright */}
      <div style={{ marginTop: "40px", display: "flex", flexDirection: "column", alignItems: "center", gap: "16px" }}>
        {Object.keys(data.socials || {}).length > 0 && (
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            {Object.keys(data.socials).map((network) => (
              <div key={network} style={{ width: "36px", height: "36px", borderRadius: "50%", background: "#fff", border: `2px solid ${data.accentColor || data.textColor}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "16px" }}>
                {socialEmoji(network)}
              </div>
            ))}
          </div>
        )}

        {data.copyrightText && (
          <div style={{ fontSize: "12px", opacity: 0.7, fontStyle: "italic", fontWeight: "600" }}>
            {data.copyrightText}
          </div>
        )}
      </div>
    </div>
  );
}

function ClassicEcomPreview({ data }) {
  // Split links into two columns dynamically
  const half = Math.ceil((data.links?.length || 0) / 2);
  const linksCol1 = data.links?.slice(0, half) || [];
  const linksCol2 = data.links?.slice(half) || [];

  return (
    <div style={{ fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "40px", marginBottom: "40px" }}>
        {/* Info Col */}
        <div style={{ gridColumn: "span 2" }}>
          <div style={{ fontSize: "20px", fontWeight: "bold", color: data.textColor, marginBottom: "14px" }}>
            {data.logo}
          </div>
          <div style={{ fontSize: "13px", color: data.textColor, opacity: 0.8, lineHeight: "1.6", maxWidth: "340px", marginBottom: "16px" }}>
            {data.description}
          </div>
          {Object.keys(data.socials || {}).length > 0 && (
            <div style={{ display: "flex", gap: "8px" }}>
              {Object.keys(data.socials).map((network) => (
                <div key={network} style={{ width: "30px", height: "30px", borderRadius: "4px", background: `${data.textColor}11`, border: `1px solid ${data.textColor}22`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "13px" }}>
                  {socialEmoji(network)}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Links 1 */}
        <div>
          <div style={{ fontSize: "13px", fontWeight: "700", color: data.textColor, marginBottom: "14px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
            Shop Rules
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "13px" }}>
            {linksCol1.map((link, i) => (
              <div key={i} style={{ color: data.textColor, opacity: 0.7 }}>
                {link.title}
              </div>
            ))}
          </div>
        </div>

        {/* Quick Links 2 */}
        <div>
          <div style={{ fontSize: "13px", fontWeight: "700", color: data.textColor, marginBottom: "14px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
            Information
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "13px" }}>
            {linksCol2.map((link, i) => (
              <div key={i} style={{ color: data.textColor, opacity: 0.7 }}>
                {link.title}
              </div>
            ))}
          </div>
        </div>

        {/* Newsletter */}
        {data.newsletterEnabled && (
          <div style={{ gridColumn: "span 2" }}>
            <div style={{ fontSize: "13px", fontWeight: "700", color: data.textColor, marginBottom: "14px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
              {data.newsletterTitle || "Subscribe & Save 10%"}
            </div>
            <p style={{ fontSize: "12px", opacity: 0.7, marginBottom: "12px" }}>
              Receive exclusive offers, new product launches, and shopping drops straight to your inbox.
            </p>
            <div style={{ display: "flex", maxWidth: "320px", borderRadius: "4px", overflow: "hidden", border: `1px solid ${data.textColor}33` }}>
              <input type="text" placeholder="your@email.com" disabled style={{ flex: 1, padding: "8px 12px", background: `${data.textColor}11`, border: "none", color: data.textColor, fontSize: "13px", outline: "none" }} />
              <button disabled style={{ padding: "8px 14px", background: data.accentColor || data.textColor, color: "#fff", border: "none", fontWeight: "bold", fontSize: "13px" }}>
                Join
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Bar */}
      <div style={{ borderTop: `1px solid ${data.textColor}22`, paddingTop: "20px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "20px" }}>
        {data.copyrightText && (
          <span style={{ fontSize: "12px", opacity: 0.6 }}>
            {data.copyrightText}
          </span>
        )}

        {/* Payment Icons */}
        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
          {["Visa", "Mastercard", "Amex", "PayPal", "ApplePay", "ShopifyPay"].map((card) => (
            <div key={card} style={{ fontSize: "10px", fontWeight: "bold", padding: "3px 6px", background: "rgba(0,0,0,0.05)", border: `1px solid ${data.textColor}22`, borderRadius: "3px", color: data.textColor, opacity: 0.75 }}>
              {card}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const styles = {
  colorFieldRow: {
    display: "flex",
    alignItems: "flex-end",
    gap: "10px",
  },
  colorSwatch: {
    width: "36px",
    height: "36px",
    borderRadius: "8px",
    border: "2px solid #e5e7eb",
    flexShrink: 0,
    marginBottom: "4px",
    boxShadow: "inset 0 1px 3px rgba(0,0,0,0.15)",
  },
  linkRow: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "8px",
    background: "#f9fafb",
    borderRadius: "8px",
    border: "1px solid #f0f0f0",
  },
  linkFields: {
    flex: 1,
    display: "flex",
    gap: "8px",
  },
  removeBtn: {
    width: "28px",
    height: "28px",
    borderRadius: "50%",
    background: "#fee2e2",
    color: "#dc2626",
    border: "none",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: "bold",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    transition: "all 0.2s ease",
  },
  socialLabel: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    minWidth: "100px",
  },
  socialName: {
    fontSize: "13px",
    fontWeight: "500",
    textTransform: "capitalize",
    color: "#374151",
  },
  addSocialBtn: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    padding: "5px 10px",
    borderRadius: "6px",
    fontSize: "12px",
    fontWeight: "500",
    background: "#f3f4f6",
    color: "#4b5563",
    border: "1px solid #e5e7eb",
    cursor: "pointer",
    textTransform: "capitalize",
    transition: "all 0.2s ease",
  },
  previewContainer: {
    backgroundColor: "#f4f6f8",
    minHeight: "70vh",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "12px",
  },
  mockContent: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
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
    fontSize: "16px",
    color: "#1f2937",
  },
  mockNavLinks: {
    display: "flex",
    gap: "20px",
    fontSize: "14px",
    color: "#6b7280",
  },
  mockBody: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "40px",
    color: "#9ca3af",
  },
};
