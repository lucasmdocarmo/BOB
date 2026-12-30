// Which part of the catalogue a name of Claude's means.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ENTRIES, KINDS } from "../../src/catalogue/catalogue.ts";
import { known, named } from "../../src/catalogue/named.ts";

/** The kinds of parts that Claude can say. */
const GENERICS = ENTRIES.filter(({ generic }) => generic === null).map(({ id }) => id);
const idOf = (part, kind) => named(part, kind).id;
/** Each of these: a name, the generic part that Claude says it is, and the entry that is meant. */
const mean = (...rows) => {
  for (const [part, kind, id] of rows) assert.equal(idOf(part, kind), id, `${part}, ${kind}`);
};

test("a name means its part, and one that is not known the generic part", () => {
  mean(["Redis", "cache", "redis"], ["AWS Lambda", "function", "aws-lambda"], ["Frobnicator", "queue", "queue"], ["x", "nonsense", "service"]);
  mean(["", "sql", "sql"], ["", "", "service"], ["!?", "cdn", "cdn"]);
});
test("capitals, spaces, accents and signs do not matter", () => {
  mean(["  rEDIS ", "cache", "redis"], ["Rabbit-MQ", "queue", "rabbitmq"], ["pub & sub", "pubsub", "pubsub"], ["Pub/Sub", "pubsub", "pubsub"], ["postgre SQL", "sql", "postgresql"], ["Ápache Kafka", "event-log", "kafka"]);
});
test("other names count too", () => {
  mean(["Postgres", "sql", "postgresql"], ["Kafka", "queue", "kafka"], ["k8s", "container", "kubernetes"], ["message broker", "queue", "queue"], ["GKE", "container", "gcp-gke"], ["object-storage", "object-storage", "object-storage"]);
});
test("only a whole name counts", () => {
  mean(["Redis on the edge", "cache", "cache"], ["Red", "cache", "cache"], ["Load", "load-balancer", "load-balancer"]);
});

