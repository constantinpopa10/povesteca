// Preloaded only by isolated smoke tests. Never used by the production server.
const actualFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  const target = String(url);
  if (target === 'https://integrate.api.nvidia.com/v1/chat/completions') {
    const comic = { pages:Array.from({ length:4 }, (_, page) => ({
      panels:Array.from({ length:4 }, (_, panel) => ({
        scene:`Un moment din poveste, ${page * 4 + panel + 1}.`,
        alt:'Ilustrație de test.', caption:'Un moment din poveste.', dialogue:[],
      })),
    })) };
    return Response.json({ choices:[{ finish_reason:'stop', message:{ content:JSON.stringify(comic) } }] });
  }
  if (/^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/[a-f0-9]{32}\/ai\/run\//i.test(target)) {
    return Response.json({ success:true, result:{ image:'/9j/AAAA' } });
  }
  return actualFetch(url, options);
};
