> **Notes for step 1b: Brand and Kubernetes icons: lists, kinds, licences.** Written on 2026-12-23 by a research agent that read the code and pages it names. Line numbers are of that day. Schemas, names and decisions here are proposals: the plan decides.

# Brand and Kubernetes icons

**How checked.** Every file was read from its address into memory, checked by a script and not kept. `plan:` = `plans/2026-12-23-step-1b-pieces.md`. "Rendered" means drawn in macOS's own web view (WKWebView, macOS 27) as `<img>` pictures from base64 data URLs, at 48 and 80 px, on `#121212` and `#ffffff`. Data: [catalogue-brands.json](catalogue-brands.json), 118 entries: 62 products, 15 products without a logo, 41 Kubernetes parts. Together with the other two lists: 377 entries, no id twice.

## AGAINST THE PLAN

| Line | What is true | Evidence | Smallest correction |
|---|---|---|---|
| plan:343, `--max-filesize 200000` for every file | `data/simple-icons.json` is 458,870 bytes. curl stops with exit 56 and "Maximum file size exceeded" | Run against the address | `--max-filesize 600000` for that one file |
| plan:340, the glyph with the higher contrast | It makes 36 of 62 marks dark, among them Redis, Docker, MongoDB, NGINX and Grafana. Rendered side by side, white reads well on all ten that were tried and looks more like the brand (a judgement) | Table in section 1 | "White when it stands at least 3 to 1 against the brand's colour, else `#1b1b1f`": 20 marks turn white, 16 stay dark. Both colours in the tests (`DC382D` 4.52, `FFDD00` 1.35) keep their answer |
| plan:338, hairline `stroke-opacity="0.45"` "so that a near-black tile shows" | 0.45 gives 2.05 to 1 on the dark board. Rendered: there, but faint | Computed and rendered | `0.7`: 3.26 to 1 on the dark board |

The plan was edited while this was written, and line numbers are of its text at 01:00. Three other points are already in it: the licence's address (plan:20), the `<a>` in `cm.svg` (plan:341), the kinds without an `icon` (plan:351).

**Checked and right:** all 62 files match the exact form of plan:392 (`role`, `viewBox`, `xmlns`, `title`, one `path`), with no other character in any path and no line break at the end. All 41 Kubernetes files are ASCII, without `url(`, `href`, `@` or a backslash.

## 1. The 62 products

All 62 slugs exist in 16.41.0 (3,478 icons). Address: `https://cdn.jsdelivr.net/npm/simple-icons@16.41.0/icons/<slug>.svg`. Icon id: `icon-si-<slug>`. `vendor` is `null`, and `kind` is the kind of the generic part. Other names and search words are in the data file. The part in brackets is `generic_missing`. The names differ from Simple Icons' titles in four: Envoy (Envoy Proxy), Traefik (Traefik Proxy), NATS (NATS.io), CockroachDB (Cockroach Labs, the company).

Glyph: `white*` is white by the rule proposed above and dark by the plan's.