test("a product with plain words around it is that product", () => {
  mean(["S3 bucket", "object-storage", "aws-s3"], ["SQS queue", "queue", "aws-sqs"], ["Cloudflare CDN", "cdn", "cloudflare"], ["Elastic Load Balancer", "load-balancer", "aws-elb"], ["Redis cache", "cache", "redis"]);
  mean(["Postgres database", "sql", "postgresql"], ["PostgreSQL primary", "sql", "postgresql"], ["Kafka topic", "event-log", "kafka"], ["Amazon S3", "object-storage", "aws-s3"], ["AWS Lambda function", "function", "aws-lambda"]);
  // Before it, on both sides, more than one, several of them, and in signs.
  mean(["Primary PostgreSQL", "sql", "postgresql"], ["Managed Redis cluster", "cache", "redis"], ["AWS S3 bucket", "object-storage", "aws-s3"], ["Google Cloud Storage bucket", "object-storage", "gcp-cloud-storage"], ["MySQL read replica", "sql", "mysql"], ["EC2 instances", "vm", "aws-ec2"], ["RDS instance", "sql", "aws-rds"],["CDN (Cloudflare)", "cdn", "cloudflare"], ["DynamoDB table", "key-value", "aws-dynamodb"], ["K8s cluster", "container", "kubernetes"]);
  // Whatever the kind.
  for (const kind of [...GENERICS, "", "nonsense"]) mean(["S3 bucket", kind, "aws-s3"], ["Cloudflare CDN", kind, "cloudflare"], ["Redis cache", kind, "redis"], ["Elastic Load Balancer", kind, "aws-elb"]);
  // Another part's words count where the catalogue says them of the product.
  mean(["Redis pub/sub", "pubsub", "redis"], ["Redis key-value store", "key-value", "redis"], ["Kafka message broker", "queue", "kafka"], ["Pulsar broker", "event-log", "pulsar"], ["Cloudflare DNS", "dns", "cloudflare"], ["Spark job", "batch-job", "spark"], ["NGINX load balancer", "load-balancer", "nginx"], ["Cloud Run service", "service", "gcp-cloud-run"], ["ECS task", "container", "aws-ecs"],["Envoy sidecar", "container", "envoy"], ["HashiCorp Vault cluster", "secrets", "vault"]);
  // The longest name counts: "Microsoft SQL" is Azure's.
  mean(["CloudWatch Logs log store", "logs", "aws-cloudwatch-logs"], ["Microsoft SQL Server 2022", "sql", "sql-server"]);
  // What Google calls by plain words is still written as Google does.
  mean(["Cloud Tasks queue", "queue", "gcp-cloud-tasks"], ["Cloud tasks queue", "queue", "queue"], ["Cloud Storage bucket", "object-storage", "object-storage"]);
});
test("a word for another part than the product means that part", () => {
  // A cache stands in front of a store. The same for a queue, a search and a warehouse beside it.
  for (const kind of [...GENERICS, "", "nonsense"]) {
    for (const product of ["MySQL", "PostgreSQL", "MongoDB", "DynamoDB", "Elasticsearch", "S3", "Kafka", "SQL Server 2022"]) mean([`${product} cache`, kind, kind === "cdn" ? "cdn" : "cache"]);
    mean(["In-memory MySQL cache", kind, "cache"], ["Postgres queue", kind, "queue"],["Redis job queue", kind, "queue"], ["SNS queue", kind, "queue"], ["S3 search", kind, kind === "vector-db" ? "vector-db" : "search"],["MySQL data warehouse", kind, "warehouse"]);
    mean(["Redis cache", kind, "redis"], ["Memcached cache", kind, "memcached"], ["Valkey cache", kind, "valkey"], ["ElastiCache cache", kind, "aws-elasticache"]);
    // Every database is a database, and what keeps data in memory or for search is used as one. Files and messages are not kept so.
    mean(["Redis database", kind, "redis"], ["ElastiCache database", kind, "aws-elasticache"],["DynamoDB database", kind, "aws-dynamodb"], ["Elasticsearch database", kind, "elasticsearch"], ["Snowflake database", kind, "snowflake"]);
  }
  for (const product of ["S3", "SQS", "Kafka", "EBS", "SNS"]) mean([`${product} database`, "database", "database"], [`${product} database`, "sql", "sql"], [`${product} database`, "", "database"], [`${product} database`, "service", "database"]);
  mean(["S3 data store", "object-storage", "aws-s3"], ["Postgres storage", "sql", "postgresql"], ["Postgres storage", "file-storage", "file-storage"]);
  // Other parts than stores and queues are for the kind to say, also when it says nothing.
  mean(["Aurora Serverless", "", "service"], ["RDS Proxy", "", "service"], ["RDS Proxy", "reverse-proxy", "reverse-proxy"], ["Redis service", "cache", "cache"], ["Tekton Pipelines", "service", "tekton"]);
  // Only a cache is called just a cache. A CDN is an edge cache.
  mean(["Cloudflare cache", "cache", "cache"], ["Cloudflare edge cache", "cache", "cloudflare"], ["Prometheus alerts", "alerts", "alerts"], ["Envoy gateway", "api-gateway", "api-gateway"]);
  assert.equal(known("MySQL cache", "cache"), undefined, "so its name is kept");
});
test("a version behind a product says nothing", () => {
  for (const kind of ["sql", "service", ""]) mean(["PostgreSQL 16", kind, "postgresql"], ["Redis 7", kind, "redis"], ["Kafka v3", kind, "kafka"], ["MySQL 8.0.36", kind, "mysql"], ["Kubernetes 1.30", kind, "kubernetes"], ["Vault 1.15", kind, "vault"], ["Elastic 8", kind, "elasticsearch"]);
  mean(["PostgreSQL 16 primary", "sql", "postgresql"], ["Redis 7 cache", "cache", "redis"], ["PostgreSQL replica 2", "sql", "postgresql"], ["Route 53", "dns", "aws-route-53"]);
  // Not before it, not in a word, and not behind what is no product here.
  mean(["16 PostgreSQL", "cache", "cache"], ["3scale", "api-gateway", "api-gateway"], ["Redis 3scale", "api-gateway", "api-gateway"], ["Python 3.12", "service", "service"], ["Queue 2", "worker", "worker"], ["C++ 17", "service", "service"], ["Kafka v3beta", "service", "service"]);
  assert.equal(known("PostgreSQL 16", "sql"), undefined, "so its name is kept");
});
test("a name that is one or two letters without its signs counts only with them", () => {
  const kinds = [...GENERICS, "", "nonsense"];
  for (const kind of kinds) {
    for (const part of ["C", "c", "C++", "C#", "C++ service", "C# worker", "C server", "C++ 17"]) assert.equal(named(part, kind), named("", kind), `${part}, ${kind}`);
    mean(["C*", kind, "cassandra"], [" c* ", kind, "cassandra"]);
  }
  const lettersOf = (name) => name.replace(/[^\p{L}\p{N}]+/gu, "");
  const names = ENTRIES.flatMap((e) => e.aka.concat(e.name).map((name) => [name, e])).filter(([name]) => lettersOf(name).length <= 2 && lettersOf(name) !== name);
  assert.deepEqual(names.map(([name]) => name).sort(), ["I/O", "c*", "c-m"]);
  for (const [name, e] of names) {
    for (const part of [lettersOf(name), `${lettersOf(name)}#`, `Kubernetes ${lettersOf(name)}`]) {
      for (const kind of kinds.filter((kind) => kind !== e.id)) assert.notEqual(named(part, kind), e, `${part}, ${kind}`);
    }
  }
  mean(["I/O", "flow-step", "flow-data"], ["Kubernetes C-M", "worker", "k8s-c-m"], ["Kubernetes CM", "worker", "k8s-cm"]);
});
test("a service with its engine is the service", () => {
  const engines = { "aws-rds": ["RDS", "PostgreSQL", "Postgres", "MySQL", "MariaDB"], "aws-aurora": ["Aurora", "PostgreSQL", "Postgres", "MySQL", "MariaDB"], "aws-elasticache": ["ElastiCache", "Redis", "Valkey", "Memcached"], "gcp-cloud-sql": ["Cloud SQL", "PostgreSQL", "Postgres", "MySQL"] };
  for (const [id, [service, ...names]] of Object.entries(engines)) for (const name of names) mean([`${service} ${name}`, "", id], [`${service} ${name}`, "sql", id], [`${name} (${service})`, "sql", id], [`${service} for ${name}`, "cache", id], [`${name} on ${service}`, "cache", id]);
  for (const kind of ["", "sql", "database"]) mean(["Azure Database PostgreSQL", kind, "azure-database-for-postgresql"], ["Azure Database for Postgres", kind, "azure-database-for-postgresql"], ["Azure Database MySQL", kind, "azure-database-for-mysql"]);
  mean(["Amazon RDS PostgreSQL 16 primary", "sql", "aws-rds"], ["ElastiCache Redis cluster", "cache", "aws-elasticache"]);
  // No other pair is one.
  mean(["RDS Redis", "sql", "sql"], ["ElastiCache MySQL", "cache", "cache"], ["Cloud SQL MariaDB", "sql", "sql"], ["S3 PostgreSQL", "sql", "sql"], ["PostgreSQL Redis", "sql", "sql"]);
});
test("what only uses a product, runs in it or belongs to it is not that product", () => {
  mean(["Kafka consumer", "worker", "worker"], ["SQS worker", "worker", "worker"], ["Redis client", "client", "client"], ["Redis cache warmer", "worker", "worker"],["Slack client", "client", "client"], ["Stripe webhook", "service", "service"], ["Postgres proxy", "reverse-proxy", "reverse-proxy"]);
  mean(["MongoDB service", "service", "service"], ["Kubernetes sidecar", "container", "container"], ["Redis lock", "coordination", "coordination"], ["Secrets vault", "secrets", "secrets"]);
  mean(["Docker worker", "worker", "worker"], ["Kubernetes container", "container", "container"], ["Docker registry", "container-registry", "container-registry"], ["Postgres volume", "file-storage", "file-storage"], ["Postgres log", "event-log", "event-log"]);
  // Another product, and words that are no name here: a temporal table is one with times, and "elastic" says that it grows.
  mean(["Kafka Connect", "stream-processing", "stream-processing"], ["Redis Kafka", "cache", "cache"], ["Temporal table", "sql", "sql"], ["Elastic cache", "cache", "cache"], ["Elastic database", "sql", "sql"], ["Firebase mobile app", "mobile", "mobile"],["C server", "service", "service"]);
  mean(["AWS queue", "queue", "queue"], ["Azure Redis", "cache", "cache"], ["Lambda worker", "worker", "worker"]);
});
test("the generic part is found by its id, and by the kind of parts it is the first of", () => {
  mean(["Frobnicator", "load-balancer", "load-balancer"], ["Frobnicator", "Load balancer", "load-balancer"], ["Frobnicator", "object_storage", "object-storage"], ["Frobnicator", "messaging", "queue"]);
  // A technology is no generic part.
  mean(["Frobnicator", "redis", "service"], ["Frobnicator", "constructor", "service"]);
});

