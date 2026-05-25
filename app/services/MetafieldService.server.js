const SHOPIFY_GRAPHQL_TIMEOUT_MS = 15000;

const withTimeout = (promise, timeoutMs, label) =>
  Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`${label} timed out`)), timeoutMs);
    }),
  ]);

export async function updateShopFooterMetafield(admin, footerData) {
  const query = `
    mutation MetafieldsSet($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields {
          id
          namespace
          key
          value
        }
        userErrors {
          field
          message
        }
      }
    }
  `;

  const variables = {
    metafields: [
      {
        namespace: "footer_flex",
        key: "active_footer",
        type: "json",
        value: JSON.stringify(footerData),
        ownerId: await getShopId(admin)
      }
    ]
  };

  const response = await withTimeout(
    admin.graphql(query, { variables }),
    SHOPIFY_GRAPHQL_TIMEOUT_MS,
    "Shopify metafield update",
  );
  const responseJson = await response.json();

  if (responseJson.data?.metafieldsSet?.userErrors?.length > 0) {
    throw new Error(responseJson.data.metafieldsSet.userErrors[0].message);
  }

  return responseJson.data?.metafieldsSet?.metafields?.[0];
}

async function getShopId(admin) {
  const query = `
    query {
      shop {
        id
      }
    }
  `;
  const response = await withTimeout(
    admin.graphql(query),
    SHOPIFY_GRAPHQL_TIMEOUT_MS,
    "Shopify shop lookup",
  );
  const json = await response.json();
  return json.data.shop.id;
}