| Slug | Entry | Generic part | Colour | White / dark contrast | Glyph | Bytes |
|---|---|---|---|---|---|---|
| postgresql | `postgresql` | sql | 4169E1 | 4.85 / 3.54 | white | 5,205 |
| mysql | `mysql` | sql | 4479A1 | 4.67 / 3.68 | white | 3,625 |
| mariadb | `mariadb` | sql | 003545 | 13.16 / 1.30 | white | 1,373 |
| sqlite | `sqlite` | sql | 003B57 | 11.91 / 1.44 | white | 1,420 |
| redis | `redis` | cache | FF4438 | 3.42 / 5.02 | white* | 738 |
| mongodb | `mongodb` | document-db | 47A248 | 3.22 / 5.34 | white* | 527 |
| apachekafka | `kafka` | event-log | 231F20 | 16.30 / 1.05 | white | 2,724 |
| apachecassandra | `cassandra` | wide-column | 1287B1 | 4.10 / 4.19 | white* | 4,398 |
| elasticsearch | `elasticsearch` | search | 005571 | 8.27 / 2.07 | white | 477 |
| opensearch | `opensearch` | search | 005EB8 | 6.38 / 2.69 | white | 860 |
| rabbitmq | `rabbitmq` | queue | FF6600 | 2.94 / 5.85 | dark | 560 |
| nginx | `nginx` | reverse-proxy | 009639 | 3.87 / 4.43 | white* | 413 |
| docker | `docker` | container | 6172FF | 3.92 / 4.38 | white* | 283 |
| kubernetes | `kubernetes` | container (container orchestrator) | 326CE5 | 4.76 / 3.61 | white | 3,565 |
| prometheus | `prometheus` | metrics | E6522C | 3.74 / 4.58 | white* | 847 |
| grafana | `grafana` | dashboards | F46800 | 3.08 / 5.58 | white* | 3,817 |
| jaeger | `jaeger` | traces | 66CFE3 | 1.81 / 9.48 | dark | 10,389 |
| opentelemetry | `opentelemetry` | traces (telemetry collector) | 000000 | 21.00 / 1.22 | white | 1,279 |
| envoyproxy | `envoy` | reverse-proxy | AC6199 | 4.26 / 4.03 | white | 1,098 |
| istio | `istio` | reverse-proxy (service mesh) | 466BB0 | 5.26 / 3.26 | white | 162 |
| linkerd | `linkerd` | reverse-proxy (service mesh) | 2BEDA7 | 1.52 / 11.26 | dark | 1,498 |
| helm | `helm` | workflow (Platform tool) | 0F1689 | 14.03 / 1.22 | white | 1,519 |
| argo | `argo` | workflow (Platform tool) | EF7B4D | 2.76 / 6.22 | dark | 5,010 |
| flux | `flux` | workflow (Platform tool) | 5468FF | 4.37 / 3.93 | white | 1,725 |
| etcd | `etcd` | coordination | 419EDA | 2.95 / 5.83 | dark | 1,514 |
| neo4j | `neo4j` | graph-db | 4581C3 | 4.05 / 4.24 | white* | 797 |
| clickhouse | `clickhouse` | warehouse | FFCC01 | 1.51 / 11.36 | dark | 246 |
| snowflake | `snowflake` | warehouse | 29B5E8 | 2.37 / 7.25 | dark | 2,459 |
| apachespark | `spark` | batch-processing | E25A1C | 3.68 / 4.67 | white* | 1,842 |
| apacheflink | `flink` | stream-processing | E6526F | 3.62 / 4.74 | white* | 11,222 |
| temporal | `temporal` | workflow | 000000 | 21.00 / 1.22 | white | 873 |
| haproxy | `haproxy` | load-balancer | 169BD6 | 3.14 / 5.47 | white* | 636 |
| traefikproxy | `traefik` | reverse-proxy | 24A1C1 | 3.02 / 5.68 | white* | 1,217 |
| kong | `kong` | api-gateway | 003459 | 12.84 / 1.34 | white | 475 |
| cloudflare | `cloudflare` | cdn | F38020 | 2.65 / 6.47 | dark | 1,178 |
| fastly | `fastly` | cdn | FF282D | 3.75 / 4.57 | white* | 636 |
| akamai | `akamai` | cdn | 0096D6 | 3.32 / 5.18 | white* | 829 |
| vault | `vault` | secrets | FFEC6E | 1.20 / 14.29 | dark | 414 |
| consul | `consul` | coordination | F24C53 | 3.54 / 4.85 | white* | 1,772 |
| terraform | `terraform` | workflow (Platform tool) | 844FBA | 5.51 / 3.11 | white | 253 |
| keycloak | `keycloak` | sign-in | 4D4D4D | 8.45 / 2.03 | white | 532 |
| minio | `minio` | object-storage | C72E49 | 5.36 / 3.20 | white | 709 |
| milvus | `milvus` | vector-db | 00A1EA | 2.88 / 5.96 | dark | 1,438 |
| qdrant | `qdrant` | vector-db | DC244C | 4.77 / 3.60 | white | 260 |
| supabase | `supabase` | sql (backend as a service) | 3FCF8E | 1.99 / 8.61 | dark | 303 |
| cockroachlabs | `cockroachdb` | sql | 6933FF | 5.97 / 2.88 | white | 896 |
| scylladb | `scylladb` | wide-column | 6CD5E7 | 1.71 / 10.06 | dark | 4,232 |
| influxdb | `influxdb` | time-series | 22ADF6 | 2.51 / 6.85 | dark | 1,365 |
| duckdb | `duckdb` | warehouse | FFF000 | 1.19 / 14.48 | dark | 389 |
| apachepulsar | `pulsar` | event-log | 188FFF | 3.28 / 5.24 | white* | 668 |
| natsdotio | `nats` | pubsub | 27AAE1 | 2.65 / 6.48 | dark | 272 |
| datadog | `datadog` | metrics | 632CA6 | 8.60 / 2.00 | white | 2,998 |
| sentry | `sentry` | alerts (error tracking) | 362D59 | 12.53 / 1.37 | white | 686 |
| fluentd | `fluentd` | logs | 0E83C8 | 4.12 / 4.17 | white* | 2,048 |
| fluentbit | `fluent-bit` | logs | 49BDA5 | 2.31 / 7.44 | dark | 2,020 |
| apacheairflow | `airflow` | workflow | 017CEE | 4.10 / 4.19 | white* | 2,253 |
| trino | `trino` | warehouse (query engine) | DD00A1 | 4.58 / 3.75 | white | 4,143 |
| databricks | `databricks` | warehouse | FF3621 | 3.62 / 4.74 | white* | 422 |
| graphql | `graphql` | api-gateway | E10098 | 4.51 / 3.81 | white | 666 |
| auth0 | `auth0` | sign-in | EB5424 | 3.60 / 4.76 | white* | 349 |
| stripe | `stripe` | external-service | 635BFF | 4.70 / 3.66 | white | 588 |
| firebase | `firebase` | document-db (backend as a service) | DD2C00 | 4.74 / 3.63 | white | 1,927 |

