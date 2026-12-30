> **Notes for step 1: Icons and icon packs.** Written on 2026-12-22 by a research agent that read the code and pages it names. Line numbers are of that day. Schemas, file trees and decisions here are proposals: the plans decide. Folders under `scratchpad` no longer exist.

# ICONS AND ICON PACKS: report for the step 1 plan

**How checked.** No archive was downloaded. Sizes come from the servers' headers, folder and file names from public repositories that unpack the packs, and SVG features from reading single SVG files. Name listings (JSON) are in `/private/tmp/claude-501/s/023024801558/scratchpad/plan1/`.

## 1. Vendor packs

| | AWS | Azure | Google Cloud | CNCF |
|---|---|---|---|---|
| Page | aws.amazon.com/architecture/icons | learn.microsoft.com/en-us/azure/architecture/icons | cloud.google.com/icons | github.com/cncf/artwork |
| File | `Icon-package_07312026.<hash>.zip` | `Azure_Public_Service_Icons_V25.zip` (Nov 2026) | `core-products-icons.zip`, `category-icons.zip`, `google-cloud-legacy-icons.zip` (three zips) | GitHub "Download ZIP" = `artwork-main.zip` |
| Zip size | 13,988,918 bytes | 1,045,239 bytes | not shown | not shown; 514 MB unpacked, 10,341 entries |
| Formats | SVG and PNG | SVG only, plus an FAQ PDF | SVG and PNG | SVG and PNG |
| Layout sure? | High: mirror of this exact release | High: V18 mirror, plus two V25 scripts | Medium-high: two independent scripts agree | Certain: the repo itself |

**AWS**
- Top folders: `Architecture-Service-Icons_07312026/`, `Resource-Icons_…/`, `Category-Icons_…/`, `Architecture-Group-Icons_…/`. A wrapper folder above them is UNCONFIRMED.
- Service: `Arch_Databases/64/Arch_Amazon-DynamoDB_64.svg`. Sizes 16, 32, 48, 64, plus `_64@5x.png`. 303 distinct names, each in all four sizes.
- Resource: `Res_Databases/Res_Amazon-DynamoDB_Table_48.svg`, 48 only, 513 SVGs, 466 distinct names.
- `Res_General-Icons/Res_48_Dark/…_48_Dark.svg` is white artwork, for dark boards. `_Light` is #232F3D, for light boards. Service icons have a coloured tile and need no variant.
- The mirror holds 123 `.DS_Store` files.
- Released three times a year (end of January, April, July).
- Terms: customers and partners may use the icons to make architecture diagrams. Nothing about shipping them in an app.

**Azure**
- `Azure_Public_Service_Icons/Icons/<category>/<5 digits>-icon-service-<Name>.svg`, e.g. `Icons/databases/10121-icon-service-Azure-Cosmos-DB.svg`. 18x18, no light/dark variants.
- 721 files, 643 distinct names (from the V25 mirrors). The same icon sits in several categories.
- Terms: allowed in diagrams, training and documentation. No cropping, flipping, rotating or distorting. Product name near the icon is recommended.

**Google**
- Core (19): `Unique Icons/<Product>/SVG/<File>-512-color[-rgb].svg`.
- Category (26): `Category Icons/<Name>/SVG/<File>.svg`.
- Legacy (about 216): `<name>/<name>.svg`, 24 px, e.g. `cloud_functions/cloud_functions.svg`.
- The PNG folder name is UNCONFIRMED. `__MACOSX` and `.DS_Store` are filtered by one script, so expect them.
- Only 19 products have a new icon. Pub/Sub, Functions, Firestore, Memorystore, load balancing and CDN exist only in legacy.
- No icon terms found on the page. UNCONFIRMED beyond that.

**CNCF**
- `projects/<slug>/icon/color/<slug>-icon-color.{svg,png}`. Also `horizontal` and `stacked`, each in `color`, `black`, `white`. A few have `reverse-color`.
- 244 `icon/color` SVGs, 5.8 MB. 16 projects have none (e.g. `lima`, `openfeature`, `tinkerbell`). About 27 file names break the pattern, so take the id from the **folder**.
- Sub-projects nest: `projects/envoy/envoy-gateway/icon/color/`.
- Terms: Linux Foundation trademark guidelines, no open licence. Do not put them in the repo.

