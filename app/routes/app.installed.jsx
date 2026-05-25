import { json } from "@remix-run/node";
import { useLoaderData, useNavigate } from "@remix-run/react";
import {
  Page,
  Layout,
  Card,
  Text,
  BlockStack,
  InlineStack,
  Button,
  Badge,
  Banner,
  Divider,
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import db, { withDatabaseTimeout } from "../db.server";
import { getFooter, getInstalledFooter } from "../models/Footer.server";

export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);

  const installed = await getInstalledFooter(session.shop);

  let activeFooter = null;
  let customization = null;
  if (installed) {
    activeFooter = await getFooter(installed.footerId);
    customization = JSON.parse(installed.customizationData);
  }

  const sub = await withDatabaseTimeout(
    db.subscription.findUnique({
      where: { shop: session.shop },
    }),
    "Subscription lookup",
  ).catch(() => null);

  return json({
    installed,
    activeFooter,
    customization,
    plan: sub?.plan || "Free",
    shop: session.shop,
  });
};

export default function InstalledStatus() {
  const { installed, activeFooter, customization, plan, shop } = useLoaderData();
  const navigate = useNavigate();

  return (
    <Page
      title="Storefront Installation Status"
      subtitle="View your active footer layout deployment and real-time status."
      backAction={{ content: "Library", onAction: () => navigate("/app") }}
    >
      <BlockStack gap="500">
        {installed ? (
          <Banner title="Deployment Active" tone="success">
            <p>
              Your active template <strong>{activeFooter?.name}</strong> is successfully deployed and active on shop domain: <code>{shop}</code>.
            </p>
          </Banner>
        ) : (
          <Banner title="No Template Installed" tone="warning">
            <p>
              Your store is currently not running any Footer Flex templates. Go to the Library to select one!
            </p>
          </Banner>
        )}

        <Layout>
          {installed ? (
            <>
              <Layout.Section>
                <Card>
                  <BlockStack gap="400">
                    <Text variant="headingMd" as="h3">Deployed Design Summary</Text>
                    
                    <InlineStack align="space-between">
                      <Text variant="bodyMd">Active Template:</Text>
                      <Text variant="bodyMd" as="span" style={{ fontWeight: "700" }}>{activeFooter?.name}</Text>
                    </InlineStack>

                    <InlineStack align="space-between">
                      <Text variant="bodyMd">Custom Branding Logo:</Text>
                      <Text variant="bodyMd" as="span" style={{ fontStyle: "italic" }}>"{customization?.logo}"</Text>
                    </InlineStack>

                    <InlineStack align="space-between">
                      <Text variant="bodyMd">Theme Support Status:</Text>
                      <Badge tone="success">Online Embed</Badge>
                    </InlineStack>

                    <Divider />

                    <InlineStack gap="300">
                      <Button variant="primary" onClick={() => navigate(`/app/customize/${activeFooter?.id}`)}>
                        🎨 Open Customization Editor
                      </Button>
                      <Button onClick={() => navigate(`/app/footer/${activeFooter?.id}`)}>
                        👁 Live Simulation
                      </Button>
                    </InlineStack>
                  </BlockStack>
                </Card>
              </Layout.Section>

              <Layout.Section variant="oneThird">
                <Card>
                  <BlockStack gap="300">
                    <Text variant="headingMd" as="h3">Subscription tier</Text>
                    <InlineStack align="space-between" blockAlign="center">
                      <Text variant="bodyMd">Current Plan:</Text>
                      <Badge tone={plan === "Free" ? "info" : "warning"}>{plan}</Badge>
                    </InlineStack>
                    <p style={{ fontSize: "12px", color: "#6d7175", marginTop: "4px" }}>
                      Check premium features, pricing templates, or change your billing levels.
                    </p>
                    <Button size="small" onClick={() => navigate("/app/pricing")}>
                      View SaaS Pricing
                    </Button>
                  </BlockStack>
                </Card>
              </Layout.Section>
            </>
          ) : (
            <Layout.Section>
              <Card>
                <BlockStack gap="400" align="center" inlineAlign="center" style={{ padding: "40px 0", textAlign: "center" }}>
                  <Text variant="headingLg" as="h3">Select a Footer Design to Start</Text>
                  <Text variant="bodyMd" tone="subdued">
                    To activate Footer Flex on your store, select from one of our professional, pre-engineered high-conversion layouts.
                  </Text>
                  <Button variant="primary" size="large" onClick={() => navigate("/app")}>
                    Browse Templates Library
                  </Button>
                </BlockStack>
              </Card>
            </Layout.Section>
          )}
        </Layout>
      </BlockStack>
    </Page>
  );
}
