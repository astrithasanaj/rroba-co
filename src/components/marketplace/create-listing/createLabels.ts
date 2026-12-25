import { tCategory } from "@/i18n/tCategory";
export function createValueLabel(
  value: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (value === "Uniseks") return t("create.unisex");
  if (value === "Të dyja") return t("create.both");
  if (value === "Elegante") return t("create.formal");
  const months = value.match(/^(\d+-\d+) muj$/);
  if (months?.[1]) return t("create.months", { range: months[1] });
  const years = value.match(/^(\d+-\d+) vjeç$/);
  if (years?.[1]) return t("create.years", { range: years[1] });
  return tCategory(value, t);
}