## 2. Kubernetes icons
- `kubernetes/community`, folder `icons/`. The branch is now **main**; the spec links `master`.
- 76 SVGs, 5 to 14 KB each: `svg/resources/{labeled,unlabeled}/` (31 each), `svg/infrastructure_components/{labeled,unlabeled}/` (4 each), `svg/control_plane_components/labeled/` (6, **no unlabelled version**). Also 166 PNGs.
- Resources: c-role cm crb crd cronjob deploy ds ep group hpa ing job limits netpol ns pod psp pv pvc quota rb role rs sa sc secret sts svc user vol vpa.
- Infrastructure: ca control-plane etcd node. Control plane: api c-c-m c-m k-proxy kubelet sched.
- Licence: Apache-2.0 or CC-BY-4.0, your choice. The logo is a trademark.
- Labelled files use live `<text>` in Arial/Sans. All files carry Inkscape metadata. Not square (18.04 x 17.50).

## 3. Simple Icons
- 16.41.0 (2026-12-13), CC0-1.0 for the project. DISCLAIMER.md says single icons may have other licences and asks users to check brand guidelines.
- npm layout: `icons/<slug>.svg` (3,478), `data/simple-icons.json` = array of `{title, slug, hex, source, guidelines?, license?, aliases?}`.
- Each SVG: `<svg role="img" viewBox="0 0 24 24" xmlns=…><title>…</title><path d="…"/></svg>`. No width, height or fill.
- Single file: `https://cdn.jsdelivr.net/npm/simple-icons@16.41.0/icons/<slug>.svg`.
- **Shortlist, all 62 exist, 109 KB together:** postgresql mysql mariadb sqlite redis mongodb apachekafka apachecassandra elasticsearch opensearch rabbitmq nginx docker kubernetes prometheus grafana jaeger opentelemetry envoyproxy istio linkerd helm argo flux etcd neo4j clickhouse snowflake apachespark apacheflink temporal haproxy traefikproxy kong cloudflare fastly akamai vault consul terraform keycloak minio milvus qdrant supabase cockroachlabs scylladb influxdb duckdb apachepulsar natsdotio datadog sentry fluentd fluentbit apacheairflow trino databricks graphql auth0 stripe firebase.
- Of the 37 you listed, **only Memcached is missing** (open request #14162). Envoy is `envoyproxy`, Traefik is `traefikproxy`.
- Hex too dark for a dark board: Kafka 231F20, OpenTelemetry 000000, Temporal 000000, Keycloak 4D4D4D, Kong 003459, Helm 0F1689.
- **Removed:** Microsoft, Azure, SQL Server (13.0.0); Oracle, Tableau (14.0.0); all Amazon/AWS (15.0.0); OpenAI, Slack, Twilio, Salesforce, Heroku, dbt, Aerospike (16.0.0).
  - For Microsoft and Amazon the *maintainers* removed them for lack of clear permission; the pull requests do not say the brand asked. Reasons for the others not checked.
- **Also absent:** Zipkin, Varnish, Pinecone, Weaviate, Chroma, Valkey, Redpanda, Confluent, ActiveMQ, ZooKeeper, Iceberg, CoreDNS, KEDA, OPA, cert-manager, Typesense.

## 4. Hostile SVG and ZIP

| | Removes | Leaves or lacks |
|---|---|---|
| **Own filter, quick-xml** 0.42.0 in Owl's lock (0.43.0 newest), MIT | Whatever is not on our list. Never expands custom entities: they arrive as `Event::GeneralRef`, or as an error in attributes | We write it and must handle `<style>` |
| **svg-hush** 0.9.7, Apache-2.0/MIT | script, foreignObject, `on*`, comments, metadata, DOCTYPE, `@import`, foreign hosts (made relative), href on `<a>` | Keeps animation, `use`, filters, `image` (data: URLs dropped unless a filter is set). No `use`-bomb guard; data limit 256 MB |
| **usvg** 0.51.0, Apache-2.0/MIT, Rust 1.89 | Everything not static; resolves `use` and CSS; caps at 1,000,000 nodes | **Its default resolver opens local files named in `<image href>`.** Allows DTD. Drops text without the `text` feature. Redraws shapes as paths |
| **ammonia** 4.2.6, MIT/Apache-2.0 | HTML cleaner; its own comments say it disallows `<svg>` | Wrong tool |

**Recommended: own allow-list filter.** We must rewrite the root and count elements anyway, and Owl already uses quick-xml.

**What real icons use** (sampled):
- `<style>`: Google core 12 of 20, legacy 31 of 60, CNCF 173 of 287, Azure 1 of 140, AWS 0 of 90.
- No scripts and no http links anywhere. CNCF: 3 with DOCTYPE, 1 with entities and foreignObject (`paralus`), 3 with embedded data images.

**Filter rules**
- Elements: svg g defs path rect circle ellipse line polyline polygon linearGradient radialGradient stop clipPath mask pattern symbol use title style switch filter feColorMatrix feOffset feGaussianBlur feComposite feFlood feBlend feMerge feMergeNode. Add text and tspan only for the repo's own Kubernetes files.
- Drop every other element with its contents. Drop all `on*` and every namespaced attribute except `xlink:href`.
- `href` only as `#id`. Presentation attributes: `url(` only as `url(#id)`.
- `<style>`: refuse the icon if the CSS has `@`, `\`, `<`, or `url(` other than `url(#…)`.
- Skip DOCTYPE. An entity that is not built in refuses the icon.
- Caps: 512 KB, 5,000 elements, depth 32, 64 `use` with no `use` inside a target, 4 filters.
- Rewrite the root: pad the viewBox to a centred square, set width and height to 192 (the trial's value, `trials/canvas/src/icons.ts`).

**ZIP.** `zip` 9.9.0 in Owl's lock (9.10.1 newest), MIT, `default-features = false, features = ["deflate"]`.
- API: `ZipArchive::new`, `by_index(i)`, `is_file()`, `is_symlink()`, `encrypted()`, `size()`, `compression()`, `enclosed_name() -> Option<PathBuf>`, and `name() -> ZipResult<Cow<str>>`, which **returns a Result**.
- `size()` is only what the zip claims, so read through `.take(limit + 1)`.
- Never write an entry's name to disk: clean in memory, store under our own id. Path escapes and symlinks then cannot matter.
- Owl's `kit.rs:439` (`unzip`) and `backup.rs` (`unpack`) check paths but have **no size or count limits**. Do not copy them as they are.

**Remaining risk in `<img>`/Excalidraw.** Scripts and outside loads are off. Left over: slow drawing (`use`, blur, huge sizes), animation, browser decoder bugs. The risk returns in full if an icon is ever put inline (`dangerouslySetInnerHTML`) or served to the iPad at its own `image/svg+xml` address, where scripts would run with the pairing cookie. Send icons as data URLs inside JSON. Owl's policy already allows `img-src data:` (`tauri.conf.json:25`).

## 5. Importer proposal

**Recognise the vendor.** Ignore `__MACOSX/`, `.DS_Store`, `._*`, `Thumbs.db`. Let any folders come before the pattern.
- aws, at least 100: `Architecture-Service-Icons_\d{8}/Arch_[^/]+/64/Arch_(.+)_64\.svg$`
- azure, at least 100: `Icons/[^/]+/\d+\s*-icon-service-(.+)\.svg$`
- gcp-core, at least 10: `Unique Icons/([^/]+)/SVG/[^/]+\.svg$`; gcp-category: `Category Icons/([^/]+)/SVG/…`
- gcp-legacy, at least 100: folder name equals file stem, and `bigquery/bigquery.svg` exists. Rust's `regex` has no back-references, so compare in code.
- cncf, at least 50: `projects/(?:[^/]+/)*([^/]+)/icon/color/[^/]+\.svg$`
- None or more than one: refuse, saying which packs BOB knows.

**Which file.** SVG only. AWS service 64, resource 48 (store Dark and Light, choose by board look), CNCF `icon/color`. Skip AWS category and group icons. Several SVGs in one CNCF folder: prefer `*-icon-color.svg`, then the first by name.

**Id.** `<vendor>:<slug>`; slug = lower case, everything outside a-z0-9 becomes one `-`, trimmed. Examples: `aws:amazon-dynamodb`, `aws-res:amazon-dynamodb-table`, `azure:azure-cosmos-db`, `gcp:cloud-run`, `cncf:envoy-gateway`.
- Never use category, size, date or Azure's number. Between Feb 2025 and July 2026 AWS renamed `Arch_Database` to `Arch_Databases`, `Arch_App-Integration` to `Arch_Application-Integration`, `Arch_Management-Governance` to `Arch_Management-Tools`. In the V18 mirror, 10 Azure numbers carry more than one name.
- Same slug twice: keep the first by sorted path. Google: core beats legacy, through an alias table (`gke` = `google-kubernetes-engine`, `vertex-ai` = `vertexai`, `apigee` = `apigee-api-platform`).

**Name.** File name with `-` and `_` as spaces, vendor capitals kept. Legacy Google names need a small capitals table.

**Catalogue.** Store a list of slugs per entry, newest first, not a path. AWS dropped 18 service names in those 17 months (e.g. `Amazon-QuickSight`; `Amazon-Quick` is new).

**Names seen in the listings**
- **AWS** (`Arch_…_64.svg`): Amazon-EC2, Amazon-EC2-Auto-Scaling, AWS-Lambda, AWS-Fargate, Amazon-Elastic-Container-Service, Amazon-Elastic-Kubernetes-Service, Amazon-Elastic-Container-Registry, AWS-Batch, Amazon-Simple-Storage-Service, Amazon-Elastic-Block-Store, Amazon-EFS, Amazon-RDS, Amazon-Aurora, Amazon-DynamoDB, Amazon-ElastiCache, Amazon-MemoryDB, Amazon-DocumentDB, Amazon-Neptune, Amazon-Keyspaces, Amazon-Timestream, Amazon-Redshift, Amazon-OpenSearch-Service, Amazon-Simple-Queue-Service, Amazon-Simple-Notification-Service, Amazon-EventBridge, Amazon-Kinesis-Data-Streams, Amazon-Managed-Streaming-for-Apache-Kafka, Amazon-MQ, AWS-Step-Functions, Amazon-API-Gateway, Elastic-Load-Balancing, Amazon-CloudFront, Amazon-Route-53, Amazon-Virtual-Private-Cloud, AWS-Transit-Gateway, Amazon-Cognito, AWS-Identity-and-Access-Management, AWS-Secrets-Manager, AWS-Key-Management-Service, AWS-WAF, AWS-Shield, Amazon-CloudWatch, AWS-X-Ray, AWS-CloudTrail, AWS-Glue, Amazon-Athena, Amazon-EMR.
- **Azure** (slugs, V25): virtual-machine, vm-scale-sets, kubernetes-services, container-instances, container-apps-environments, container-registries, function-apps, app-services, batch-accounts, storage-accounts, disks, sql-database, sql-managed-instance, azure-cosmos-db, azure-database-postgresql-server, azure-database-mysql-server, cache-redis, azure-managed-redis, azure-synapse-analytics, cognitive-search, azure-databricks, data-factories, stream-analytics-jobs, azure-service-bus, event-hubs, event-grid-topics, storage-queue, signalr, logic-apps, api-management-services, application-gateways, load-balancers, front-door-and-cdn-profiles, traffic-manager-profiles, dns-zones, virtual-networks, firewalls, web-application-firewall-policies-waf, virtual-network-gateways, expressroute-circuits, key-vaults, entra-managed-identities, monitor, application-insights, log-analytics-workspaces.
- **Google core** (folders): Compute Engine, GKE, Cloud Run, Cloud Storage, Cloud SQL, Cloud Spanner, BigQuery, Vertex AI, AlloyDB, Hyperdisk, Looker, Apigee.
- **Google legacy:** cloud_functions, app_engine, batch, bigtable, firestore, memorystore, filestore, persistent_disk, pubsub, cloud_tasks, cloud_scheduler, workflows, eventarc, dataflow, dataproc, cloud_composer, datastream, cloud_load_balancing, cloud_cdn, cloud_dns, cloud_armor, cloud_nat, virtual_private_cloud, cloud_vpn, cloud_api_gateway, identity_and_access_management, identity_platform, secret_manager, key_management_service, cloud_monitoring, cloud_logging, trace, artifact_registry, cloud_build.

**Limits**

| Limit | Value | Largest real case |
|---|---|---|
| Zip file | 1 GB | CNCF, size unknown |
| Entries | 20,000 | 10,341 (CNCF) |
| Icons kept | 3,000 | about 818 (AWS) |
| One icon unpacked | 512 KB | 3 CNCF icons are over (atlantis, hive-commons, kubestellar) |
| Kept icons together | 64 MB | 5.8 MB |
| Ratio per entry | 100:1 | not measured |

Do not unpack nested zips. Import in one transaction, so a failure keeps the old pack. Report "N added, M skipped" with names.

## TRAPS
1. **Dropping `<style>` turns most Google and CNCF icons black.** Filter the CSS, don't delete it.
2. **Excalidraw needs base64 SVG data URLs with width and height.** `addMissingFiles` (`dist/dev/index.js`, about 25903-25930) base64-decodes and normalises every SVG. Without width/height it uses the viewBox, but its pattern misses negative or decimal origins and falls back to 50x50 (`chunk-4FTI6OG3.js:18060`). Of the CNCF icons read, 212 of 287 lack width/height and 84 have such a viewBox. All 20 Google core icons read lack width/height.
3. **`addFiles` ignores an id it already has** (same place). After a pack import, an open board keeps the generic icon until the canvas is remounted.
4. **Owl's saving would copy icons into every board.** `read_scene` (`boards.rs:79`) counts every image's `fileId` as a board picture. Give catalogue icons the prefix `icon:` and leave them out of `board_files`. File ids: at most 100 characters, no spaces (`boards.rs:27, 103`).
5. **Google is three zips.** With only "core products" most catalogue services have no picture.
6. **Some Azure services have no icon of their own in V25** (per one V25 catalogue): Container Apps (only its environment) and Entra ID. Names also contain Microsoft's typos (`Entra-Privleged-…`, `Promethus`).
7. **The CNCF zip is huge.** Limits on total unpacked size must count only the files kept.
8. **foreignObject spoils PNG export in Safari's engine.** WebKit bug reports say it taints the canvas; current state UNCONFIRMED. The filter removes it.
9. **Many "icon" files are not square** (136 of 287 CNCF, all Kubernetes). Pad, never stretch.
10. **quick-xml:** `unescape_value` is deprecated in 0.42; use `normalized_value(XmlVersion)`.

## DECISIONS NEEDED
1. **SVG cleaner:** own filter on quick-xml. No new dependency, and the root must be rewritten anyway.
2. **PNG in packs:** no, SVG only in step 1 (the spec allows both). Every vendor ships SVG, and it avoids decoding hostile images.
3. **Where imported icons live:** a table in the app's SQLite file. One transaction, one thing to back up, about 10 MB at most.
4. **Simple Icons:** copy the chosen SVGs plus one JSON (slug, title, hex, source, guidelines, licence) into the repo, no npm dependency. The package is 16 MB unpacked for 109 KB of use.
5. **Brand icon look:** white or dark glyph on a rounded tile in the brand colour. Works on both looks and solves the near-black brands.
6. **Kubernetes:** unlabelled files, since the piece has its own caption; labelled only for the 6 control-plane parts. Ship the licence text.
7. **CNCF pack:** support it in step 1, but last. Simple Icons already covers the best-known projects.
8. **Memcached and other absent brands:** generic icon for their kind, name kept. Drawing a look-alike logo invites trademark trouble.
9. **AWS resource icons:** import them for search only. They are parts of services, and need the light/dark choice.
10. **Test data:** commit name lists of the real packs (no images), and test that every catalogue slug is found. Hostile zips and SVGs are built inside the tests.

## 6. draw.io's extra icon sets (icons.diagrams.net), read on 2026-12-23

Lucas named this page as a source of open source icons. It lists 1,081 sets, each with its licence and a file `library.xml`. Nothing was downloaded. AWS and Google Cloud are not on it: draw.io has those built in.

| Set | Icons | Licence stated there | For BOB |
|---|---|---|---|
| Tabler Outline | 5,112 | MIT | May be shipped, with the notice. General signs, one line width |
| IBM Carbon | 2,715 | Apache 2.0 | May be shipped, with the notice. Many for data, cloud and networks |
| Fluent UI Regular | 2,904 | MIT | May be shipped, with the notice |
| Kubernetes | 39 | Apache 2.0 or CC BY 4.0 | BOB has them already, from the same source |
| OCI logos | 15 | Apache 2.0 | May be shipped; the marks stay trademarks |
| Azure, Databases, Apps and System Logos (Sandro Pereira) | 174, 46, 154 | MIT | Import only: the repository does not say whose artwork the pictures are, and many are product logos |
| Fortinet | several | none, "no formal license" | Import only |
| Sets "Free for commercial use" | most of the other 979 | no licence text | Import only |

- **Shipped or imported.** A licence of a collection does not settle who owns a logo in it. What BOB ships must be clear; what a learner adds on their own device is their choice, as with the vendors' packs.
- **draw.io's own built-in stencils** have terms of their own beside the Apache licence of its code. The only limit its README names is use in Atlassian products.
- **Microsoft** allows its official Azure icons in diagrams, training material and documentation, without cropping, turning or distorting. The learner accepts that when downloading.
- **Proposal for 1d:** the importer also reads a draw.io `library.xml`. Then any of these sets can be added on the learner's own device, with one more shape of file to know. Its pictures pass the same filter and limits. The format is still to be read: no file was opened.
