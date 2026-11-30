# Retrieval eval

> Mode: `local-ollama`. Local Ollama run. Chat, reranking, and the faithfulness judge use gemma4:31b.  Chat, reranking, and the faithfulness judge use the base model gemma4:31b with options.num_ctx=16384. Embeddings use embeddinggemma (768 dimensions), not text-embedding-3-small, and nothing is written to Supabase. The vector leg is in-process cosine top-k with no 0.3 floor. That floor in match_documents was chosen for OpenAI cosine scores and does not transfer to this model. The keyword leg ORs at most 40 lightly stemmed lexemes and ranks them with BM25 (k1 = 1.2, b = 0.75). Postgres search_documents_fts uses the english snowball stemmer, ts_rank_cd, and heading weight A against body weight B. Fusion is the same reciprocal rank fusion with k = 60. The local judge is weaker than a held-out judge: it is the same model that wrote the answer, so it shares that model's blind spots.

Hardware: Apple M4 Pro, 64 GB RAM, darwin/arm64

Models: chat `gemma4:31b`, embeddings `embeddinggemma` (768 dimensions), reranker `gemma4:31b`, judge `gemma4:31b`.
Date: 2026-11-29.

| Chunking | Retriever | Recall@1 | Recall@5 | MRR | Faithfulness | Citation accuracy |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| paragraph-500-50 | vector | 0.276 | 0.790 | 0.613 | 0.585 | 0.476 |
| paragraph-500-50 | hybrid | 0.496 | 0.830 | 0.791 | 0.585 | 0.512 |
| paragraph-500-50 | hybrid-rerank | 0.663 | 0.933 | 0.964 | 0.415 | 0.464 |
| paragraph-1000-100 | vector | 0.415 | 0.801 | 0.754 | 0.525 | 0.476 |
| paragraph-1000-100 | hybrid | 0.471 | 0.854 | 0.815 | 0.450 | 0.500 |
| paragraph-1000-100 | hybrid-rerank | 0.629 | 0.965 | 0.988 | 0.366 | 0.452 |
| heading-aware | vector | 0.357 | 0.810 | 0.641 | 0.571 | 0.536 |
| heading-aware | hybrid | 0.435 | 0.821 | 0.717 | 0.571 | 0.516 |
| heading-aware | hybrid-rerank | 0.696 | 0.964 | 0.984 | 0.537 | 0.575 |

Judge `ollama:gemma4:31b` control accuracy: 1.000 on 6 labelled controls (0 judge errors).
Embedder `ollama:embeddinggemma`. Full text `in-memory-bm25-or-lexemes`. Reranker `ollama:gemma4:31b`. Vector floor 0. RRF k 60.
Generated at 2026-11-29T20:49:54.391Z.
