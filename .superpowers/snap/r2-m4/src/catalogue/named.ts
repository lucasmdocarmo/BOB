// Which part of the catalogue a name means, for the names that Claude gives. The palette's search is for someone who types and
// then picks. Here nobody picks, so only a whole name counts, or that of a product with plain words around it: "S3 bucket".
import { ENTRIES, KINDS, order, type Entry } from "./catalogue.ts";
import { forms } from "./search.ts";

type Vendor = NonNullable<Entry["vendor"]>;

/** With what a name begins that says whose part it is. */
const SAYS: Partial<Record<Vendor, readonly string[]>> = {
  aws: ["aws", "amazon"],
  azure: ["azure", "microsoft azure", "microsoft"],
  gcp: ["google cloud", "google", "gcp"],
  kubernetes: ["kubernetes", "k8s"],
};

/** A name in small letters, with a space for each sign: "ci cd pipelines". */
const wordsOf = (name: string): string => forms(name)[0] ?? "";

/** What nothing but Kubernetes calls so. Its other parts have plain words for names, "Node" and "Job", and it must be said with them. */
const KUBERNETES: ReadonlySet<string> = new Set(
  [
    ...["kubelet", "kube-proxy", "kube-apiserver", "kube-scheduler", "kube-controller-manager", "cloud-controller-manager"],
    ...["StatefulSet", "Stateful set", "DaemonSet", "Daemon set", "ReplicaSet", "CronJob", "HPA", "Horizontal Pod Autoscaler", "VPA", "Vertical Pod Autoscaler"],
    ...["ConfigMap", "Config map", "PVC", "PersistentVolumeClaim", "Persistent Volume Claim", "CRD", "CustomResourceDefinition", "Custom Resource Definition"],
    ...["ClusterIP", "NodePort", "EndpointSlice", "NetworkPolicy", "LimitRange", "ResourceQuota", "Pod Security Policy"],
    ...["ClusterRole", "RoleBinding", "ClusterRoleBinding", "Cluster Role Binding"],
  ].map(wordsOf),
);

/**
 * Names of other vendors' parts that are ordinary words, or mean something else as often. Their vendor must be said with them.
 * Only where it is all that the vendor calls the part, as in "Cloud DNS", does the very kind of that part do as well, if the
 * name is written as the vendor does: "Cloud monitoring" is any cloud's.
 */
const ORDINARY: ReadonlySet<string> = new Set(
  [
    // AWS
    ...["HTTP API", "REST API", "WebSocket API", "Auto Scaling group", "Relational Database Service", "Elasticsearch Service", "Quick"],
    ...["Identity and Access Management", "Secrets Manager", "Key Management Service", "Lambda function", "Time stream"],
    // Azure. AML is money laundering, too.
    ...["Function App", "App Gateway", "AML"],
    // Google
    ...["Cloud Functions", "Cloud DNS", "Cloud CDN", "Cloud Load Balancing", "Cloud Scheduler", "Cloud Tasks", "Cloud Workflows", "Cloud Datastore"],
    ...["Cloud Monitoring", "Cloud Logging", "Cloud Trace", "Cloud IAM", "Cloud KMS", "Cloud Key Management Service", "Persistent Disk", "Identity Platform", "AI Platform"],
    ...["Data flow", "Data stream", "Memory store"],
    // The CNCF
    ...["Cloud events", "CNI plugin", "CRI runtime", "GPU sharing", "API mocking", "ML pipelines", "CI/CD pipelines", "RPC framework", "WebAssembly platform", "GSLB", "ReBAC"],
    ...["Kafka operator", "Kafka on Kubernetes", "Postgres operator", "Ceph operator", "MySQL clustering", "Prometheus long-term storage", "Linux virtual machines"],
    ...["VMs on Kubernetes", "Helm chart catalogue", "Kubernetes policy engine", "Kubernetes security scanner", "Kubernetes cost monitoring"],
  ].map(wordsOf),
);

/**
 * Plain words that mean a generic part whatever the kind, and not what the catalogue has under them. Every cloud has storage,
 * and not only Google. A service mesh is what the platform gives to all services, and no single proxy.
 */