test("a product is not turned into another vendor's", () => {
  mean(["Redis", "cache", "redis"], ["Redis", "database", "redis"], ["Vault", "secrets", "vault"], ["etcd", "coordination", "etcd"], ["SQL Server", "sql", "sql-server"]);
  // Azure and Google call their products by plain words.
  mean(["Virtual Machines", "vm", "vm"], ["Functions", "function", "function"], ["Files", "file-storage", "file-storage"]);
});
test("a plain word stays plain, though a vendor has a part of that name", () => {
  mean(["Service", "service", "service"], ["User", "user", "user"], ["Ingress", "ingress", "ingress"], ["Volume", "file-storage", "file-storage"], ["Cron job", "scheduled-job", "scheduled-job"]);
  mean(["Scheduler", "scheduled-job", "scheduled-job"], ["Scheduler", "worker", "scheduled-job"], ["API server", "service", "service"], ["Web application firewall", "firewall", "firewall"]);
  // Kubernetes says "api" of its server, AWS "REST API" of its gateway: neither is what a service is called by.
  mean(["API", "service", "service"], ["REST API", "service", "service"]);
  for (const kind of ["service", "external-service"]) assert.equal(known("API", kind), undefined, "so its name is kept");
  // The short names of products are those of other things as well, so they count only among parts of their kind.
  mean(["IAP", "sign-in", "gcp-identity-aware-proxy"], ["IAP", "external-service", "external-service"], ["KDS", "event-log", "aws-kinesis-data-streams"], ["KDS", "client", "client"]);
});
/** The entries of this vendor that a name gives with any of the kinds. */
const vendorsOwn = (vendor, part) => [...new Set(GENERICS.map((kind) => named(part, kind)).filter((e) => e.vendor === vendor).map((e) => e.id))];

