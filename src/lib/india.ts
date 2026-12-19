/**
 * India + Remote location alias matcher.
 * Handles common variants like bangalore/bengaluru, gurgaon/gurugram, delhi/ncr/noida,
 * and flags US/EU-only remote restrictions.
 */

export const INDIA_LOCATION_ALIASES: Record<string, string[]> = {
  india: [
    "india",
    "bengaluru",
    "bangalore",
    "mumbai",
    "hyderabad",
    "gurugram",
    "gurgaon",
    "noida",
    "delhi",
    "new delhi",
    "ncr",
    "pune",
    "chennai",
    "kolkata",
    "ahmedabad",
    "jaipur",
    "kochi",
    "indore",
    "chandigarh",
  ],
  bengaluru: ["bengaluru", "bangalore", "blr"],
  bangalore: ["bangalore", "bengaluru", "blr"],
  gurugram: ["gurugram", "gurgaon", "delhi ncr", "ncr"],
  gurgaon: ["gurgaon", "gurugram", "delhi ncr", "ncr"],
  delhi: ["delhi", "new delhi", "delhi ncr", "ncr", "gurugram", "gurgaon", "noida"],
  noida: ["noida", "greater noida", "delhi ncr", "ncr"],
  mumbai: ["mumbai", "navi mumbai", "thane", "bom"],
  hyderabad: ["hyderabad", "secunderabad", "hyd"],
  pune: ["pune", "hinjewadi"],
  chennai: ["chennai", "madras", "maa"],
};

const US_EU_ONLY_PATTERN =
  /\b(us only|usa only|u\.s\. only|united states only|north america only|eu only|europe only|uk only|emea only|must be located in the u\.?s|must reside in the u\.?s|authorized to work in the u\.?s)\b/i;

export function isUsOrEuRestrictedRemote(location: string, descriptionText = ""): boolean {
  return US_EU_ONLY_PATTERN.test(`${location}\n${descriptionText.slice(0, 1200)}`);
}

export function matchesIndiaLocation(
  jobLocation: string,
  jobRemote: boolean,
  where: string
): boolean {
  const w = where.trim().toLowerCase();
  if (!w || w === "anywhere") return true;
  if (w === "remote") return jobRemote;
  const aliases = INDIA_LOCATION_ALIASES[w] ?? [w];
  const lowerLoc = jobLocation.toLowerCase();
  return aliases.some((alias) => lowerLoc.includes(alias));
}
