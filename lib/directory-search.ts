import { filterServiceDirectory, serviceDirectory } from './service-directory';

const categories = serviceDirectory.map(section => section.id);
export const directorySearch = {
  name: 'search_public_services',
  description: 'Search the public SilentBot service directory. Combine a keyword and category, use either filter alone, or omit both to list all services.',
  annotations: { readOnlyHint: true },
  inputSchema: {
    type: 'object',
    properties: {
      keyword: { type: 'string', maxLength: 120, description: 'Words to match in the service listing.' },
      category: { type: 'string', enum: categories },
    },
    additionalProperties: false,
  },
};

export function searchPublicServices(input: unknown, origin: string) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => key !== 'keyword' && key !== 'category')) {
    throw new Error('Expected an object with optional keyword and category filters.');
  }
  const { keyword, category } = input as Record<string, unknown>;
  if (keyword !== undefined && (typeof keyword !== 'string' || [...keyword].length > 120)) {
    throw new Error('Use a keyword of up to 120 characters.');
  }
  if (category !== undefined && (typeof category !== 'string' || !categories.includes(category))) {
    throw new Error('Choose a category from the public directory.');
  }
  const { groups, total } = filterServiceDirectory(keyword, category);
  const services = groups.flatMap(group => group.services.map(service => ({
    category: group.id, title: service.title, summary: service.summary, access: service.access,
    url: new URL(service.href, new URL('/services', origin)).href,
  })));
  return { content: [{ type: 'text', text: JSON.stringify({ total, services }) }] };
}
