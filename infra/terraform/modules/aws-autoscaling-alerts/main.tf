locals {
  tags = merge(
    {
      "project" = "glia-fab"
      "stack"   = "aws-autoscaling-alerts"
    },
    var.tags,
  )
}

resource "aws_sns_topic" "alerts" {
  name = "${var.name_prefix}-infra-alerts"
  tags = local.tags
}

resource "aws_sns_topic_subscription" "email" {
  for_each = toset(var.email_subscriptions)

  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = each.value
}

resource "aws_cloudwatch_event_rule" "autoscaling_launch_failed" {
  name        = "${var.name_prefix}-autoscaling-launch-failed"
  description = "Alert on Auto Scaling instance launch failures (often quota/capacity related)."

  event_pattern = jsonencode({
    "source" : ["aws.autoscaling"],
    "detail-type" : ["EC2 Instance Launch Unsuccessful"]
  })

  tags = local.tags
}

resource "aws_cloudwatch_event_target" "autoscaling_launch_failed_sns" {
  rule = aws_cloudwatch_event_rule.autoscaling_launch_failed.name
  arn  = aws_sns_topic.alerts.arn
}

data "aws_iam_policy_document" "sns_publish_from_eventbridge" {
  statement {
    sid     = "AllowEventBridgePublish"
    effect  = "Allow"
    actions = ["sns:Publish"]

    principals {
      type        = "Service"
      identifiers = ["events.amazonaws.com"]
    }

    resources = [aws_sns_topic.alerts.arn]

    condition {
      test     = "ArnEquals"
      variable = "aws:SourceArn"
      values   = [aws_cloudwatch_event_rule.autoscaling_launch_failed.arn]
    }
  }
}

resource "aws_sns_topic_policy" "allow_eventbridge" {
  arn    = aws_sns_topic.alerts.arn
  policy = data.aws_iam_policy_document.sns_publish_from_eventbridge.json
}

