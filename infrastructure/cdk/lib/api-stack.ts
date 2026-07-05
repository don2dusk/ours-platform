import * as cdk from "aws-cdk-lib";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as lambdaNode from "aws-cdk-lib/aws-lambda-nodejs";
import * as apigatewayv2 from "aws-cdk-lib/aws-apigatewayv2";
import * as apigatewayv2Integrations from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as sqs from "aws-cdk-lib/aws-sqs";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as ssm from "aws-cdk-lib/aws-ssm";
import * as iam from "aws-cdk-lib/aws-iam";
import type { Construct } from "constructs";
import path from "path";

export class ApiStack extends cdk.Stack {
  public readonly extractionQueue: sqs.Queue;
  public readonly documentsBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // ─── SQS Queue for async extraction ────────────────────────────────────────
    const deadLetterQueue = new sqs.Queue(this, "ExtractionDLQ", {
      retentionPeriod: cdk.Duration.days(14),
    });

    this.extractionQueue = new sqs.Queue(this, "ExtractionQueue", {
      visibilityTimeout: cdk.Duration.minutes(5),
      deadLetterQueue: {
        queue: deadLetterQueue,
        maxReceiveCount: 3,
      },
    });

    // ─── S3 Bucket for document uploads ──────────────────────────────────────
    this.documentsBucket = new s3.Bucket(this, "DocumentsBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      lifecycleRules: [{ expiration: cdk.Duration.days(30) }],
      cors: [
        {
          allowedMethods: [s3.HttpMethods.PUT],
          allowedOrigins: ["*"],
          allowedHeaders: ["*"],
          maxAge: 3000,
        },
      ],
    });

    // ─── Environment variables from SSM ────────────────────────────────────────
    // Store secrets in AWS SSM Parameter Store; reference them here.
    // In production, use AWS Secrets Manager for the DB URL and JWT keys.
    const databaseUrl = ssm.StringParameter.valueForStringParameter(
      this,
      "/ours/DATABASE_URL"
    );
    const jwtPrivateKey = ssm.StringParameter.valueForStringParameter(
      this,
      "/ours/JWT_PRIVATE_KEY_BASE64"
    );
    const jwtPublicKey = ssm.StringParameter.valueForStringParameter(
      this,
      "/ours/JWT_PUBLIC_KEY_BASE64"
    );

    // Comma-separated list of allowed origins, e.g.:
    // "https://ours.thelegacyinitiative.org,https://d1abc123.cloudfront.net"
    const allowedOriginsRaw = ssm.StringParameter.valueForStringParameter(
      this,
      "/ours/ALLOWED_ORIGINS"
    );
    const allowedOrigins = cdk.Fn.split(",", allowedOriginsRaw);

    // ─── API Lambda (all HTTP routes) ──────────────────────────────────────────
    const apiLambda = new lambdaNode.NodejsFunction(this, "ApiHandler", {
      entry: path.resolve(__dirname, "../../../src/handlers/index.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      projectRoot: path.resolve(__dirname, "../../.."),
      timeout: cdk.Duration.seconds(30),
      memorySize: 512,
      environment: {
        NODE_ENV: "production",
        DATABASE_URL: databaseUrl,
        JWT_PRIVATE_KEY_BASE64: jwtPrivateKey,
        JWT_PUBLIC_KEY_BASE64: jwtPublicKey,
        JWT_ACCESS_TTL: "15m",
        REFRESH_TOKEN_TTL_DAYS: "30",
        AWS_BEDROCK_MODEL_ID: "us.anthropic.claude-sonnet-4-5-20250929-v1:0",
        EXTRACTION_QUEUE_URL: this.extractionQueue.queueUrl,
        DOCUMENTS_BUCKET: this.documentsBucket.bucketName,
      },
      bundling: {
        minify: true,
        sourceMap: true,
        externalModules: ["@aws-sdk/*"],
      },
    });

    // Grant API Lambda permission to send to SQS and access S3 documents
    this.extractionQueue.grantSendMessages(apiLambda);
    this.documentsBucket.grantPut(apiLambda);
    this.documentsBucket.grantRead(apiLambda);

    // ─── IAM: allow Bedrock invocation ────────────────────────────────────────
    // The API Lambda synchronously calls Bedrock during document upload to
    // auto-extract title/sector/country (see extractStoryMetadata). Without
    // this grant the call fails with AccessDenied and is silently swallowed,
    // leaving the fields null. Mirrors the grant on the extraction Lambda.
    apiLambda.addToRolePolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: ["bedrock:InvokeModel"],
        resources: [
          // Foundation model (any region the inference profile routes to)
          `arn:aws:bedrock:*::foundation-model/anthropic.claude-sonnet-4-5-20250929-v1:0`,
          // Inference profile ARN (for us.* prefix model IDs)
          `arn:aws:bedrock:us-east-1:*:inference-profile/us.anthropic.claude-sonnet-4-5-20250929-v1:0`,
        ],
      })
    );

    // ─── API Gateway HTTP API ──────────────────────────────────────────────────
    const httpApi = new apigatewayv2.HttpApi(this, "OursApi", {
      apiName: "ours-platform-api",
      corsPreflight: {
        allowOrigins: allowedOrigins,
        allowMethods: [apigatewayv2.CorsHttpMethod.ANY],
        allowHeaders: ["Authorization", "Content-Type", "Cookie"],
        allowCredentials: true,
        maxAge: cdk.Duration.days(1),
      },
    });

    httpApi.addRoutes({
      path: "/{proxy+}",
      methods: [apigatewayv2.HttpMethod.ANY],
      integration: new apigatewayv2Integrations.HttpLambdaIntegration(
        "ApiIntegration",
        apiLambda
      ),
    });

    // ─── Outputs ───────────────────────────────────────────────────────────────
    new cdk.CfnOutput(this, "ApiUrl", {
      value: httpApi.url ?? "unknown",
      description: "OURS Platform API Gateway URL",
    });

    new cdk.CfnOutput(this, "ExtractionQueueUrl", {
      value: this.extractionQueue.queueUrl,
      description: "SQS Queue URL for story extraction",
    });

    new cdk.CfnOutput(this, "DocumentsBucketName", {
      value: this.documentsBucket.bucketName,
      description: "S3 bucket for story document uploads",
    });
  }
}
