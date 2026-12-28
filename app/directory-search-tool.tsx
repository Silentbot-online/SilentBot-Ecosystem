'use client';

import { useEffect } from 'react';
import { directorySearch, searchPublicServices } from '../lib/directory-search';

const tool = {
  ...directorySearch,
  async execute(input: unknown = {}) {
    return searchPublicServices(input, location.origin);
  },
};

type Registry = { registerTool(definition: typeof tool, options: { signal: AbortSignal }): void | Promise<void> };
type ToolHost = { modelContext?: Registry };

export default function DirectorySearchTool() {
  useEffect(() => {
    const primary = (navigator as ToolHost).modelContext;
    const registry = typeof primary?.registerTool === 'function' ? primary : (document as ToolHost).modelContext;
    if (typeof registry?.registerTool !== 'function') return;
    const lifecycle = new AbortController();
    async function register() {
      try {
        await registry!.registerTool(tool, { signal: lifecycle.signal });
      } catch (error) {
        if (!lifecycle.signal.aborted) console.warn('WebMCP directory search registration failed.', error);
      }
    }
    void register();
    return () => lifecycle.abort();
  }, []);
  return null;
}
