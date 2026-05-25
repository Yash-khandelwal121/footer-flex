import { json } from "@remix-run/node";
import { useLoaderData, useNavigate, useSubmit, useActionData, useNavigation } from "@remix-run/react";
import {
  Page,
  Layout,
  Card,
  Text,
  BlockStack,
  InlineStack,
  Button,
  Banner,
  Box,
  TextField,
  Checkbox,
  Divider,
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import db, { withDatabaseTimeout } from "../db.server";
import { useState, useEffect } from "react";
import { updateShopFooterMetafield } from "../services/MetafieldService.server";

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

  const installed = await withDatabaseTimeout(
    db.installedFooter.findUnique({
      where: { shop: session.shop },
    }),
    "Installed footer lookup",
  ).catch(() => null);

  const customization = installed ? JSON.parse(installed.customizationData) : {};

  return json({
    currentPlan,
    installedFooter: installed,
    customization,
    shop: session.shop,
  });
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  
  const customCss = formData.get("customCss") || "";
  const hideCredits = formData.get("hideCredits") === "true";
  const trackingEnabled = formData.get("trackingEnabled") === "true";

  const installed = await withDatabaseTimeout(
    db.installedFooter.findUnique({
      where: { shop: session.shop },
    }),
    "Installed footer lookup",
  ).catch(() => null);

  if (!installed) {
    return json({ success: false, error: "No active footer installed. Please select a template first!" }, { status: 400 });
  }

  const currentData = JSON.parse(installed.customizationData);
  const updatedData = {
    ...currentData,
    customCss,
    hideCredits,
    trackingEnabled,
  };

  // Save to database
  await withDatabaseTimeout(
    db.installedFooter.update({
      where: { shop: session.shop },
      data: {
        customizationData: JSON.stringify(updatedData),
      },
    }),
    "Installed footer update",
  );

  // Sync to Shopify
  const payload = {
    footerId: installed.footerId,
    customization: updatedData,
  };

  try {
    await updateShopFooterMetafield(admin, payload);
    return json({ success: true });
  } catch (err) {
    return json({ success: false, error: err.message }, { status: 400 });
  }
};

export default function Settings() {
  const { currentPlan, installedFooter, customization } = useLoaderData();
  const actionData = useActionData();
  const navigate = useNavigate();
  const submit = useSubmit();
  const navigation = useNavigation();

  const isSaving = navigation.state === "submitting";

  const [customCss, setCustomCss] = useState(customization.customCss || "");
  const [hideCredits, setHideCredits] = useState(customization.hideCredits || false);
  const [trackingEnabled, setTrackingEnabled] = useState(customization.trackingEnabled || false);
  const [toastMessage, setToastMessage] = useState(null);
  const [toastTone, setToastTone] = useState("success");

  useEffect(() => {
    if (actionData) {
      if (actionData.success) {
        setToastMessage("✨ Global configurations synchronized successfully!");
        setToastTone("success");
      } else if (actionData.error) {
        setToastMessage(`⚠️ ${actionData.error}`);
        setToastTone("critical");
      }
    }
  }, [actionData]);

  const handleSave = () => {
    if (!installedFooter) {
      alert("Please select and apply a footer template from the library first!");
      return;
    }
    submit({
      customCss,
      hideCredits: hideCredits.toString(),
      trackingEnabled: trackingEnabled.toString(),
    }, { method: "post" });
  };

  return (
    <Page
      title="Global Settings"
      subtitle="Configure global parameters, developer features, and styling integrations."
      backAction={{ content: "Library", onAction: () => navigate("/app") }}
      primaryAction={{
        content: "Save Configuration",
        onAction: handleSave,
        disabled: isSaving || !installedFooter,
      }}
    >
      <BlockStack gap="500">
        {toastMessage && (
          <Banner title="Settings Updated" tone={toastTone} onDismiss={() => setToastMessage(null)}>
            <p>{toastMessage}</p>
          </Banner>
        )}

        {!installedFooter && (
          <Banner title="No Active Footer Installed" tone="warning">
            <p>
              You haven't applied a footer template yet! Navigate back to the{" "}
              <Button variant="plain" onClick={() => navigate("/app")}>
                Library
              </Button>{" "}
              to select one.
            </p>
          </Banner>
        )}

        <Layout>
          {/* Main settings options */}
          <Layout.Section>
            <BlockStack gap="400">
              <Card>
                <BlockStack gap="400">
                  <Text variant="headingMd" as="h3">Global Preferences</Text>
                  
                  <Checkbox
                    label="Hide 'Powered by Footer Flex' credit line"
                    checked={hideCredits}
                    onChange={(checked) => {
                      if (currentPlan === "Free" && checked) {
                        alert("Hiding powered-by credits is a Premium feature. Please upgrade your plan!");
                      } else {
                        setHideCredits(checked);
                      }
                    }}
                    helpText="Hides our small unobtrusive credit link at the very bottom of the footer (Requires Pro or Advanced plan)."
                  />

                  <Checkbox
                    label="Enable click tracking analytics on social and quick links"
                    checked={trackingEnabled}
                    onChange={(checked) => setTrackingEnabled(checked)}
                    helpText="Gathers anonymous interaction metrics so you can optimize which links perform best."
                  />
                </BlockStack>
              </Card>

              <Card>
                <BlockStack gap="400">
                  <Text variant="headingMd" as="h3">Developer Styling Override</Text>
                  
                  <TextField
                    label="Custom Global CSS Rules"
                    value={customCss}
                    onChange={(val) => setCustomCss(val)}
                    multiline={4}
                    placeholder="/* Example */\n.footer-flex-container {\n  border-top: 2px dashed #000;\n}"
                    helpText="Inject any custom CSS overrides that will apply globally to your theme's footer element. Perfect for fine-tuning margins, fonts, or animations."
                  />
                </BlockStack>
              </Card>
            </BlockStack>
          </Layout.Section>

          {/* Sidebar / Guide */}
          <Layout.Section variant="oneThird">
            <BlockStack gap="400">
              <Card>
                <BlockStack gap="300">
                  <Text variant="headingMd" as="h3">Active Subscription</Text>
                  <InlineStack align="space-between">
                    <Text variant="bodyMd">Tier:</Text>
                    <Badge tone={currentPlan === "Free" ? "success" : "warning"}>{currentPlan}</Badge>
                  </InlineStack>
                  <Button size="small" onClick={() => navigate("/app/pricing")}>
                    Manage Plans & Billing
                  </Button>
                </BlockStack>
              </Card>

              <Card id="help">
                <BlockStack gap="300">
                  <Text variant="headingMd" as="h3">Theme Setup Guide</Text>
                  <p style={{ fontSize: "13px", lineHeight: "1.5", color: "#6d7175" }}>
                    To display Footer Flex on your store, make sure you activate the theme app extension block:
                  </p>
                  <ol style={{ fontSize: "13px", lineHeight: "1.5", color: "#202223", paddingLeft: "20px" }}>
                    <li style={{ marginBottom: "8px" }}>Open Shopify Online Store &gt; <strong>Themes</strong>.</li>
                    <li style={{ marginBottom: "8px" }}>Click <strong>Customize</strong> on your active theme.</li>
                    <li style={{ marginBottom: "8px" }}>Select <strong>App embeds</strong> from the left sidebar panel.</li>
                    <li>Toggle the <strong>Footer Flex Embed</strong> switch to ON and click <strong>Save</strong>.</li>
                  </ol>
                </BlockStack>
              </Card>
            </BlockStack>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}

const styles = {};
