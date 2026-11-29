/** Where the status endpoint lives. Used by both the server route table and the browser fetch. */
export const PATH = "/api/status";

/** The JSON body of `GET /api/status`, shared by the server and the browser code. */
export interface ServerStatus {
  runtime: string;
  platform: string;
  uptimeSeconds: number;
  memoryBytes: number;
  statusRequestCount: number;
  timestamp: string;
}