test("a plain word is no part of Kubernetes, whatever its kind", () => {
  mean(["Node", "service", "service"], ["Node", "worker", "worker"], ["Node", "container", "container"], ["Node", "vm", "vm"], ["Node", "database", "database"]);
  mean(["API", "api-gateway", "api-gateway"], ["API", "load-balancer", "load-balancer"], ["Job", "batch-job", "batch-job"], ["Job", "worker", "worker"], ["Secret", "secrets", "secrets"]);
  mean(["Group", "user", "user"], ["Master", "service", "service"], ["Endpoints", "api-gateway", "api-gateway"], ["Deployment", "container", "container"], ["Namespace", "service", "service"], ["Role", "permissions", "permissions"]);
  for (const word of ["Node", "Worker node", "API", "Job", "Secret", "Group", "Master", "Endpoints", "Deployment", "Namespace", "Role", "Limits", "Quota", "Control plane", "Service account", "Storage class", "Network policy", "Replica set", "Role binding", "CM", "NS", "PV", "SA", "CA"]) {
    assert.deepEqual(vendorsOwn("kubernetes", word), [], word);
  }
});
test("a part of Kubernetes is meant when Kubernetes is said, or when nothing else is called so", () => {
  mean(["Kubernetes Node", "service", "k8s-node"], ["K8s Secret", "secrets", "k8s-secret"], ["Kubernetes Deployment", "container", "k8s-deploy"], ["k8s job", "batch-job", "k8s-job"], ["Kubernetes API", "api-gateway", "k8s-api"], ["k8s-node", "service", "k8s-node"]);
  mean(["kubelet", "worker", "k8s-kubelet"], ["kube-proxy", "load-balancer", "k8s-k-proxy"], ["kube-scheduler", "scheduled-job", "k8s-sched"], ["kube-apiserver", "api-gateway", "k8s-api"], ["kube-controller-manager", "worker", "k8s-c-m"], ["cloud-controller-manager", "worker", "k8s-c-c-m"]);
  mean(["ConfigMap", "coordination", "k8s-cm"], ["StatefulSet", "database", "k8s-sts"], ["DaemonSet", "service", "k8s-ds"], ["ReplicaSet", "service", "k8s-rs"], ["CronJob", "scheduled-job", "k8s-cronjob"], ["HPA", "service", "k8s-hpa"], ["PersistentVolumeClaim", "file-storage", "k8s-pvc"], ["NodePort", "load-balancer", "k8s-svc"]);
  // The catalogue has these as parts of their own.
  mean(["etcd", "coordination", "etcd"], ["Ingress controller", "ingress", "ingress"], ["Pod", "container", "container"]);
});
test("a plain word is no product of a cloud, unless the cloud is said", () => {
  for (const word of ["Functions", "Function app", "Storage", "Queue", "Queues", "Events", "Cloud events", "Search", "Monitor", "Batch", "Files", "Disk", "Tables", "Identity", "Serverless containers", "Lambda", "Managed Kafka", "Managed Cassandra", "Managed instance group", "Auto scaling group", "REST API", "HTTP API", "WebSocket API", "App gateway", "Identity and access management", "Secrets manager", "Key management service", "Relational database service", "Elasticsearch service", "Quick", "AI platform", "AML", "Cloud functions", "Cloud IAM", "Data flow", "Data stream", "Memory store", "Time stream"]) {
    for (const vendor of ["aws", "azure", "gcp", "cncf"]) assert.deepEqual(vendorsOwn(vendor, word), [], `${word}, ${vendor}`);
  }
  mean(["AWS Secrets Manager", "secrets", "aws-secrets-manager"], ["Google Cloud Functions", "function", "gcp-cloud-run-functions"], ["Azure Function App", "function", "azure-functions"], ["Dataflow", "stream-processing", "gcp-dataflow"]);
  // Google calls some of its products so and nothing more. Then it has to be written as Google does, and the kind has to be just that one.
  mean(["Cloud DNS", "dns", "gcp-cloud-dns"], ["Cloud DNS", "service", "service"], ["Cloud Monitoring", "metrics", "gcp-cloud-monitoring"], ["Cloud monitoring", "metrics", "metrics"], ["Persistent disk", "file-storage", "file-storage"], ["Identity platform", "sign-in", "sign-in"]);
});
test("plain words are the plain part, whatever the kind", () => {
  // Any cloud has storage, so Google has to be said, also where it is written as Google does.
  for (const kind of [...GENERICS, "", "nonsense"]) {
    mean(["Cloud storage", kind, "object-storage"], ["Cloud Storage", kind, "object-storage"], ["Object storage", kind, "object-storage"], ["Load balancer", kind, "load-balancer"], ["Message queue", kind, "queue"], ["Function", kind, "function"]);
    // The catalogue has a mesh under the proxies that it is made of. It is something that the platform gives to all services.
    mean(["Service mesh", kind, "platform-tool"]);
    // An edge cache is a cache, too.
    mean(["Cache", kind, kind === "cdn" ? "cdn" : "cache"]);
  }
  mean(["Google Cloud Storage", "object-storage", "gcp-cloud-storage"], ["GCS", "object-storage", "gcp-cloud-storage"], ["Istio service mesh", "platform-tool", "istio"], ["Linkerd service mesh", "reverse-proxy", "linkerd"]);
});
test("the kind says what a sidecar does, and without one it is a container", () => {
  for (const kind of GENERICS) mean(["Sidecar", kind, kind]);
  mean(["Sidecar", "", "container"], ["Sidecar", "nonsense", "container"], ["Dapr sidecar", "service", "dapr"]);
});
test("a name that says more than the entry's, or another word for a plain part, is not known, so it is kept", () => {
  const isKept = (part, kind, id) => {
    assert.equal(known(part, kind), undefined, part);
    mean([part, kind, id]);
  };
  isKept("Lambda", "function", "function");
  isKept("Message broker", "queue", "queue");
  isKept("Database", "sql", "sql");
  isKept("VM", "vm", "vm");
  isKept("Service mesh", "service", "platform-tool");
  isKept("PostgreSQL primary", "sql", "postgresql");
  isKept("SQS dead-letter queue", "queue", "aws-sqs");
  // By its own name, in whatever spelling, by its id, and by another name of a product.
  for (const [part, kind, id] of [["load-balancer", "service", "load-balancer"], ["QUEUE", "worker", "queue"], ["vm", "vm", "vm"], ["sql", "sql", "sql"], ["Postgres", "sql", "postgresql"], ["Lambda function", "service", undefined], ["AWS Lambda function", "function", "aws-lambda"]]) assert.equal(known(part, kind)?.id, id, part);
});
test("what describes a project of the CNCF is not its name", () => {
  for (const word of ["Container runtime", "Distributed file system", "Developer portal", "Threat detection", "ML pipelines", "CI/CD pipelines", "Batch scheduler", "RPC framework", "Kafka operator", "Edge computing framework"]) assert.deepEqual(vendorsOwn("cncf", word), [], word);
  mean(["Harbor", "container-registry", "harbor"], ["OPA", "permissions", "open-policy-agent"], ["Knative Serving", "function", "knative"], ["cert-manager", "keys", "cert-manager"]);
});
test("a word that several generic parts are called by means the one that is the kind", () => {
  mean(["Storage", "object-storage", "object-storage"], ["Storage", "file-storage", "file-storage"], ["Storage", "database", "database"], ["Server", "service", "service"], ["Server", "vm", "vm"], ["Proxy", "api-gateway", "api-gateway"], ["Proxy", "reverse-proxy", "reverse-proxy"], ["Database", "sql", "sql"], ["Log", "logs", "logs"], ["Log", "event-log", "event-log"]);
  // Not where the kind only has something to do with the word, and not for the name of a technology.
  mean(["Queue", "worker", "queue"], ["Database", "cache", "database"], ["Vault", "secrets", "vault"], ["Redis", "sql", "redis"]);
});
test("a vendor that is named is the one that is meant", () => {
  mean(["AWS S3", "object-storage", "aws-s3"], ["Amazon S3", "object-storage", "aws-s3"], ["AWS DynamoDB", "document-db", "aws-dynamodb"], ["Google Pub/Sub", "pubsub", "gcp-pubsub"], ["GCP Cloud Storage", "object-storage", "gcp-cloud-storage"], ["Google Cloud SQL", "sql", "gcp-cloud-sql"]);
  mean(["Kubernetes Scheduler", "worker", "k8s-sched"], ["K8s Service", "load-balancer", "k8s-svc"], ["Microsoft Azure Functions", "function", "azure-functions"], ["Azure S3", "object-storage", "object-storage"]);
});
test("what AWS makes is known without its maker, as people say it", () => {
  mean(["S3", "object-storage", "aws-s3"], ["S3", "database", "aws-s3"], ["DynamoDB", "key-value", "aws-dynamodb"], ["SQS", "queue", "aws-sqs"], ["ElastiCache", "database", "aws-elasticache"], ["EC2", "vm", "aws-ec2"]);
  // But not before a generic part of that name.
  mean(["WAF", "firewall", "firewall"], ["API Gateway", "api-gateway", "api-gateway"], ["Batch", "batch-job", "batch-job"]);
});

