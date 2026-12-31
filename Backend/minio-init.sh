#!/bin/sh
set -eu
mcli alias set local http://s3:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null
mcli mb --ignore-existing local/user-prompts local/ml-models

# Both services read from the other prefix and write only to their own.
provision() {
    policy=$1
    account=$2
    password=$3
    mcli admin policy create local "$policy" "$4" >/dev/null
    mcli admin user add local "$account" "$password" >/dev/null
    if ! mcli admin user info local "$account" | grep -Fq "PolicyName: $policy"; then
        mcli admin policy attach local "$policy" --user "$account" >/dev/null
    fi
}
cat > /tmp/main_for_user_prompts_raw.json <<'JSON'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:ListMultipartUploadParts",
        "s3:AbortMultipartUpload",
        "s3:RestoreObject"
      ],
      "Resource": [
        "arn:aws:s3:::user-prompts/raw/*"
      ]
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject"
      ],
      "Resource": [
        "arn:aws:s3:::user-prompts/results/*"
      ]
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::user-prompts"
      ]
    }
  ]
}
JSON
provision main_for_user_prompts_raw "$MINIO__REQUESTER_USER_NAME" "$MINIO__REQUESTER_USER_PASSWORD" /tmp/main_for_user_prompts_raw.json
cat > /tmp/main_for_user_prompts_results.json <<'JSON'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:ListMultipartUploadParts",
        "s3:AbortMultipartUpload",
        "s3:RestoreObject"
      ],
      "Resource": [
        "arn:aws:s3:::user-prompts/results/*"
      ]
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject"
      ],
      "Resource": [
        "arn:aws:s3:::user-prompts/raw/*"
      ]
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::user-prompts"
      ]
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject"
      ],
      "Resource": [
        "arn:aws:s3:::ml-models/*"
      ]
    }
  ]
}
JSON
provision main_for_user_prompts_results "$MINIO__ML_USER_NAME" "$MINIO__ML_USER_PASSWORD" /tmp/main_for_user_prompts_results.json
