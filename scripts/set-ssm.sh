#!/usr/bin/env bash
set -e

DB_URL="postgresql://postgres.vgwtrwwdqasvqucggxva:StOVUOZwGLUR6Fkz@aws-1-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1"
JWT_PRIVATE=$(grep '^JWT_PRIVATE_KEY_BASE64' "$(dirname "$0")/../.env" | cut -d= -f2-)
JWT_PUBLIC=$(grep '^JWT_PUBLIC_KEY_BASE64' "$(dirname "$0")/../.env" | cut -d= -f2-)

# CloudFormation dynamic SSM references only support String/StringList — not SecureString.
# Access is controlled via IAM on the Lambda execution role instead.

aws ssm put-parameter --name "/ours/DATABASE_URL"           --value "$DB_URL"        --type String --overwrite
aws ssm put-parameter --name "/ours/JWT_PRIVATE_KEY_BASE64" --value "$JWT_PRIVATE"   --type String --overwrite
aws ssm put-parameter --name "/ours/JWT_PUBLIC_KEY_BASE64"  --value "$JWT_PUBLIC"    --type String --overwrite
aws ssm put-parameter --name "/ours/ALLOWED_ORIGINS"        --value "http://localhost:5173" --type String --overwrite

echo "All SSM parameters set as String type."
