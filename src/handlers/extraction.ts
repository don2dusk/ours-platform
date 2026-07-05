import type { SQSHandler } from "aws-lambda";
import { runExtraction } from "../services/agent/extraction.agent";

interface ExtractionMessage {
  storyId: string;
  userId: string;
  sessionId: string;
}

// SQS-triggered Lambda — no HTTP, no middy HTTP middleware
export const handler: SQSHandler = async (event) => {
  for (const record of event.Records) {
    let message: ExtractionMessage;

    try {
      message = JSON.parse(record.body) as ExtractionMessage;
    } catch (err) {
      console.error("[Extraction] Failed to parse SQS message:", record.body, err);
      continue; // skip malformed messages — don't block the queue
    }

    try {
      console.log(`[Extraction] Processing story ${message.storyId}`);
      await runExtraction(message.storyId, message.userId);
      console.log(`[Extraction] Completed story ${message.storyId}`);
    } catch (err) {
      console.error(`[Extraction] Failed for story ${message.storyId}:`, err);
      // Re-throwing causes SQS to retry (up to maxReceiveCount), then DLQ
      throw err;
    }
  }
};
