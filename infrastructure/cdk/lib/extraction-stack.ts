import * as cdk from "aws-cdk-lib";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as lambdaNode from "aws-cdk-lib/aws-lambda-nodejs";
import * as lambdaEventSources from "aws-cdk-lib/aws-lambda-event-sources";
import * as sqs from "aws-cdk-lib/aws-sqs";
import * as iam from "aws-cdk-lib/aws-iam";
import * as ssm from "aws-cdk-lib/aws-ssm";
import type { Construct } from "constructs";
import path from "path";

interface ExtractionStackProps extends cdk.StackProps {
  extractionQueue: sqs.Queue;
}

export class ExtractionStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: ExtractionStackProps) {
    super(scope, id, props);

    const { extractionQueue } = props;

    const databaseUrl = ssm.StringParameter.valueForStringParameter(
      this,
      "/ours/DATABASE_URL"
    );

    // ─── Extraction Lambda (SQS-triggered) ────────────────────────────────────
    const extractionLambda = new lambdaNode.NodejsFunction(
      this,
      "ExtractionHandler",
      {
        entry: path.resolve(
          __dirname,
          "../../../src/handlers/extraction.ts"
        ),
        handler: "handler",
        runtime: lambda.Runtime.NODEJS_20_X,
        projectRoot: path.resolve(__dirname, "../../.."),
        timeout: cdk.Duration.minutes(5),
        memorySize: 1024,
        environment: {
          NODE_ENV: "production",
          DATABASE_URL: databaseUrl,
          // JWT keys not needed — extraction Lambda does not verify tokens
          JWT_PRIVATE_KEY_BASE64: "",
          JWT_PUBLIC_KEY_BASE64: "",
          AWS_BEDROCK_MODEL_ID: "us.anthropic.claude-sonnet-4-5-20250929-v1:0",
          EXTRACTION_QUEUE_URL: extractionQueue.queueUrl,
        },
        bundling: {
          minify: true,
          sourceMap: true,
          externalModules: ["@aws-sdk/*"],
        },
      }
    );

    // ─── SQS trigger — batch size 1 (one story per invocation) ────────────────
    extractionLambda.addEventSource(
      new lambdaEventSources.SqsEventSource(extractionQueue, {
        batchSize: 1,
        reportBatchItemFailures: true,
      })
    );

    // ─── IAM: allow Bedrock invocation ────────────────────────────────────────
    extractionLambda.addToRolePolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: ["bedrock:InvokeModel"],
        resources: [
          // Cross-region inference profile
          `arn:aws:bedrock:*::foundation-model/anthropic.claude-sonnet-4-5-20250929-v1:0`,
          // Inference profile ARN (for us.* prefix model IDs)
          `arn:aws:bedrock:us-east-1:*:inference-profile/us.anthropic.claude-sonnet-4-5-20250929-v1:0`,
        ],
      })
    );
  }
}
