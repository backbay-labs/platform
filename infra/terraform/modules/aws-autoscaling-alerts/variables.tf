variable "name_prefix" {
  type        = string
  description = "Prefix for created resources."
}

variable "email_subscriptions" {
  type        = list(string)
  description = "Email addresses to subscribe to the alerts SNS topic (requires email confirmation)."
  default     = []
}

variable "tags" {
  type        = map(string)
  description = "Tags to apply to AWS resources."
  default     = {}
}

