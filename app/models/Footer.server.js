import db, { withDatabaseTimeout } from "../db.server";
import { isFooterUnlocked } from "../utils/planUtils";

export const INITIAL_FOOTERS = [
  {
    id: "ft_1",
    name: "Minimal Clean",
    image: "/images/footers/ft_1.png",
    premium: false,
    defaultData: JSON.stringify({
      logo: "Your Logo",
      description: "A minimal footer for clean modern brands. Simple, elegant, and effective.",
      textColor: "#333333",
      bgColor: "#ffffff",
      accentColor: "#6366f1",
      links: [
        { title: "Home", url: "/" },
        { title: "Catalog", url: "/collections/all" },
        { title: "About Us", url: "/pages/about" },
        { title: "Contact", url: "/pages/contact" }
      ],
      socials: { facebook: "#", instagram: "#", twitter: "#" },
      copyrightText: "© 2026 Your Brand. All rights reserved.",
      newsletterEnabled: true,
      newsletterTitle: "Stay Connected"
    })
  },
  {
    id: "ft_2",
    name: "Dark Elegance",
    image: "/images/footers/ft_2.png",
    premium: true,
    defaultData: JSON.stringify({
      logo: "Elegant Brand",
      description: "Luxury and dark elegance for high-end brands.",
      textColor: "#e0d5c1",
      bgColor: "#111111",
      accentColor: "#c9a84c",
      links: [
        { title: "Shop", url: "/" },
        { title: "About", url: "/pages/about" },
        { title: "Lookbook", url: "/pages/lookbook" },
        { title: "Press", url: "/pages/press" }
      ],
      socials: { facebook: "#", instagram: "#", twitter: "#", pinterest: "#" },
      copyrightText: "© 2026 Elegant Brand. Crafted with excellence.",
      newsletterEnabled: true,
      newsletterTitle: "Join the Inner Circle"
    })
  },
  {
    id: "ft_3",
    name: "Vibrant Bold",
    image: "/images/footers/ft_3.png",
    premium: true,
    defaultData: JSON.stringify({
      logo: "VIBRANT",
      description: "Stand out with bold colors and fearless design.",
      textColor: "#ffffff",
      bgColor: "#ff5722",
      accentColor: "#ffab40",
      links: [
        { title: "New Arrivals", url: "/" },
        { title: "Sale", url: "/collections/sale" },
        { title: "Blog", url: "/blogs/news" }
      ],
      socials: { instagram: "#", tiktok: "#", youtube: "#" },
      copyrightText: "© 2026 VIBRANT. Be Bold.",
      newsletterEnabled: true,
      newsletterTitle: "Get the Latest Drops"
    })
  },
  {
    id: "ft_4",
    name: "Corporate Trust",
    image: "/images/footers/ft_4.png",
    premium: true,
    defaultData: JSON.stringify({
      logo: "CorpInc",
      description: "Professional corporate footer layout with trust signals.",
      textColor: "#ffffff",
      bgColor: "#0d47a1",
      accentColor: "#42a5f5",
      links: [
        { title: "Services", url: "/" },
        { title: "Contact", url: "/pages/contact" },
        { title: "Careers", url: "/pages/careers" },
        { title: "Privacy Policy", url: "/pages/privacy" }
      ],
      socials: { linkedin: "#", twitter: "#", facebook: "#" },
      copyrightText: "© 2026 CorpInc. Building trust since day one.",
      newsletterEnabled: false,
      newsletterTitle: "Business Updates"
    })
  },
  {
    id: "ft_5",
    name: "Playful Fun",
    image: "/images/footers/ft_5.png",
    premium: true,
    defaultData: JSON.stringify({
      logo: "Funky",
      description: "Fun and playful footer design for youthful brands.",
      textColor: "#212121",
      bgColor: "#ffeb3b",
      accentColor: "#e91e63",
      links: [
        { title: "Shop Kids", url: "/" },
        { title: "New In", url: "/collections/new" },
        { title: "Gift Cards", url: "/pages/gift-cards" }
      ],
      socials: { tiktok: "#", instagram: "#", youtube: "#" },
      copyrightText: "© 2026 Funky. Made with ❤️",
      newsletterEnabled: true,
      newsletterTitle: "Join the Fun!"
    })
  },
  {
    id: "ft_6",
    name: "Classic E-com",
    image: "/images/footers/ft_6.png",
    premium: true,
    defaultData: JSON.stringify({
      logo: "StoreName",
      description: "The classic ecommerce footer with multi-column links and payment icons.",
      textColor: "#555555",
      bgColor: "#f5f5f5",
      accentColor: "#1976d2",
      links: [
        { title: "Returns", url: "/pages/returns" },
        { title: "FAQ", url: "/pages/faq" },
        { title: "Shipping", url: "/pages/shipping" },
        { title: "Terms", url: "/pages/terms" }
      ],
      socials: { facebook: "#", twitter: "#", pinterest: "#", instagram: "#" },
      copyrightText: "© 2026 StoreName. Your trusted online store.",
      newsletterEnabled: true,
      newsletterTitle: "Subscribe & Save 10%"
    })
  }
];

export async function seedFooters() {
  const count = await withDatabaseTimeout(
    db.footerTemplate.count(),
    "Footer template count",
  );

  if (count === 0) {
    await withDatabaseTimeout(
      db.footerTemplate.createMany({
        data: INITIAL_FOOTERS,
      }),
      "Footer template seed",
    );
  }
}

export async function getFooters() {
  try {
    await seedFooters();
    return await withDatabaseTimeout(
      db.footerTemplate.findMany(),
      "Footer template lookup",
    );
  } catch (error) {
    console.warn(`Using in-memory footer templates: ${error.message}`);
    return INITIAL_FOOTERS;
  }
}

export async function getFooter(id) {
  try {
    const footer = await withDatabaseTimeout(
      db.footerTemplate.findUnique({ where: { id } }),
      "Footer template lookup",
    );

    return footer || INITIAL_FOOTERS.find((template) => template.id === id);
  } catch (error) {
    console.warn(`Using in-memory footer template ${id}: ${error.message}`);
    return INITIAL_FOOTERS.find((template) => template.id === id);
  }
}

export async function getInstalledFooter(shop) {
  try {
    return await withDatabaseTimeout(
      db.installedFooter.findUnique({ where: { shop } }),
      "Installed footer lookup",
    );
  } catch (error) {
    console.warn(`Skipping installed footer lookup for ${shop}: ${error.message}`);
    return null;
  }
}

export async function saveInstalledFooter(shop, footerId, customizationData) {
  return withDatabaseTimeout(
    db.installedFooter.upsert({
      where: { shop },
      create: {
        shop,
        footerId,
        customizationData,
        active: true,
      },
      update: {
        footerId,
        customizationData,
        active: true,
      },
    }),
    "Installed footer save",
  );
}

export { isFooterUnlocked };
