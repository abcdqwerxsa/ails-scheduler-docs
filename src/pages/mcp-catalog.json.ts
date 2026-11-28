import type { APIRoute } from 'astro';
import { buildMcpCatalog } from '../lib/docs-index';

export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
  const catalog = await buildMcpCatalog(site?.toString(), import.meta.env.BASE_URL);
  return new Response(JSON.stringify(catalog, null, 2) + '\n', {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
