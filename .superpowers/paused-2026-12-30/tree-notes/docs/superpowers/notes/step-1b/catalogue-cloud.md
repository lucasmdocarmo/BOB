> **Notes for step 1b: Cloud services and CNCF projects: names and kinds.** Written on 2026-12-23 by a research agent that read the code and pages it names. Line numbers are of that day. Schemas, names and decisions here are proposals: the plan decides.

# Cloud services and CNCF projects

Data: [catalogue-cloud.json](catalogue-cloud.json), 202 entries: 65 CNCF, 48 AWS, 47 Azure, 42 Google Cloud. Every `icon` is `null`.

**How checked.** `plan:` = `plans/2026-12-23-step-1b-pieces.md`. A script compared the data with the two other files (377 entries together) and with the listings of the vendors' packs that step 1 left in the scratch folder (file names only; no archive was opened):
- No id is used twice. Every `generic` is a generic part, and every `kind` is the kind of that generic part. Names are at most 60 characters.
- By the caption rule (plan:443, 491-494) every name fits in three lines and no word is over 14 characters.
- Every `pack` slug is in a listing.
- The search of plan:303 was imitated in Python. All claims of plan:280-290 hold on the 377 entries. Not run with the plan's own code, which does not exist yet.

## AGAINST THE PLAN

| Line | What is true | Smallest correction |
|---|---|---|
| plan:191, 303 (order of a family and of search) | CNCF projects have no place in either order, and there are 65 of them. Under "Container" they are 16 of 28 rows. | "products, **CNCF projects**, Kubernetes, cloud services" in both lines |
| plan:1138 (a cloud row names its vendor: "Pub/Sub, Google Cloud") | Nearly all AWS and Azure names begin with their vendor, so rows would read "Amazon S3, AWS" and "Azure Functions, Azure" in 176 px. Seven Google names carry "Google Cloud" in the data, because "Batch", "API Gateway" or "Workflows" says nothing on the canvas. | Add the vendor only when the name does not begin with Amazon, AWS, Azure, Microsoft or Google |
| plan:301 (`generic_missing`: add the part or take the nearest) | 31 of the 65 CNCF projects carry it: 28 "Platform tool", 3 "Container registry". All already point at the nearest part. No cloud service carries it. | See decision 1 |
| plan:244-245 (35 to 50 for each cloud) | Holds: 48, 47, 42. AWS has room for two more. | None |

## 1. CNCF

