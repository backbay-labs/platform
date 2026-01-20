locals {
  argocd_apps_values = {
    applications = {
      "${var.root_app_name}" = {
        namespace = var.argocd_namespace
        project   = "default"
        source = {
          repoURL        = var.git_repo_url
          targetRevision = var.git_target_revision
          path           = var.gitops_path
        }
        destination = {
          server    = "https://kubernetes.default.svc"
          namespace = var.argocd_namespace
        }
        syncPolicy = {
          automated = {
            prune    = true
            selfHeal = true
          }
          syncOptions = [
            "CreateNamespace=true",
          ]
        }
      }
    }
  }

  argocd_values = {
    server = {
      service = {
        type = var.argocd_server_service_type
      }
    }

    repoServer = {
      # Temporary escape hatch for monorepos that include absolute symlinks
      # outside the GitOps path. Prefer fixing symlinks or using a dedicated
      # GitOps repo, then remove this flag.
      extraArgs = ["--allow-oob-symlinks"]
    }
    # Allow cluster overlays to reference shared bases outside their directory.
    # This enables `infra/gitops/clusters/...` to include `infra/gitops/apps/...`.
    configs = {
      cm = {
        "kustomize.buildOptions" = "--load-restrictor LoadRestrictionsNone"
      }
      # GitOps does not require submodules, and this repo contains large
      # submodules (e.g., native engine sources) that can slow syncs and
      # introduce brittle failures. Disable submodule init/checkout in Argo CD.
      params = {
        "reposerver.enable.git.submodule" = "false"
      }
    }
  }
}

resource "kubernetes_namespace_v1" "argocd" {
  metadata {
    name = var.argocd_namespace
  }
}

resource "kubernetes_secret_v1" "repo_credentials" {
  count = var.repo_basic_auth == null ? 0 : 1

  metadata {
    name      = "repo-credentials"
    namespace = kubernetes_namespace_v1.argocd.metadata[0].name
    labels = {
      "argocd.argoproj.io/secret-type" = "repository"
    }
  }

  type = "Opaque"

  data_wo = {
    url      = var.git_repo_url
    username = var.repo_basic_auth.username
    password = var.repo_basic_auth.password
  }

  data_wo_revision = var.repo_basic_auth_revision
}

resource "helm_release" "argocd" {
  name       = "argocd"
  namespace  = kubernetes_namespace_v1.argocd.metadata[0].name
  repository = "https://argoproj.github.io/argo-helm"
  chart      = "argo-cd"
  version    = var.argocd_chart_version

  create_namespace = false
  wait             = true
  timeout          = 600

  values = [yamlencode(local.argocd_values)]
}

resource "helm_release" "argocd_apps" {
  name       = "argocd-apps"
  namespace  = kubernetes_namespace_v1.argocd.metadata[0].name
  repository = "https://argoproj.github.io/argo-helm"
  chart      = "argocd-apps"
  version    = var.argocd_apps_chart_version

  create_namespace = false
  wait             = true
  timeout          = 300

  values = [yamlencode(local.argocd_apps_values)]

  depends_on = [helm_release.argocd]
}
