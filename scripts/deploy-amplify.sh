#!/usr/bin/env bash
set -euo pipefail

: "${AMPLIFY_APP_ID:?Set AMPLIFY_APP_ID to the Amplify Hosting app ID}"
: "${AMPLIFY_BRANCH:?Set AMPLIFY_BRANCH to the Amplify Hosting branch name}"
: "${BILLORA_ARCHIVE:?Set BILLORA_ARCHIVE to the path of the built ZIP}"
test -s "$BILLORA_ARCHIVE"

target=(--app-id "$AMPLIFY_APP_ID" --branch-name "$AMPLIFY_BRANCH")
deployment=$(aws amplify create-deployment "${target[@]}" --output json)
job_id=$(jq -er '.jobId | select(type == "string" and test("^[0-9]+$"))' <<< "$deployment")
upload_url=$(jq -er '.zipUploadUrl | select(type == "string" and startswith("https://"))' <<< "$deployment")
if [[ "${GITHUB_ACTIONS:-}" == true ]]; then
  echo "::add-mask::$upload_url"
fi

curl --fail --silent --show-error --retry 2 --max-time 120 --upload-file "$BILLORA_ARCHIVE" "$upload_url"
aws amplify start-deployment "${target[@]}" --job-id "$job_id" --query 'jobSummary.status' --output text

for ((attempt = 0; attempt < 60; attempt++)); do
  status=$(aws amplify get-job "${target[@]}" --job-id "$job_id" --query 'job.summary.status' --output text)
  case "$status" in
    SUCCEED)
      echo "Amplify job $job_id succeeded."
      exit 0
      ;;
    FAILED|CANCELLED)
      echo "Amplify job $job_id ended with status $status. Check the job in the Amplify console." >&2
      exit 1
      ;;
    *)
      echo "Amplify job $job_id status is $status."
      sleep 10
      ;;
  esac
done

echo "Amplify job $job_id is still $status. Check the job in the Amplify console." >&2
exit 1
