#!/usr/bin/env bash
set -euo pipefail

FRONTEND_BUCKET="${FRONTEND_BUCKET:-bigbridz-edu-frontend-prod-678716369596-ap-southeast-2-an}"
CLOUDFRONT_DISTRIBUTION_ID="${CLOUDFRONT_DISTRIBUTION_ID:-E1J0FFBKW9AFC8}"
SOURCE_DIR="${1:-dist/ui-app/browser}"

if [[ "${FRONTEND_BUCKET}" != "bigbridz-edu-frontend-prod-678716369596-ap-southeast-2-an" ]]; then
  echo "Refusing to deploy to unexpected bucket: ${FRONTEND_BUCKET}" >&2
  exit 1
fi

test -f "${SOURCE_DIR}/index.html"
test -n "$(ls "${SOURCE_DIR}"/main-*.js 2>/dev/null)"
grep -R -q "https://api.edu.bigbridz.com/api" "${SOURCE_DIR}"

aws s3 sync "${SOURCE_DIR}" "s3://${FRONTEND_BUCKET}" \
  --exclude "index.html" \
  --exclude "*.map" \
  --cache-control "public,max-age=31536000,immutable" \
  --only-show-errors

aws s3 cp "${SOURCE_DIR}/index.html" "s3://${FRONTEND_BUCKET}/index.html" \
  --cache-control "no-cache,no-store,must-revalidate" \
  --content-type "text/html; charset=utf-8" \
  --only-show-errors

INVALIDATION_ID=$(aws cloudfront create-invalidation \
  --distribution-id "${CLOUDFRONT_DISTRIBUTION_ID}" \
  --paths "/index.html" "/" \
  --query 'Invalidation.Id' \
  --output text)

echo "Invalidation started: ${INVALIDATION_ID}"
aws cloudfront wait invalidation-completed \
  --distribution-id "${CLOUDFRONT_DISTRIBUTION_ID}" \
  --id "${INVALIDATION_ID}"
echo "Frontend deploy completed"
