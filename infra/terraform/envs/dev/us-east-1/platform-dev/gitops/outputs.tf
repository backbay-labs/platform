output "argocd_namespace" {
  value       = module.argocd.argocd_namespace
  description = "Namespace where Argo CD was installed."
}

output "argocd_server_service" {
  value       = module.argocd.argocd_server_service
  description = "Service name for Argo CD API/UI."
}

