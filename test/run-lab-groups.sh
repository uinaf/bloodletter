#!/usr/bin/env bash
set -eu

.blood/lab groups > .blood/groups
xargs -n 1 -P 3 .blood/lab < .blood/groups
