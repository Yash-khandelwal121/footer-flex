export function isFooterUnlocked(footerId, plan = "Free") {
  const normalizedPlan = (plan || "Free").toLowerCase();
  if (normalizedPlan === "advanced" || normalizedPlan === "advanced plan") {
    return true;
  }
  if (normalizedPlan === "pro" || normalizedPlan === "pro plan") {
    return ["ft_1", "ft_2", "ft_3", "ft_5"].includes(footerId);
  }
  // Free plan
  return footerId === "ft_1";
}