**Choices that could go the other way**
- **Redis is `cache`,** not `key-value`: that is what it is drawn as in most interviews, and plan:254 expects it. "key value" is a search word.
- **Consul and etcd** are `coordination`, by the generic list's own examples. **Pulsar** is `event-log`, so that it switches with Kafka. **NATS** is `pubsub`. **Traefik** is `reverse-proxy`, so that it switches with NGINX and Envoy. **Trino, DuckDB, Databricks** are `warehouse` (lakehouse and OLAP are its other names).
- **Supabase** is `sql` and **Firebase** `document-db`, by the store inside them.
- **Ids are short** (`kafka`, `spark`), names are official ("Apache Kafka").
- **CNCF projects among the 62** (15 with Fluent Bit) keep `vendor: null` and carry the search word "cncf". With `vendor: "cncf"` they would fall out of "products" in the order of plan:303.

**Licence fields:** Apache-2.0 for apachekafka, apachecassandra, apachespark, apacheflink, apachepulsar, apacheairflow and fluentd. CC-BY-4.0 for opentelemetry. "custom" for flux and keycloak: the Linux Foundation's trademark page. The other 52 have none, which "does not imply that the icon is not released under a license" (DISCLAIMER.md). 32 of 62 have a `guidelines` address.

**Brands whose rules speak against recolouring or a tile** (their pages, paraphrased)

| Brand | Recolouring | Tile |
|---|---|---|
| Datadog | not allowed; a white mark on purple is one of its own versions | not in a box or a shape |
| InfluxDB | wrong colours shown as misuse | in a box shown as misuse (read from picture names only) |
| MySQL | not allowed; beyond a website a written agreement is needed | not named |
| MariaDB, Kong, ScyllaDB | not allowed | not named |
| Qdrant | not allowed; has its own white and black marks | not named |
| Docker | only approved colours | only approved colours behind it |
| PostgreSQL, Cloudflare, OpenSearch | no modification at all; Cloudflare and OpenSearch: not joined with other designs | falls under it |
| Firebase | the flat mark only in white | on a dark or neutral ground |
| The CNCF projects | the Linux Foundation's page: no colour variations, nothing laid over a logo | not named |
| Snowflake | white on its blue, blue on white. The rule gives a dark mark (white is 2.37 to 1) | not named |

GraphQL allows white on any colour. The Apache foundation wants approval for uses other than a link, and its logos are under the Apache licence. Redis allows naming use with an attribution line, and forbids suggesting an endorsement. **So a one-colour mark on a tile goes against the wording of about 26 of the 62.** The Simple Icons mark is already one colour: leaving the tile out would not cure it.

## 2. The look of a brand icon

