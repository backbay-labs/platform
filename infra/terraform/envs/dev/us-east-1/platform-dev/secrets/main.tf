# -----------------------------------------------------------------------------
# Origin BFF Secrets
# -----------------------------------------------------------------------------

resource "random_password" "origin_bff_db_password" {
  length  = 32
  special = false
}

resource "random_uuid" "origin_bff_supabase_anon_key" {}

resource "aws_secretsmanager_secret" "origin_bff" {
  name        = "${var.cluster_name}/origin-bff"
  description = "Secrets for the Origin BFF service"
  tags        = var.tags
}

resource "aws_secretsmanager_secret_version" "origin_bff" {
  secret_id = aws_secretsmanager_secret.origin_bff.id
  secret_string = jsonencode({
    database-url     = "postgresql://origin:${random_password.origin_bff_db_password.result}@origin-db.internal:5432/origin?sslmode=require"
    direct-url       = "postgresql://origin:${random_password.origin_bff_db_password.result}@origin-db.internal:5432/origin?sslmode=require"
    supabase-url     = "https://CHANGE_ME.supabase.co"
    supabase-anon-key = "CHANGE_ME"
  })

  lifecycle {
    ignore_changes = [secret_string]
  }
}

# -----------------------------------------------------------------------------
# Origin Agents API Secrets
# -----------------------------------------------------------------------------

resource "random_password" "origin_agents_db_password" {
  length  = 32
  special = false
}

resource "aws_secretsmanager_secret" "origin_agents_api" {
  name        = "${var.cluster_name}/origin-agents-api"
  description = "Secrets for the Origin Agents API service"
  tags        = var.tags
}

resource "aws_secretsmanager_secret_version" "origin_agents_api" {
  secret_id = aws_secretsmanager_secret.origin_agents_api.id
  secret_string = jsonencode({
    database-url = "postgresql://origin:${random_password.origin_agents_db_password.result}@origin-db.internal:5432/origin_agents?sslmode=require"
    redis-url    = "redis://:${random_password.origin_redis_password.result}@origin-redis-master.origin.svc.cluster.local:6379/0"
  })

  lifecycle {
    ignore_changes = [secret_string]
  }
}

# -----------------------------------------------------------------------------
# Origin Redis Auth
# -----------------------------------------------------------------------------

resource "random_password" "origin_redis_password" {
  length  = 32
  special = false
}

resource "aws_secretsmanager_secret" "origin_redis" {
  name        = "${var.cluster_name}/origin-redis"
  description = "Redis auth password for Origin namespace"
  tags        = var.tags
}

resource "aws_secretsmanager_secret_version" "origin_redis" {
  secret_id = aws_secretsmanager_secret.origin_redis.id
  secret_string = jsonencode({
    redis-password = random_password.origin_redis_password.result
  })

  lifecycle {
    ignore_changes = [secret_string]
  }
}
