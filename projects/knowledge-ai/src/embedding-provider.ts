import { validateVector } from './embedding-retriever.ts';

export type EmbeddingProvider = {
  configuration: Record<string, string | number>;
  embed: (texts: string[]) => Promise<number[][]>;
};

// No implicit provider, credential search, or fallback to synthetic vectors.
export async function createEmbeddingProvider(env = process.env): Promise<EmbeddingProvider> {
  if (env.EMBEDDING_PROVIDER === 'local') {
    const model = env.EMBEDDING_MODEL?.trim();
    const revision = env.EMBEDDING_REVISION?.trim();
    if (!model || !revision) throw new Error('Local provider requires EMBEDDING_MODEL and EMBEDDING_REVISION');
    if (env.EMBEDDING_LOCAL_FILES_ONLY !== undefined && !['true', 'false'].includes(env.EMBEDDING_LOCAL_FILES_ONLY)) {
      throw new Error('EMBEDDING_LOCAL_FILES_ONLY must be true or false');
    }
    const localFilesOnly = env.EMBEDDING_LOCAL_FILES_ONLY === 'true';
    const { AutoTokenizer, AutoModel, FeatureExtractionPipeline, env: transformerEnv } = await import('@huggingface/transformers');
    transformerEnv.cacheDir = new URL('../.cache/models/', import.meta.url).pathname;
    transformerEnv.allowRemoteModels = !localFilesOnly;
    // Transformers.js 4.3.2 metadata discovery ignores revision/local_files_only.
    // In offline mode, point directly at the revision-specific cached directory.
    const source = localFilesOnly ? `${transformerEnv.cacheDir}${model}/${revision}/` : model;
    const tokenizer = await AutoTokenizer.from_pretrained(source, { revision, local_files_only: localFilesOnly });
    const encoder = await AutoModel.from_pretrained(source, {
      revision, dtype: 'q8', device: 'cpu', local_files_only: localFilesOnly,
    });
    const extractor = new FeatureExtractionPipeline({ task: 'feature-extraction', tokenizer, model: encoder });
    return {
      configuration: { provider: 'local', model, revision, dtype: 'q8', device: 'cpu', pooling: 'mean', normalize: 'true', localFilesOnly: String(localFilesOnly) },
      async embed(texts) {
        if (!texts.length || texts.some(text => !text.trim())) throw new Error('Embedding inputs must be nonempty');
        const output = await extractor(texts, { pooling: 'mean', normalize: true });
        const vectors: unknown[] = output.tolist();
        if (vectors.length !== texts.length) throw new Error('Provider returned an unexpected embedding count');
        for (const vector of vectors) validateVector(vector);
        const validated = vectors as number[][];
        for (const vector of validated) validateVector(vector, validated[0].length);
        return validated;
      },
    };
  }
  if (env.EMBEDDING_PROVIDER !== 'openai') {
    throw new Error('Set EMBEDDING_PROVIDER=local or openai and EMBEDDING_MODEL explicitly');
  }
  const model = env.EMBEDDING_MODEL?.trim();
  if (!model) throw new Error('EMBEDDING_MODEL is required');
  const key = env.OPENAI_API_KEY?.trim();
  if (!key) throw new Error('OPENAI_API_KEY is required for the openai provider');
  return {
    configuration: { provider: 'openai', model, endpoint: 'https://api.openai.com/v1/embeddings' },
    async embed(texts) {
      if (!texts.length || texts.some(text => !text.trim())) throw new Error('Embedding inputs must be nonempty');
      const response = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, input: texts, encoding_format: 'float' }),
        signal: AbortSignal.timeout(60_000),
      });
      // Do not echo provider bodies, which can contain request data.
      if (!response.ok) throw new Error(`OpenAI embeddings request failed (HTTP ${response.status})`);
      const body = await response.json() as { data?: { index: number; embedding: unknown }[] };
      if (!Array.isArray(body.data) || body.data.length !== texts.length) {
        throw new Error('Provider returned an unexpected embedding count');
      }
      const vectors: number[][] = new Array(texts.length);
      for (const item of body.data) {
        if (!Number.isSafeInteger(item.index) || item.index < 0 || item.index >= texts.length || vectors[item.index]) {
          throw new Error('Provider returned invalid or duplicate embedding indices');
        }
        validateVector(item.embedding);
        vectors[item.index] = item.embedding;
      }
      for (const vector of vectors) validateVector(vector, vectors[0].length);
      return vectors;
    },
  };
}