What a build step writes, for a brand colour `RRGGBB`, one line:

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 48 48"><rect x="1" y="1" width="46" height="46" rx="11" fill="#RRGGBB" stroke="#8a8a8a" stroke-opacity="0.7"/><path transform="translate(10.8 10.8) scale(1.1)" fill="#ffffff" d="..."/></svg>
```

- **The glyph** is 26.4 of 48 units, 55% of the tile, centred. The `<title>` goes: the caption says the name.
- **White or dark.** Contrast is (L1 + 0.05) / (L2 + 0.05), with L the relative luminance. White when 1.05 / (L + 0.05) is at least 3, which is L up to 0.30. Else `#1b1b1f`, which then stands at least 5.7 to 1. The nearest cases: Traefik 3.02 and Grafana 3.08 (white), etcd 2.95 and RabbitMQ 2.94 (dark).
- **Near-black tiles on the dark board.** Twelve stand under 3 to 1 against `#121212`: OpenTelemetry and Temporal 1.12, Kafka 1.15, Helm 1.33, MariaDB 1.42, Kong 1.46, Sentry 1.50, SQLite 1.57, Datadog 2.18, Keycloak 2.22, Elasticsearch 2.26, OpenSearch 2.94. The white mark is seen without any help. The hairline only gives the tile its edge. Do not lighten the brand's colour.
- **Hairline `#8a8a8a`, contrast with the board behind it:** at 0.45, 2.05 dark and 1.64 light; at 0.7, 3.26 and 2.24; at 1.0, 5.43 and 3.45. The light tiles on the white board (DuckDB 1.19, Vault 1.20) are read by their dark mark.
- **One file serves both looks.** Rendered on both boards. No `_dark` and `_light` pairs are needed in 1b, for Kubernetes neither: its seven-sided shape brings its own pale edge.

## 3. Kubernetes

Address: `https://raw.githubusercontent.com/kubernetes/community/main/icons/svg/<folder>/<file>`. Folders: `resources/unlabeled` (31, down to vpa), `infrastructure_components/unlabeled` (4: ca, control-plane, etcd, node), `control_plane_components/labeled` (6). Entry id `k8s-<name>`, icon id `icon-k8s-<name>`. The branch stood at commit `5c5109934243081f6f271eb3fa5619ccfde4136d` (2026-12-22). To pin the files, put that in place of `main`.

Kinds and other names are in the data file. In brackets: `generic_missing`.

| File | Name | Generic part | Bytes | File | Name | Generic part | Bytes |
|---|---|---|---|---|---|---|---|
| c-role.svg | ClusterRole | permissions | 6,003 | role.svg | Role | permissions | 6,395 |
| cm.svg | ConfigMap | coordination (configuration) | 7,818 | rs.svg | ReplicaSet | service | 6,197 |
| crb.svg | Cluster Role Binding | permissions | 5,483 | sa.svg | ServiceAccount | permissions | 5,826 |
| crd.svg | Custom Resource Definition | coordination (API extension) | 5,700 | sc.svg | StorageClass | file-storage | 9,722 |
| cronjob.svg | CronJob | scheduled-job | 6,259 | secret.svg | Secret | secrets | 7,719 |
| deploy.svg | Deployment | service | 5,694 | sts.svg | StatefulSet | service | 8,036 |
| ds.svg | DaemonSet | service | 6,493 | svc.svg | Service | load-balancer | 6,860 |
| ep.svg | Endpoints | load-balancer | 10,437 | user.svg | User | user | 5,692 |
| group.svg | Group | user | 6,127 | vol.svg | Volume | file-storage | 6,354 |
| hpa.svg | Horizontal Pod Autoscaler | service (autoscaler) | 6,259 | vpa.svg | Vertical Pod Autoscaler | service (autoscaler) | 6,351 |
| ing.svg | Ingress | ingress | 5,309 | ca.svg | Cluster Autoscaler | vm (autoscaler) | 8,897 |
| job.svg | Job | batch-job | 7,568 | control-plane.svg | Control plane | vm | 8,729 |
| limits.svg | LimitRange | permissions (resource limits) | 5,582 | etcd.svg | etcd | coordination | 8,521 |
| netpol.svg | NetworkPolicy | firewall | 6,107 | node.svg | Node | vm | 8,296 |
| ns.svg | Namespace | container (namespace) | 5,078 | api.svg | API server | api-gateway | 9,541 |
| pod.svg | Pod | container | 5,917 | c-c-m.svg | Cloud controller manager | worker | 9,545 |
| psp.svg | Pod Security Policy | permissions | 7,766 | c-m.svg | Controller manager | worker | 9,541 |
| pv.svg | Persistent Volume | file-storage | 6,360 | k-proxy.svg | kube-proxy | load-balancer | 9,154 |
| pvc.svg | Persistent Volume Claim | file-storage | 5,383 | kubelet.svg | kubelet | worker | 9,154 |
| quota.svg | ResourceQuota | permissions (resource limits) | 13,107 | sched.svg | Scheduler | worker | 9,545 |
| rb.svg | RoleBinding | permissions | 6,035 | | | | |