const PLAIN: ReadonlyMap<string, string> = new Map([["cloud storage", "object-storage"], ["service mesh", "platform-tool"]]);

/** How a product is named as well, by its id. The catalogue has only "Elastic Load Balancing". */
const ALSO: Readonly<Record<string, readonly string[]>> = {
  "aws-elb": ["Elastic Load Balancer"],
  "azure-database-for-postgresql": ["Azure Database PostgreSQL", "Azure Database Postgres", "Azure Database for Postgres"],
  "azure-database-for-mysql": ["Azure Database MySQL"],
};

/** The engines that a service runs, by the service's id. With one of them in its name it is still that service: "RDS PostgreSQL". */
const ENGINES: Readonly<Record<string, readonly string[]>> = {
  "aws-rds": ["postgresql", "postgres", "mysql", "mariadb"],
  "aws-aurora": ["postgresql", "postgres", "mysql", "mariadb"],
  "aws-elasticache": ["redis", "valkey", "memcached"],
  "gcp-cloud-sql": ["postgresql", "postgres", "mysql"],
};

/** Words around the name of a product that say which one of it a piece is, or how it is run. It stays that product. */
const ROLES: ReadonlySet<string> = new Set(["primary", "secondary", "replica", "read replica", "standby", "leader", "follower", "shard", "cluster", "node", "server", "instance", "managed"]);

/** The same for the products of one kind of parts, or of one generic part. */
const ROLES_OF: Readonly<Record<string, readonly string[]>> = {
  data: ["table", "data store", "datastore"],
  messaging: ["broker"],
  processing: ["job", "pipeline"],
  container: ["task"],
};

/** Names of products that are plain words beside others: an elastic cache, a secrets vault. */
const WORDS: ReadonlySet<string> = new Set(["elastic", "vault"]);

/** What runs in these is not one of them: a worker in Docker is a worker. */
const HOSTS: ReadonlySet<string> = new Set(["docker", "kubernetes"]);

/** What keeps data and is no database: files, images, volumes. */
const FILES: ReadonlySet<string> = new Set(["object-storage", "file-storage", "container-registry"]);

/** A part of a version: "v3", or the "3" and the "12" of "3.12". */
const VERSION = /^v?\d+$/;

/** What is left of a name without each of these at its beginning. */
function without(starts: readonly string[], name: string): string[] {
  const words = wordsOf(name);
  return starts.filter((start) => words.startsWith(`${start} `)).map((start) => words.slice(start.length + 1));
}

/**
 * One way to call an entry: by its name, or by another one. `isWhole` is false for a name without the vendor that it begins
 * with. `isSpelled` is false for one that is the same only without its spaces and signs. `describes` is true for what says
 * what a part is and does not name it: the catalogue writes that in small letters, "managed Kafka". `signed` is a name that is
 * hardly more than its signs, and counts only with them: "c*", or else C++ would be Cassandra.
 */
type Call = { entry: Entry; isName: boolean; isWhole: boolean; isSpelled: boolean; describes: boolean; signed: string | null };

/** A name in small letters with its signs, but without spaces. */
const signsOf = (name: string): string => name.toLowerCase().replace(/\s+/g, "");

const CALLS = new Map<string, Call[]>();
for (const e of ENTRIES) {
  const names = [e.name, ...(ALSO[e.id] ?? [])];
  for (const text of new Set([...names, ...e.aka, e.id])) {
    const isName = names.includes(text);
    const describes = !isName && /^\p{Ll}.* /u.test(text);
    const letters = wordsOf(text).replaceAll(" ", "");
    const signed = letters.length <= 2 && letters !== signsOf(text) ? signsOf(text) : null;
    for (const name of [text, ...without(e.vendor ? (SAYS[e.vendor] ?? []) : [], text)]) {
      for (const [n, form] of forms(name).entries()) {
        const calls = CALLS.get(form) ?? [];
        calls.push({ entry: e, isName, isWhole: name === text, isSpelled: n === 0, describes, signed });
        CALLS.set(form, calls);
      }
    }
  }
}

