output "argocd_namespace" {
  value       = var.argocd_namespace
  description = "Namespace where Argo CD was installed."
}

output "argocd_server_service" {
  value       = "argocd-server"
  description = "Service name for Argo CD API/UI."
}
