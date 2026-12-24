#!/usr/bin/env bash
# Operator tool, run from a workstation with AWS credentials. Lists SSH rules left by deploy runs.
# Usage: revoke-stale-ssh-rules.sh <security-group-id>                 (list only)
#        revoke-stale-ssh-rules.sh <security-group-id> <rule-id>...    (revoke the named rules)
set -euo pipefail

readonly GROUP_ID="${1:?usage: revoke-stale-ssh-rules.sh <security-group-id> [rule-id...]}"
shift

if (( $# == 0 )); then
  # JMESPath uses backticks for a literal string, so the query stays in single quotes.
  # shellcheck disable=SC2016
  aws ec2 describe-security-group-rules \
    --filters "Name=group-id,Values=${GROUP_ID}" "Name=tag:gha-run,Values=*" \
    --query 'SecurityGroupRules[].{Rule:SecurityGroupRuleId,Run:Tags[?Key==`gha-run`]|[0].Value,Cidr:CidrIpv4,Port:ToPort}' \
    --output table
  exit 0
fi

for rule_id in "$@"; do
  aws ec2 revoke-security-group-ingress --group-id "$GROUP_ID" --security-group-rule-ids "$rule_id"
  echo "revoked ${rule_id}"
done