- **`ca` is the Cluster Autoscaler,** not a certificate authority: commit `5e11936e` (2026-10-28) added it with `vpa`.
- **Names of more than 14 letters are written as words.** The caption cuts a longer word (plan:443), so "PersistentVolume" and "PersistentVolumeClaim" would both show "PersistentVolu...". Every name in the file now fits three lines. The official spelling is in `aka`.
- **`k8s-svc` is a `load-balancer`,** not the generic `service`: it spreads calls over pods. `k8s-ns` is a piece only because the icon exists. For drawing a namespace around things, the group type `boundary` is right.
- **Old parts:** PodSecurityPolicy was removed in Kubernetes 1.25, Endpoints is deprecated since 1.33 in favour of EndpointSlice. Both are kept, since plan:248 counts 41.
- **Shape of a file:** `viewBox="0 0 18.035334 17.500378"`, sizes in `mm`, an XML declaration, one comment. The square is `viewBox="0 -0.267478 18.035334 18.035334"`. The minus is harmless: Excalidraw reads the viewBox only when width or height is missing (`node_modules/@excalidraw/excalidraw/dist/dev/chunk-4FTI6OG3.js:18079-18090`).
- **Plan:341 covers all that is in them:** `metadata`, `sodipodi:namedview`, attributes with a prefix, `id`, `-inkscape-font-specification` in the styles of all 41 files, and the one `<a>`, without a link, around a visible line of `cm.svg`. 300,560 bytes become about 205,000.

**The live text.** It shows. A picture loads no font from outside, but it does use the fonts of the device: rendered, all six labels stood in Arial inside the shape, readable at 48 px. A font that is not there gives a serif letter instead.
- **Keep the labels.** Without them `api`, `c-c-m`, `c-m` and `sched` are the same drawing, path for path. Only `k-proxy` and `kubelet` differ.
- Let `kubernetes()` write `font-family:Arial,Helvetica,sans-serif` in place of `font-family:Arial`, for a device without Arial. No outlines are needed.

**Licence.** `icons/README.md`: a choice of Apache-2.0 or CC-BY-4.0, and the Kubernetes logo is a registered trademark of the Linux Foundation. Take **Apache 2.0**: its text is at the root of that repository, CC BY's is not.
- It asks for a copy of the licence, a notice that files were changed, and any NOTICE file. There is none (404), and the files name no author.
- So: `icons/kubernetes/` as fetched, `LICENSE` beside it, and a first line in `icons.gen.ts` that says the icons were changed.

## 4. Products without a logo

`icon: null`, `hex: null`, `slug: null`. All are absent from 16.41.0.

Memcached, Valkey, Varnish (`cache`); Apache ZooKeeper (`coordination`); Redpanda (`event-log`); Apache ActiveMQ (`queue`); Zipkin (`traces`); Pinecone, Weaviate (`vector-db`); SQL Server, Oracle Database (`sql`); OpenAI API (`ml-model`); Slack, Twilio, Salesforce (`external-service`).

- **Microsoft and Amazon get no entry:** they are companies, and their services are in the cloud list. Microsoft's and Oracle's databases are in, because people name them.
- **CoreDNS** is in `catalogue-cloud.json` (`coredns`, CNCF), not here.
- **No entry here says "amazon".** The test at plan:290 wants only AWS entries for that search.
- Varnish now comes from a project named Vinyl Cache (varnish-cache.org says so): "vinyl cache" is one of its other names.
- In Simple Icons, but not among the 62 to approve: Hadoop, HBase, Druid, Solr, Couchbase, TimescaleDB, Vitess, TiDB, Kibana, Logstash, Splunk, New Relic, PagerDuty, Okta, Celery, Socket.IO.

## 5. What goes into the repo

| Download | Address | Bytes |
|---|---|---|
| 62 brand marks | section 1 | 109,039 |
| their data | `https://cdn.jsdelivr.net/npm/simple-icons@16.41.0/data/simple-icons.json` | 458,870 (about 12,000 kept) |
| 41 Kubernetes icons | section 3 | 300,560 |
| their licence | `https://raw.githubusercontent.com/kubernetes/community/main/LICENSE` | 11,357 |
| **105 files** | | **879,826** |

