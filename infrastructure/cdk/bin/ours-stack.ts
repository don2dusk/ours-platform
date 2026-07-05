#!/usr/bin/env node
import "source-map-support/register";
import * as cdk from "aws-cdk-lib";
import { ApiStack } from "../lib/api-stack";
import { ExtractionStack } from "../lib/extraction-stack";

const app = new cdk.App();

const env = {
  account: process.env["CDK_DEFAULT_ACCOUNT"],
  region: process.env["CDK_DEFAULT_REGION"] ?? "us-east-1",
};

const apiStack = new ApiStack(app, "OursApiStack", { env });
new ExtractionStack(app, "OursExtractionStack", {
  env,
  extractionQueue: apiStack.extractionQueue,
});
