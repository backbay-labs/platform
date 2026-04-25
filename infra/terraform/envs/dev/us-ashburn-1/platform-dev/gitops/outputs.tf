output "argocd_namespace" {
  value = var.argocd_namespace
}

output "argocd_initial_admin_password_hint" {
  description = "Command to fetch the auto-generated Argo CD admin password."
  value       = "kubectl -n ${var.argocd_namespace} get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d; echo"
}

output "argocd_port_forward_hint" {
  description = "Command to expose the Argo CD UI locally."
  value       = "kubectl -n ${var.argocd_namespace} port-forward svc/argocd-server 8080:443"
}
