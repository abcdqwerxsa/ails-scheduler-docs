import type { APIRoute, GetStaticPaths } from 'astro';
import { getMarkdownDocs } from '../../lib/docs-index';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
  const docs = await getMarkdownDocs(import.meta.env.BASE_URL);
  return docs.map((doc) => ({
    params: { slug: doc.markdownSlug },
    props: { markdown: doc.cleanMarkdown },
  }));
};

export const GET: APIRoute = ({ props }) => {
  return new Response(props.markdown as string, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
    },
  });
};