const GENERICS = new Map(ENTRIES.filter((e) => e.generic === null).map((e) => [e.id, e]));
/** The generic parts that words mean, as the whole or the end of their names: object storage is storage, and so is file storage. */
const MEANT = new Map<string, Set<Entry>>();
for (const e of GENERICS.values()) {
  for (const name of [e.name, ...e.aka].map(wordsOf)) {
    for (let end = name; end; end = end.includes(" ") ? end.slice(end.indexOf(" ") + 1) : "") MEANT.set(end, (MEANT.get(end) ?? new Set()).add(e));
  }
}
/** The words that find an entry in the palette's search, beside its names. */
const SAID = new Map(ENTRIES.map((e) => [e, new Set(e.words.map(wordsOf))]));

/** The generic part that Claude means by `kind`: by its id, or as the first of its kind. */
function genericOf(kind: string): Entry | undefined {
  const id = kind.trim().toLowerCase().replace(/[\s_]+/g, "-");
  return GENERICS.get(id) ?? GENERICS.get(KINDS.find((each) => each.id === id)?.fallback ?? "");
}

/** Whether this name means a vendor's part although the vendor is not said. `words` are those of the name. */
function speaksForItself({ entry: e, isName, isWhole, describes }: Call, part: string, words: string, generic: Entry | undefined): boolean {
  if (e.vendor === "kubernetes") return KUBERNETES.has(words);
  // What AWS makes is called "S3" and "DynamoDB". Without their maker other vendors' names are plain words: "Functions".
  if (describes || (!isWhole && e.vendor !== "aws")) return false;
  if (ORDINARY.has(words)) return part.trim() === e.name && e.generic === generic?.id;
  return isName || e.kind === generic?.kind;
}

/**
 * The entry that is called so, by its name or by another name. Nothing for a name that the catalogue does not have, or that
 * means something else there: capitals, accents, spaces and signs do not matter, and the words around a name do.
 *
 * Many parts of vendors have plain words for a name, above all those of Kubernetes. A name that says its vendor means that
 * vendor. Without it a part of no vendor comes first, and a vendor's counts only when the name speaks for itself: "Node" is no
 * node of Kubernetes. Where a word means several generic parts, `generic` says which.
 */
function called(part: string, generic: Entry | undefined): Entry | undefined {
  const words = wordsOf(part);
  const plain = GENERICS.get(PLAIN.get(words) ?? "");
  if (plain) return plain;
  const asked = [{ vendor: null, name: part }, ...Object.entries(SAYS).flatMap(([vendor, starts]) => without(starts, part).map((name) => ({ vendor, name })))];

  const found = asked.flatMap(({ vendor, name }) =>
    forms(name).flatMap((form, n) =>
      (CALLS.get(form) ?? []).flatMap((call) => {
        const { entry: e, isName } = call;
        const isSpelled = call.isSpelled && n === 0;
        const isNeutral = e.vendor === null;
        if (vendor !== null ? e.vendor !== vendor : !isNeutral && !speaksForItself(call, part, words, generic)) return [];
        if (call.signed !== null && call.signed !== signsOf(part)) return [];
        if (e.kind === "flowchart" && generic?.kind !== "flowchart") return [];
        const isOfKind = generic !== undefined && (e.generic ?? e.id) === generic.id;
        // What speaks for this entry, the most important first. What is Kubernetes' alone is as good as said.
        return [{ entry: e, speaks: [vendor !== null || e.vendor === "kubernetes", isNeutral && isOfKind, isSpelled, isNeutral, isName] }];
      }),
    ),
  );
  found.sort((a, b) => {
    const at = a.speaks.findIndex((yes, n) => yes !== b.speaks[n]);
    return at < 0 ? order(a.entry, b.entry) : a.speaks[at] ? -1 : 1;
  });
  const best = found[0]?.entry;
  // A sidecar runs in a container beside a service. What it does there, only the kind says.
  return best?.generic === null && generic && (words === "sidecar" || MEANT.get(words)?.has(generic)) ? generic : best;
}

