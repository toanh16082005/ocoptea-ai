/**
 * Cloudflare Pages Functions — Catch-all API Gateway (`/api/*`)
 * Điều hướng toàn bộ request `/api/*` vào Edge Multi-Agent Worker (`frontend/worker/index.ts`).
 */
import { handleWorkerApiRequest, type WorkerEnv } from '../../worker/index';

interface PagesFunctionContext {
  request: Request;
  env: WorkerEnv;
  params: Record<string, string | string[]>;
  next: () => Promise<Response>;
}

export const onRequest = async (context: PagesFunctionContext): Promise<Response> => {
  return handleWorkerApiRequest(context.request, context.env);
};
