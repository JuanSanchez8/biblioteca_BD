#!/bin/sh
set -eu

npm ci
exec "$@"
