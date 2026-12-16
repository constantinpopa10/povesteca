import { fetchAIModelCatalog } from './ai-model-catalog.mjs';
const catalog = await fetchAIModelCatalog();
const pollinationsText = catalog.text.filter(item => item.provider === 'pollinations');
console.log('pollinations-text-count:', pollinationsText.length);
for (const item of pollinationsText.slice(0, 5)) console.log(item.id, '|', item.name);
