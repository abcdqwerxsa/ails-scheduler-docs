import type { APIRoute } from 'astro';
import { buildMcpSearchIndex } from '../lib/docs-index';

export const prerender = true;

export const GET: APIRoute = async () => {
  const index = await buildMcpSearchIndex(import.meta.env.BASE_URL);
  return new Response(JSON.stringify(index, null, 2) + '\n', {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