**Read from** `cncf.io/projects` (no totals on the page, so counted) and `landscape.cncf.io/api/projects/all.json` (the landscape's own data, read in five parts). Both give the same names: **41 graduated, 38 incubating, 79 together.** The landscape gives a category and a maturity. **Kind and generic part are this note's own reading,** not the landscape's.

**Licence** (README of `github.com/cncf/landscape`): Apache 2.0, and `landscape.yml` also CC BY 4.0. Crunchbase data is under Crunchbase's terms, and logos belong to their owners. Only names and maturity were used.

**In brands (14, left out of the data file):** argo, envoy, etcd, fluentd, flux, helm, istio, jaeger, kubernetes, linkerd, nats, opentelemetry, prometheus (graduated), keycloak (incubating).

**In the data file (65).** G = graduated, I = incubating. `*` = "Platform tool", `**` = "Container registry" in `generic_missing`.

| Generic part | Kind | Projects |
|---|---|---|
| container | compute | G: containerd, cri-o, dapr, karmada\*, keda\*, kubeedge\*. I: chaos-mesh\*, cni\*, confidential-containers, hami\*, litmus\*, meshery\*, open-cluster-management\*, openkruise\*, openyurt\*, operator-framework\* |
| function | compute | G: knative. I: wasmcloud |
| vm | compute | G: kubevirt. I: flatcar\*, lima\*, metal3 |
| ml-model | compute | G: kubeflow. I: kserve |
| batch-job | compute | I: volcano |
| service | compute | I: backstage\*, grpc\*, microcks\* |
| dns | edge | G: coredns. I: k8gb |
| firewall | edge | G: cilium (network policy; it is also the pod network) |
| api-gateway, ingress | entry | I: emissary-ingress, contour |
| sql | data | G: vitess. I: cloudnativepg |
| key-value | data | G: tikv |
| file-storage | data | G: cubefs, rook. I: fluid\*, longhorn |
| object-storage | data | G: dragonfly\*\*, harbor\*\*. I: artifact-hub\*\* |
| coordination | data | I: openfeature |
| pubsub, event-log | messaging | G: cloudevents\*. I: strimzi (event-log) |
| workflow | processing | G: buildpacks\*, crossplane\*. I: kubevela\*, tekton |
| metrics | observability | I: cortex, opencost\*, thanos |
| alerts | observability | G: falco |
| permissions | security | G: kyverno, open-policy-agent. I: cloud-custodian\*, kubescape\*, openfga |
| sign-in | security | G: spiffe, spire |
| keys | security | G: cert-manager, in-toto\*, tuf\*. I: notary-project\* |

- **Simple Icons 16.41.0 also has 14 of these 65,** outside the approved 62: cilium, containerd, dapr, falco, harbor, knative, rook, vitess, artifacthub, backstage, longhorn, tekton, thanos, wasmcloud.
- **For part 1d:** seven ids differ from their folder in `cncf/artwork`, and three more have no icon where the importer looks:

| Id | Folder | | Id | Folder |
|---|---|---|---|---|
| cri-o | crio | | metal3 | metal3-io |
| artifact-hub | artifacthub | | notary-project | notary |
| chaos-mesh | chaosmesh | | operator-framework | operatorframework |
| cloud-custodian | cloudcustodian | | lima, meshery, openfeature | no `icon/color` folder |

## 2. The services of the three clouds

Id, name, full name (in `aka` when `name` is the short one), kind, generic part and `pack` are in the data file. The table of section 3 lists every id. The rules behind them:

- **`name` is what people say, in the vendor's own spelling:** "Amazon S3", with "Amazon Simple Storage Service" in `aka`. It becomes the caption and is what Claude reads. "S3" alone is found through the name's second word.
- **Vendors renamed much in 2025 and 2026.** The known name stays in `name`, the new one goes into `aka`, and the id does not change:

| Id | `name` | New name, in `aka` | Read on |
|---|---|---|---|
| gcp-dataproc | Dataproc | Managed Service for Apache Spark | cloud.google.com/products, managed-spark release notes |
| gcp-cloud-composer | Cloud Composer | Managed Service for Apache Airflow | the same, composer docs |
| gcp-vertex-ai | Vertex AI | Gemini Enterprise Agent Platform (22 April 2026) | Google Cloud blog, product list |
| azure-ai-search | Azure AI Search | Foundry IQ (the page says "Foundry IQ (Azure AI Search)") | learn.microsoft.com, 2026-11-17 |
| aws-quicksight | Amazon QuickSight | AWS Quick Sight, a part of AWS Quick | QuickSight user guide |

- **Taken the other way round,** because the new name has already won or the old service ends: Azure Managed Redis (Azure Cache for Redis takes no new customers and ends in steps, in March 2027 and on 30 September 2028), Azure Front Door (Azure CDN classic ends on 30 September 2027), Cloud Run functions (Cloud Functions), Spanner, Microsoft Entra ID (Azure AD), Amazon Data Firehose.
- **Azure DocumentDB is a new, second product** (before: vCore-based Azure Cosmos DB for MongoDB). It is neither Amazon DocumentDB nor the first Azure DocumentDB, which became Cosmos DB.
- **AWS in maintenance** (no new customers, `docs.aws.amazon.com/general/latest/gr/maintenance_services.html`): App Runner, CloudSearch, Kendra, Timestream for LiveAnalytics. None is an entry of its own. `aws-timestream` stays for Timestream for InfluxDB.

**Pack names.** `pack` holds whole importer ids (`aws:amazon-dynamodb`), newest first. Not the plain case:

| Id | Why |
|---|---|
| aws-eventbridge-scheduler, aws-cloudwatch-logs | Only a **resource** icon exists (`aws-res:...`). The second name in the list is the parent service's icon. The icons note (decision 9) imports resource icons "for search only": these two need them. |
| azure-entra-id | `azure-active-directory` is in V18 only. V25 has no icon for Entra ID itself. |
| azure-container-apps | V25 has only its environment (`container-apps-environments`) and `worker-container-app`. |
| azure-rbac, gcp-managed-kafka | No icon in any listing: `pack` is `[]`, generic icon for good. |
| azure-blob-storage, azure-table-storage | Blob Storage has only the icon of the storage account. `table` is a drawing from the "general" folder. |
| gcp-alloydb, gcp-apigee, gcp-gke, gcp-vertex-ai | From Google's core pack. The last three also have an older icon under another slug in the legacy pack; AlloyDB has none. |

**Dropped from the icons note's names** (its section 5):
- Networks: VPC, Virtual Network, Transit Gateway, VPN, ExpressRoute, Cloud NAT. A VPC is a **group type** in BOB, not a piece.
- Registries: ECR, Container Registry, Artifact Registry. Build: Cloud Build. Nobody sends a request through them.
- Parts of another entry, now search words of it: Shield, MemoryDB, EC2 Auto Scaling, VM Scale Sets, SQL Managed Instance, managed identities.
- Rare in an interview: Amazon MQ, CloudTrail, Azure Firewall.

**Added,** because interviews use them: SES, Azure Communication Services, Bedrock, SageMaker, Azure OpenAI, Azure Machine Learning, Web PubSub, Azure DocumentDB, Table Storage, Azure Data Explorer, Microsoft Entra ID and External ID, Azure RBAC, Google's Managed Kafka, Firehose, Managed Flink, EventBridge Scheduler, CloudWatch Logs, QuickSight, Elastic Beanstalk, Identity-Aware Proxy.

## 3. Equivalents by generic part

Ids without their prefix (`aws-`, `azure-`, `gcp-`). Compared with Google's own table of the three clouds (`docs.cloud.google.com/docs/get-started/aws-azure-gcp-service-comparison`, 8 December 2026). `=` agrees, `~` differs (below), `.` Google does not list it or it was not compared.

| Generic part | AWS | Azure | Google Cloud | |
|---|---|---|---|---|
| dns | route-53 | dns, traffic-manager | cloud-dns | = |
| cdn | cloudfront | front-door | cloud-cdn | = |
| firewall | waf | waf | cloud-armor | = |
| external-service | ses | communication-services | - | . |
| api-gateway | api-gateway | api-management | api-gateway, apigee | = |
| load-balancer | elb | load-balancer, application-gateway | cloud-load-balancing | = |
| realtime-gateway | - | signalr, web-pubsub | - | . |
| service | elastic-beanstalk | app-service | app-engine | = |
| scheduled-job | eventbridge-scheduler | - | cloud-scheduler | ~ |
| batch-job | batch | batch | batch | = |
| function | lambda | functions | cloud-run-functions | = |
| container | ecs, eks, fargate | aks, container-apps, container-instances | gke, cloud-run | = |
| vm | ec2 | virtual-machines | compute-engine | = |
| ml-model | bedrock, sagemaker | openai, machine-learning | vertex-ai | . |
| sql | rds, aurora | sql-database, database-for-postgresql, database-for-mysql | cloud-sql, alloydb, spanner | = |
| document-db | documentdb | cosmos-db, documentdb | firestore | = |
| key-value | dynamodb | table-storage | - | ~ |
| wide-column | keyspaces | - | bigtable | ~ |
| graph-db | neptune | - | - | ~ |
| search | opensearch-service | ai-search | - | ~ |
| time-series | timestream | data-explorer | - | . |
| object-storage | s3 | blob-storage | cloud-storage | = |
| warehouse | redshift, athena | synapse-analytics | bigquery | = |
| file-storage | ebs, efs | disk-storage, files | persistent-disk, filestore | = |
| cache | elasticache | managed-redis | memorystore | = |
| queue | sqs | service-bus, queue-storage | cloud-tasks | ~ |
| event-log | kinesis-data-streams, msk | event-hubs | managed-kafka | ~ |
| pubsub | sns, eventbridge | event-grid | pubsub, eventarc | ~ |
| stream-processing | managed-flink, data-firehose | stream-analytics | dataflow, datastream | = |
| batch-processing | glue, emr | databricks, data-factory | dataproc | . |
| workflow | step-functions | logic-apps | workflows, cloud-composer | = |
| metrics | cloudwatch | monitor | cloud-monitoring | = |
| logs | cloudwatch-logs | log-analytics | cloud-logging | = |
| traces | x-ray | application-insights | cloud-trace | ~ |
| dashboards | quicksight | - | looker | ~ |
| sign-in | cognito | entra-external-id, entra-id | identity-platform, identity-aware-proxy | = |
| permissions | iam | rbac | iam | ~ |
| secrets | secrets-manager | key-vault | secret-manager | = |
| keys | kms | - | cloud-kms | ~ |

- **A service has one generic part, so some gaps are not real.** Google's table has Cosmos DB for key-value, wide-column and graph; Bigtable for key-value; DynamoDB for wide-column; Pub/Sub for queue and stream ingestion; Service Bus for publish and subscribe; Logic Apps for cron; Key Vault for keys.
- Google also names Kendra (AWS search, now in maintenance), Agent Search (its own), Amazon MQ, Power BI, "Azure Identity Management" for permissions, and "AWS Application Signals" where this table has X-Ray. For block storage it names Hyperdisk, a search word of `gcp-persistent-disk`.
- **No cloud has an entry** for vector-db, coordination, rate-limiter, reverse-proxy, ingress, worker or alerts.

## 4. Ids

1. **A catalogue id is chosen by hand and never worked out from the pack's slug.** `aws-s3` against `aws:amazon-simple-storage-service`, `azure-aks` against `azure:kubernetes-services`. The link is the `pack` list alone, so a vendor may rename a file and no board notices.
2. **Shape:** `<vendor>-<what people say>`, by the pattern of plan:219. The vendor is `aws`, `azure` or `gcp`. A CNCF project has no prefix.
3. **An importer id keeps its colon only inside the importer:** `aws:`, `aws-res:`, `azure:`, `gcp:`, `cncf:` and the slug (icons.md, section 5).
4. **Its icon's file id is `icon-` and the importer id with `-` for the colon:** `icon-aws-amazon-dynamodb`, `icon-aws-res-amazon-cloudwatch-logs`. Checked on all 1,929 names in the listings: no two meet, none meets an icon of the app, the longest is 78 characters, and all pass the pattern of plan:224.
5. **Finding the picture (1d):** the first id in `pack` whose icon was imported, else the generic part's icon. For Google, one entry lists the core and the legacy slug, which replaces the importer's alias table.
6. **A pack icon without an entry (1d)** needs a value for `catalogue`, which plan:411 types as `string`, not `null`. Use `pack-` and the importer id with `-` for the colon: `pack-aws-amazon-braket`. No entry's id may begin with `pack-`. An older BOB that meets such a piece shows its kind's fallback or `icon-unknown`, and keeps its name (plan:193-194).

## 5. What the vendors say about names

| | Names in text | Not allowed |
|---|---|---|
| **AWS**, trademark guidelines (updated 2026-11-05), sections 7, 9, 10, 13 | Fair use in plain text when it does not confuse customers or suggest sponsorship | AWS marks in the name of a product; copying AWS's product icons |
| **Microsoft**, trademark guidelines (no date shown) | Word marks may "truthfully" refer to its products | Its marks in an app's name; logos and product icons without a licence |
| **Google**, trademark guidelines | Spelled and capitalised as in its trademark list, set apart from the text | Its marks in a product's name; copying product icons |
| **Linux Foundation** (CNCF projects), trademark usage | True statements of fact, without suggesting support | Marks as part of a product's name; its logos for promotion without written permission |

- **None of the pages names diagram tools.** Naming a service in a palette is plain reference by all four texts. This is a reading of the pages, not legal advice.
- **The icon pages:** AWS lets customers and partners use its icons in architecture diagrams, and says nothing about names. Azure permits diagrams, training and documentation, and recommends the product's name close to the icon: BOB's caption does that. Google's page states no terms.
- **For the app:** use the vendors' spelling; never put a vendor's name into BOB's; draw no look-alike icons; put one sentence into `icons/NOTICE.md`: "Product names are trademarks of their owners. BOB is not made, endorsed or supported by them."

## TRAPS

1. **Merging by hand gives duplicate ids.** CoreDNS, KEDA, OPA and cert-manager are in the icons note's list of products without a logo, and are CNCF projects here. The brands file of today holds none of them. The first test of Task 2 catches it.
2. **"Dragonfly" is two things.** The CNCF project distributes images. An interview more often means the Redis-compatible store from dragonflydb.io, which has no entry. Do not give the CNCF entry the word "cache".
3. **Working out an id from a pack's file name** breaks boards at the next rename. AWS alone dropped 18 names between the two releases in the listings.
4. **Dropping `pack` from the catalogue in 1b is fine, losing it is not.** `catalogue-cloud.json` is then its only home until 1d: do not delete the note's data file after the merge.
5. **A name longer than a caption.** "Emissary-Ingress" (16 characters, one word) would show as "Emissary-Ingre...". The entry is named "Emissary Ingress", with the project's spelling in `aka`.
6. **"Amazon" as a search word outside AWS** breaks plan:290. Do not write "like Amazon S3" into MinIO's words.
7. **Protocols are not pieces.** gRPC, CloudEvents, CNI and SPIFFE are specifications: in a drawing they are the label of an arrow.
8. **"VPC", "NAT gateway" and "ECR" find no entry.** "VPC" is found only if the palette's search covers the group types, as plan:1138 says, and `search()` (plan:200) returns entries only. The palette has to search `GROUPS` itself.

## DECISIONS NEEDED

1. **The 31 CNCF projects without a fitting generic part.** Recommended: leave the 28 marked "Platform tool" out of `catalogue.json`, and keep the three registries under "Object storage". *They are tools around a system, not parts of a design, and would fill the switch menu of "Container" with 12 rows nobody wants.* 37 projects remain, above the 20 of plan:250. The other way is a new part "Platform tool" with an icon of its own.
2. **Old or new names after a rename.** Recommended: what people say in `name`, the new one in `aka`. *It is the caption, and both an interviewer and Claude know "Dataproc".* To be looked at again with each release of BOB.
3. **14 more logos from Simple Icons for CNCF projects.** Recommended: not in 1b. *The learner approves a fixed list of 62 downloads, and the generic icon works.*
4. **One generic part for each service, or several.** Recommended: one, as decided. *The gaps in section 3 are filled by search from the piece's own menu.*
5. **Firebase Cloud Messaging and Apple's push service,** which notification designs name. Recommended: no entries, but search words "fcm" and "apns" on the generic "External service". *They are in none of the three packs.*

## UNCONFIRMED

- **That interviews use exactly these services.** No list was found or searched for: the choice is the icons note's names and judgement.
- **That `azure:pubsub` is the icon of Azure Web PubSub.** The icon page only says "Azure PubSub" was added in November 2025. Opening V25 settles it.
- **Pack slugs in the real archives.** They come from public mirrors: AWS of July 2026, Azure V18 and V25, Google's core list from the icons note. An import in 1d settles them.
- **Kinds of the CNCF projects:** the pages of hami, fluid, k8gb and dragonfly were read. The others are placed by the landscape's category and general knowledge.
- **Whether Google's site terms cover its icons.** The page links them without saying so.
- **A date for Microsoft's trademark page:** none is shown.
