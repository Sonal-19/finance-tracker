#!/bin/bash
# One-time setup so .github/workflows/mobile-release.yml can upload to Google Play.
#
# Creates, in GCP project $PROJECT (default: the app's Firebase project):
#   - the Google Play Android Developer API (enabled)
#   - service account play-publisher@$PROJECT.iam.gserviceaccount.com
#   - a Workload Identity pool that trusts GitHub Actions from $REPO only
# so the workflow gets short-lived Play tokens without any stored JSON key,
# then sets the GCP_WIF_PROVIDER / GCP_PLAY_SERVICE_ACCOUNT repo variables.
# Signing secrets are separate: bun secrets:ci (Proton Pass, docs/ci-cd.md).
#
# Run it yourself, logged in to the Google account that owns the project:
#   gcloud auth login <account>
#   bash apps/mobile/scripts/setup-play-ci.sh
# Safe to re-run: existing resources are kept.
set -euo pipefail

PROJECT="${PROJECT:-finance-tracker-423c5}"
REPO="${REPO:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
SA_NAME=play-publisher
SA="$SA_NAME@$PROJECT.iam.gserviceaccount.com"
POOL=github
PROVIDER=github

echo "▸ Project $PROJECT as $(gcloud config get-value account 2>/dev/null), repo $REPO"
gcloud config set project "$PROJECT" >/dev/null
NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')

echo "▸ Enabling APIs"
gcloud services enable androidpublisher.googleapis.com iamcredentials.googleapis.com sts.googleapis.com

echo "▸ Service account"
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 ||
  gcloud iam service-accounts create "$SA_NAME" --display-name="Play publisher (GitHub Actions)"

echo "▸ Workload Identity pool + GitHub provider"
gcloud iam workload-identity-pools describe "$POOL" --location=global >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools create "$POOL" --location=global --display-name="GitHub Actions"
gcloud iam workload-identity-pools providers describe "$PROVIDER" --location=global --workload-identity-pool="$POOL" >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" \
    --location=global --workload-identity-pool="$POOL" \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
    --attribute-condition="assertion.repository == '$REPO'"

echo "▸ Allowing $REPO to impersonate $SA"
MEMBER="principalSet://iam.googleapis.com/projects/$NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.repository/$REPO"
gcloud iam service-accounts add-iam-policy-binding "$SA" --role=roles/iam.workloadIdentityUser --member="$MEMBER" >/dev/null
gcloud iam service-accounts add-iam-policy-binding "$SA" --role=roles/iam.serviceAccountTokenCreator --member="$MEMBER" >/dev/null

echo "▸ GitHub variables"
gh variable set GCP_WIF_PROVIDER -R "$REPO" \
  --body "projects/$NUMBER/locations/global/workloadIdentityPools/$POOL/providers/$PROVIDER"
gh variable set GCP_PLAY_SERVICE_ACCOUNT -R "$REPO" --body "$SA"

echo
echo "✓ Done. Last step, in Play Console → Users and permissions → Invite new users:"
echo "    $SA"
echo "  App: SpentOwl — grant 'Release to production, exclude devices, and use Play App Signing'"
echo "  and 'Release apps to testing tracks'."