- **Places:** as in plan:75-78. `brands.json` holds `title`, `slug`, `hex`, `source`, `guidelines`, `license` (an object with `type`, for "custom" also `url`).
- **In the repo:** about 435 KB. **Packed:** about 350 KB with BOB's own icons, half of the 700,000 that plan:363 allows.
- **`icons/NOTICE.md`** needs: Simple Icons 16.41.0, CC0 1.0, its address; the seven Apache-2.0 marks (the licence text beside the Kubernetes icons serves them too); OpenTelemetry's mark, by the OpenTelemetry authors, CC BY 4.0 with `https://creativecommons.org/licenses/by/4.0/`; Kubernetes icons, Apache 2.0, commit and date; "changed: one colour, on a tile" and "changed: cleaned and made square"; that the repo's MIT licence (`LICENSE`) does not cover `icons/brands` and `icons/kubernetes`; and section 6.

## 6. Trademarks

For the README and `NOTICE.md`:

> Product names and logos are trademarks of their owners. BOB shows them only to name the products in a drawing. BOB is not made, sponsored or endorsed by any of them.

`NOTICE.md` adds: "Kubernetes is a registered trademark of The Linux Foundation. Redis is a registered trademark of Redis Ltd. Any rights therein are reserved to Redis Ltd." The second sentence is the one Redis's policy asks for.

## TRAPS

1. **The size cap of plan:343 stops the first step** at `simple-icons.json`.
2. **`cm.svg` loses a visible line** when its `<a>` goes together with what is in it.
3. **Dropping the labels** makes four control plane parts look the same.
4. **"PersistentVolume" and "PersistentVolumeClaim" as captions** are cut to the same text.
5. **The product Kubernetes must keep `vendor: null`.** With `"kubernetes"` the count of 41 (plan:248) fails.
6. **`hex` in Simple Icons has no `#`,** and its slugs are not product names: `cockroachlabs`, `natsdotio`, `envoyproxy`, `traefikproxy`.
7. **Two entries are called "etcd",** and User, Service and Ingress exist twice. A palette row must show the vendor.
8. **"CC0" is said of the project, not of the marks.** Eight carry a licence of their own.
9. **`main` moves:** `ca` and `vpa` are two months old, and `ca` was redrawn in November.

## DECISIONS NEEDED

1. **White or dark glyph:** white from 3 to 1 up. *White is what BOB's own icons have, and 3 to 1 is enough for a shape.*
2. **Hairline:** 0.7. *From 0.66 up it stands 3 to 1 on the dark board.*
3. **Brands that forbid recolouring or tiles:** keep all 62 while BOB is only the learner's own app, and look at the list in section 1 again before BOB is given to others. *Nothing is published in this plan (plan:26), and `icon: null` turns any brand to its generic icon in one line.* The repo has an MIT `LICENSE`, so publishing it later would publish the marks. This is the learner's to decide, not a legal opinion.
4. **Labels of the control plane:** keep, with fallback fonts. *Four drawings are identical without them.*
5. **New generic parts:** none in 1b. *Autoscaler (3 entries), service mesh (2) and "Platform tool" (4 here, 28 in the cloud list) have a near part, and these entries have pictures of their own.*
6. **Kubernetes files by commit, not by `main`:** yes. *The approved bytes are then the fetched bytes.*

## UNCONFIRMED

- **Rules not read:** HashiCorp (Vault, Consul, Terraform: the rule pages answered 429), Databricks, Neo4j and Redis's brand portal (pages without text), MinIO's and Jaeger's PDF guides, NGINX (its address leads to F5's press releases), OpenTelemetry (404). The 30 brands without a `guidelines` field were not searched, except Sentry, Stripe and Elastic. A browser visit would settle them.
- **That the Linux Foundation holds the marks of all 15 CNCF projects.** Read for Kubernetes, Flux and Keycloak only.
- **Arial inside a picture on the iPad.** Seen on the Mac only. Look at `k8s-api` on the iPad.
- **The icons inside Excalidraw's canvas.** Rendered as `<img>`, not on a board. The bench of Task 8 shows it.
- **All 62 tiles side by side.** Twenty brands and 20 Kubernetes icons were looked at.