test("a part of a system never becomes a shape of the flowchart, unless the kind says so", () => {
  mean(["Data", "database", "database"], ["Process", "service", "service"], ["Document", "document-db", "document-db"], ["Decision", "nonsense", "service"], ["Start", "worker", "worker"]);
  mean(["Decision", "flow-decision", "flow-decision"], ["Process", "flow-step", "flow-step"], ["Check the stock", "flow-decision", "flow-decision"], ["Input", "flowchart", "flow-data"]);
});

test("where two parts have the same name, the kind decides", () => {
  mean(["Web server", "service", "service"], ["Web server", "reverse-proxy", "reverse-proxy"], ["Metrics store", "metrics", "metrics"], ["Metrics store", "time-series", "time-series"]);
  mean(["File store", "object-storage", "object-storage"], ["Filestore", "file-storage", "gcp-filestore"], ["DocumentDB (with MongoDB compatibility)", "document-db", "aws-documentdb"]);
});

test("every part is found by its own name and kind, but for Kubernetes' plain words and cloud storage", () => {
  const missed = ENTRIES.filter((e) => named(e.name, e.generic ?? e.id) !== e);
  const plain = ["api", "c-m", "ca", "control-plane", "deploy", "ep", "etcd", "group", "ing", "job", "node", "ns", "pod", "pv", "role", "sa", "sc", "sched", "secret", "svc", "user", "vol"];
  assert.deepEqual(missed.map((e) => e.id).sort(), ["gcp-cloud-storage", ...plain.map((id) => `k8s-${id}`)]);
  // Where a part is found by its name, it is called by it.
  for (const e of ENTRIES.filter((e) => !missed.includes(e))) assert.equal(known(e.name, e.generic ?? e.id), e, e.id);
  for (const e of ENTRIES.filter(({ vendor }) => vendor === "kubernetes")) assert.equal(named(`Kubernetes ${e.name}`, e.generic), e, e.id);
});
test("every generic part and every kind leads somewhere", () => {
  for (const e of ENTRIES.filter(({ generic }) => generic === null)) assert.equal(named("Frobnicator", e.id), e);
  for (const kind of KINDS) assert.equal(named("Frobnicator", kind.id).kind, kind.id);
});
