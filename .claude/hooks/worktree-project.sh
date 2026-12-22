#!/usr/bin/env bash
# Shared by worktree creation and the sandbox E2E reset check.
set -euo pipefail
name=$1
project="social-tennis-wt-$(tr 'A-Z' 'a-z' <<<"$name" | tr -c 'a-z0-9_\n-' '-')-$(printf %s "$name" | cksum | cut -d' ' -f1)"
printf '%s\n' "$project"
