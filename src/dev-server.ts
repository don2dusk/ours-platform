/**
 * Local development server — wraps Lambda handlers in a plain HTTP server.
 * Converts Node.js IncomingMessage → API Gateway HTTP API v2 event format.
 * NOT for production use.
 */
import http from "http";
import { env } from "./config/env";
import { handler } from "./handlers/index";
import type { APIGatewayProxyEventV2, Context } from "aws-lambda";

function buildEvent(
  req: http.IncomingMessage,
  body: string
): APIGatewayProxyEventV2 {
  const url = new URL(req.url ?? "/", `http://localhost`);
  const queryStringParameters: Record<string, string> = {};
  url.searchParams.forEach((v, k) => {
    queryStringParameters[k] = v;
  });

  return {
    version: "2.0",
    routeKey: `${req.method} ${url.pathname}`,
    rawPath: url.pathname,
    rawQueryString: url.search.slice(1),
    headers: req.headers as Record<string, string>,
    queryStringParameters,
    pathParameters: {},
    requestContext: {
      accountId: "local",
      apiId: "local",
      domainName: "localhost",
      domainPrefix: "localhost",
      http: {
        method: req.method ?? "GET",
        path: url.pathname,
        protocol: "HTTP/1.1",
        sourceIp: "127.0.0.1",
        userAgent: req.headers["user-agent"] ?? "",
      },
      requestId: `local-${Date.now()}`,
      routeKey: `${req.method} ${url.pathname}`,
      stage: "$default",
      time: new Date().toISOString(),
      timeEpoch: Date.now(),
    },
    body: body || undefined,
    isBase64Encoded: false,
  } as unknown as APIGatewayProxyEventV2;
}

const fakeContext: Context = {
  functionName: "ours-dev",
  functionVersion: "local",
  invokedFunctionArn: "arn:local",
  memoryLimitInMB: "512",
  awsRequestId: "local",
  logGroupName: "/aws/lambda/ours-dev",
  logStreamName: "local",
  getRemainingTimeInMillis: () => 30000,
  done: () => {},
  fail: () => {},
  succeed: () => {},
  callbackWaitsForEmptyEventLoop: false,
};

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "http://localhost:5173",
  "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Authorization,Content-Type",
  "Access-Control-Allow-Credentials": "true",
  "Access-Control-Max-Age": "86400",
};

const server = http.createServer((req, res) => {
  // Respond to CORS preflight immediately — no Lambda invocation needed
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  const chunks: Buffer[] = [];
  req.on("data", (chunk: Buffer) => chunks.push(chunk));
  req.on("end", async () => {
    const body = Buffer.concat(chunks).toString();
    try {
      const event = buildEvent(req, body);
      const result = await handler(event, fakeContext);
      const response = (result ?? { statusCode: 200, body: "" }) as {
        statusCode?: number;
        body?: string;
        headers?: Record<string, string>;
      };
      const statusCode = response.statusCode ?? 200;
      const responseBody = response.body ?? "";
      const headers = response.headers ?? {};

      res.writeHead(statusCode, {
        "Content-Type": "application/json",
        ...CORS_HEADERS,
        ...headers,
      });
      res.end(responseBody);
    } catch (err) {
      console.error("[DevServer] Unhandled error:", err);
      res.writeHead(500, CORS_HEADERS);
      res.end(JSON.stringify({ error: "Internal Server Error" }));
    }
  });
});

server.listen(env.PORT, () => {
  console.log(`\n[OURS Dev Server] Running at http://localhost:${env.PORT}`);
  console.log(`[OURS Dev Server] NODE_ENV=${env.NODE_ENV}\n`);
});
