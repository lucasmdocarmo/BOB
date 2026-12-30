// The vendor that is said after a part's name, softly, so that parts of the same name can be told apart.
import type { Entry } from "./catalogue.ts";

/** What a vendor is called, and the words with which a name says it already. */
const VENDORS: Record<NonNullable<Entry["vendor"]>, { called: string; says: readonly string[] }> = {
  aws: { called: "AWS", says: ["aws", "amazon"] },
  azure: { called: "Azure", says: ["azure", "microsoft"] },
  gcp: { called: "Google Cloud", says: ["google", "gcp"] },
  kubernetes: { called: "Kubernetes", says: ["kubernetes", "k8s"] },
  cncf: { called: "CNCF", says: ["cncf"] },
};

/** The vendor of an entry whose name does not begin with it. */
export function vendorOf({ name, vendor }: Entry): string | undefined {
  if (vendor === null) return undefined;
  const { called, says } = VENDORS[vendor];
  const [first = ""] = name.toLowerCase().split(" ");
  return says.includes(first) ? undefined : called;
}
