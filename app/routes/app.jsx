import { Link, Outlet, useRouteError } from "@remix-run/react";
import { boundary } from "@shopify/shopify-app-remix/server";
import { NavMenu } from "@shopify/app-bridge-react";
import polarisStyles from "@shopify/polaris/build/esm/styles.css?url";
import { authenticate } from "../shopify.server";
import { json } from "@remix-run/node";

const CSP_HEADER =
  "frame-ancestors https://admin.shopify.com https://*.myshopify.com;";

export const links = () => [{ rel: "stylesheet", href: polarisStyles }];

export const loader = async ({ request }) => {
  await authenticate.admin(request);

  return json({});
};

export default function AppLayout() {
  return (
    <>
      <NavMenu>
        <Link to="/app" rel="home">
          Library
        </Link>
        <Link to="/app/pricing">Pricing</Link>
        <Link to="/app/settings">Settings</Link>
        <Link to="/app/installed">My Footer</Link>
      </NavMenu>
      <Outlet />
    </>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  const headers = new Headers(boundary.headers(headersArgs));
  headers.delete("X-Frame-Options");
  headers.set("Content-Security-Policy", CSP_HEADER);
  return headers;
};
