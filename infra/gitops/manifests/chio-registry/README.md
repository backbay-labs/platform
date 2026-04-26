# chio-registry

Sonatype Nexus 3 OSS as the private Conan registry for the Chio C++ SDK
family (chio-cpp, chio-cpp-kernel, chio-guard-cpp, chio-drogon), plus
the OCI Object Storage bucket those same SDKs use as a vcpkg binary
cache.

## Pieces

| Layer | Resource | Source |
|---|---|---|
| Helm chart | `nexus-repository-manager` 76.0.0 (Nexus 3.74) | `apps/platform/nexus.yaml` |
| Storage | 20 GiB PVC, default StorageClass (oci-bv) | the chart |
| ExternalSecrets | `nexus-admin`, `chio-publisher` | `external-secret-*.yaml` here |
| Bootstrap | idempotent Job creates blob store + repo + role + user | `nexus-bootstrap-job.yaml` here |
| Ingress | HTTPRoute on `platform-gateway` | `workloads/gateway-config/httproute-nexus.yaml` |
| TLS | cert-manager (`letsencrypt-prod`), listener `https-nexus` | `workloads/gateway-config/gateway.yaml` |
| DNS | external-dns, A record from the HTTPRoute hostname | automatic |
| vcpkg bucket | OCI Object Storage `chio-vcpkg-cache`, S3 compat | `infra/terraform/.../cluster/chio-vcpkg-cache.tf` |

## Wave layout

```
wave 1: nexus.yaml                         (heavy chart with PVC)
wave 2: chio-registry.yaml                 (ExternalSecrets + bootstrap Job)
wave 3: gateway-config (existing app)      (HTTPRoute + Certificate listener)
```

## One-time prerequisites (out of band)

1. **OCI Vault entries.** The two ExternalSecrets pull these keys from
   the `oci-vault` ClusterSecretStore (compartment Vault provisioned in
   `cluster/vault.tf`):

   | Vault secret name | Property | Contents |
   |---|---|---|
   | `chio-registry-nexus-admin` | `admin-password` | strong random, what we want admin to be set to |
   | `chio-registry-chio-publisher` | `token` | strong random, becomes the chio-publisher Nexus user password |

   Provision via `oci vault secret create-base64` or the console.

2. **Object Storage bucket.** Run `terraform apply` in
   `infra/terraform/envs/dev/us-ashburn-1/platform-dev/cluster`. The
   `chio-vcpkg-cache.tf` resource provisions the bucket; outputs include
   the endpoint and the drop-in VCPKG_BINARY_SOURCES value.

3. **vcpkg overlay registry repo.** A vcpkg overlay registry is a git
   repo, not a server. Decision below; provision separately.

## Apply

```bash
# 1. Bucket + outputs (out of band, in the cluster TF root above).
terraform apply

# 2. Argo CD picks up the new apps from the cluster overlay.
git push   # ArgoCD auto-syncs the platform-dev cluster overlay

# 3. Watch the bootstrap.
kubectl -n nexus get pods -w
kubectl -n nexus logs job/nexus-bootstrap -f
```

Expected end state:

```
[bootstrap] nexus REST is up
[bootstrap] admin login OK
[bootstrap] blob store chio already exists (200)
[bootstrap] repository chio-conan already exists (200)
[bootstrap] role chio-publisher-role already exists; updating
[bootstrap] user chio-publisher exists; rotating password + roles
[bootstrap] ===================================================================
[bootstrap] bootstrap complete
[bootstrap]   Conan remote URL: http://nexus-repository-manager:8081/repository/chio-conan/
[bootstrap]   External URL:     https://nexus.dev.backbay.io/repository/chio-conan/
[bootstrap]   Publisher user:   chio-publisher
[bootstrap] ===================================================================
```

## Conan consumer setup

```bash
# 1. Add the remote.
conan remote add chio-private https://nexus.dev.backbay.io/repository/chio-conan/

# 2. Login (token comes from OCI Vault key chio-registry-chio-publisher).
oci secrets secret-bundle get \
  --secret-id <ocid-of-chio-registry-chio-publisher> \
  --query 'data."secret-bundle-content".content' --raw-output \
| base64 -d \
| jq -r .token \
| conan remote login chio-private chio-publisher --password-stdin

# 3. Publish (chio CI runs this from
#    standalone/arc/scripts/check-chio-{cpp,cpp-kernel,guard-cpp,drogon}-release.sh).
conan upload "chio-cpp/0.1.0@" --remote chio-private --confirm
```

The kube Secret `chio-publisher` in the nexus namespace mirrors the
Vault entry, so an in-cluster CI pod can consume it directly:

