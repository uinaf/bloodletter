#!/usr/bin/env bash
set -eu

if [[ $# == 0 ]]; then
  .blood/lab groups > .blood/groups
else
  printf '%s\n' "$@" > .blood/groups
fi
xargs -n 1 -P 3 .blood/lab < .blood/groups