/**
 * Whether a product is this other generic part, too, so that the words for it still mean the product. The catalogue says so
 * among the words that find the product: NGINX is a load balancer. Whatever keeps data is a database, too, but for files.
 */
function isAlso(product: Entry, other: Entry, words: string, generic: Entry | undefined): boolean {
  // A client of Slack's is not Slack.
  if (other.kind === "edge" && product.kind !== "edge") return false;
  const said = SAID.get(product);
  if (said?.has(words) || said?.has(wordsOf(other.id))) return true;
  if (other.id !== "database" || FILES.has(product.generic ?? "") || (product.kind !== "data" && product.kind !== "cache")) return false;
  // "Storage" is a word for a database. Where the kind says files, it is the disk below.
  return !(generic && FILES.has(generic.id) && MEANT.get(words)?.has(generic));
}

/** Whether these words beside a product's name only say again what it is, or which one of it. */
function saysAgain(product: Entry, words: string, generic: Entry | undefined): boolean {
  if (ROLES.has(words)) return true;
  if (HOSTS.has(product.id)) return false;
  if ([product.kind, product.generic ?? ""].some((id) => ROLES_OF[id]?.includes(words))) return true;
  if (ENGINES[product.id]?.includes(words.replace(/^for | on$/, ""))) return true;
  // A cache is in front of what is no cache, and a webhook of Stripe's is a call that comes from there.
  if (words === "webhook" || (words === "cache" && product.kind !== "cache")) return false;
  return [...(MEANT.get(words) ?? [])].some((other) => other.id === product.generic || isAlso(product, other, words, generic));
}

/** The same for all the words on one side of the name: "read replica", "cache cluster". */
function onlySay(beside: readonly string[], product: Entry, generic: Entry | undefined): boolean {
  if (beside.length === 0) return true;
  return beside.some((_, n) => {
    const text = beside.slice(0, n + 1).join(" ");
    return [text, text.replace(/s$/, "")].some((words) => saysAgain(product, words, generic)) && onlySay(beside.slice(n + 1), product, generic);
  });
}

/**
 * What a name means that has a product's name in it: the product, where there are only plain words for it around that and a
 * version behind it. The longest name counts. A word for another part means that part: a cache of MySQL's is a cache.
 */
function within(part: string, generic: Entry | undefined): Entry | undefined {
  // Its capitals stay for the names that count only as their vendor writes them.
  const written = part.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  const words = written.map(wordsOf);
  let another: Entry | undefined;
  for (let length = words.length - 1; length > 0; length--) {
    for (let at = 0; at + length <= words.length; at++) {
      const name = written.slice(at, at + length).join(" ");
      const before = words.slice(0, at);
      const behind = words.slice(at + length).filter((word) => !VERSION.test(word));
      const beside = [...before, ...behind];
      if (beside.length > 0 && WORDS.has(wordsOf(name))) continue;
      const product = called(name, generic);
      if (!product || product.generic === null) continue;
      if (onlySay(before, product, generic) && onlySay(behind, product, generic)) return product;
      if (another) continue;
      const other = called(beside.join(" "), generic);
      // For other parts the kind says more: what is called "Redis service" can be Redis or use it.
      if (other?.generic === null && ["data", "cache", "messaging"].includes(other.kind)) another = other;
    }
  }
  return another;
}

/**
 * The entry that a name means and that a piece of it can be called by. Nothing where the name has a word that would be lost
 * then: "PostgreSQL primary", or another word for a generic part, "Lambda". What such a name means, `named` says.
 */
export function known(part: string, kind: string): Entry | undefined {
  const entry = called(part, genericOf(kind));
  if (entry?.generic !== null || part.trim() === entry.id) return entry;
  return forms(part).some((form) => forms(entry.name).includes(form)) ? entry : undefined;
}

/** The part that Claude means: the one that is called so, else the product in the name, else the generic part `kind`, else a service. */
export function named(part: string, kind: string): Entry {
  const generic = genericOf(kind);
  return called(part, generic) ?? within(part, generic) ?? generic ?? GENERICS.get("service")!;
}