```yaml
envFrom:
  - secretRef:
      name: chio-publisher       # exposes username + token
```

## vcpkg binary cache

vcpkg's `x-aws` backend works against any S3-compatible endpoint when
the AWS CLI honors `AWS_ENDPOINT_URL_S3`. Set on every consumer
(developer workstation, CI runner):

```bash
export AWS_ACCESS_KEY_ID="$(terraform output -raw velero_access_key_id)"
export AWS_SECRET_ACCESS_KEY="$(terraform output -raw velero_secret_access_key)"
export AWS_DEFAULT_REGION="us-ashburn-1"
export AWS_ENDPOINT_URL_S3="$(terraform output -raw chio_vcpkg_cache_endpoint)"
export VCPKG_BINARY_SOURCES="$(terraform output -raw chio_vcpkg_cache_vcpkg_binary_sources)"
# Resolves to:
#   clear;x-aws,s3://chio-vcpkg-cache/cache,readwrite
```

Note on credential reuse: the Velero CSK is reused for the vcpkg cache
because OCI users cap at 2 active Customer Secret Keys per user, and
both existing CSK slots (tfstate, velero) are already taken. The vcpkg
cache and Velero share a service user as a result. For a third
isolation domain, provision a dedicated service user (see header in
`chio-vcpkg-cache.tf`).

## vcpkg overlay registry

The overlay registry is the *source* repo (port files, versioning DB).
The bucket above is the *binary cache*. They are unrelated systems.

Decision:

- **Host:** GitHub, private repo `backbay-labs/chio-vcpkg-registry`.
- **Provisioned by:** the Chio platform team alongside the Conan recipes
  in `standalone/arc/`. Out of scope for this gitops repo.
- **Write access:** the `chio-publisher` GitHub deploy key (CI), plus
  the existing `arc` maintainers. No human direct push to `main`.
- **Read access:** Org members + a fine-grained PAT held in 1Password
  for offline workstation use.
- **Why GitHub and not Nexus:** vcpkg overlay registries are git-native;
  Nexus does not host arbitrary git repos. Putting the registry in a
  separate repo (rather than under `arc/`) keeps the registry's commit
  history independent of Chio source releases, which is the convention
  vcpkg upstream documents and is what users will expect.

Consumer config (vcpkg manifest mode), in `vcpkg-configuration.json` of
each Chio C++ SDK:

```json
{
  "default-registry": {
    "kind": "git",
    "repository": "https://github.com/microsoft/vcpkg",
    "baseline": "<pinned sha>"
  },
  "registries": [
    {
      "kind": "git",
      "repository": "git@github.com:backbay-labs/chio-vcpkg-registry.git",
      "baseline": "<pinned sha>",
      "packages": ["chio-cpp", "chio-cpp-kernel", "chio-guard-cpp", "chio-drogon"]
    }
  ]
}
```

## Operator runbook

| Task | How |
|---|---|
| Rotate admin password | Update `chio-registry-nexus-admin` in OCI Vault; ExternalSecret refreshes within 1h; bootstrap Job re-rotates Nexus on next sync. |
| Rotate publisher token | Update `chio-registry-chio-publisher`; same flow. |
| Re-run bootstrap | `kubectl -n nexus delete job nexus-bootstrap` -> ArgoCD recreates. |
| Inspect Nexus UI | `kubectl -n nexus port-forward svc/nexus-repository-manager 8081:8081`, browse `localhost:8081`, login `admin` + the OCI Vault password. |
| Resize PVC | Edit `nexus.persistence.storageSize` in `apps/platform/nexus.yaml`, sync. OCI block volumes support online expansion. |

## Divergences from existing patterns

- **Bootstrap as a Job rather than a Helm hook.** The chart does not
  expose hooks for repository / user provisioning, and ArgoCD skips
  Helm hooks by default (see `airflow.yaml`'s `useHelmHooks: false`
  comment). A plain Job re-applied on every sync mirrors the
  `airflow.migrateDatabaseJob` pattern.
- **CSK reuse.** Documented above; called out so future readers do not
  treat the velero CSK as exclusive.
- **`oci-vault` ClusterSecretStore (not `aws-secrets-manager`).** The
  `manifests/origin-secrets/external-secret-redis.yaml` example still
  references the AWS-era store; the OCI store is `oci-vault`, defined
  in `manifests/external-secrets-store-oci/cluster-secret-store.yaml`.
- **Hostname under `dev.backbay.io`.** Matches `airflow.dev.backbay.io`,
  `dagster.dev.backbay.io`, `grafana.dev.backbay.io`. No new zone
  needed; external-dns picks the A record up off the HTTPRoute.
