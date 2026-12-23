"""Offline evaluation script for FOODZONE Hybrid Recommender (Precision@K, Recall@K, NDCG@K)."""

import math
from typing import List, Set


def precision_at_k(recommended: List[str], relevant: Set[str], k: int = 6) -> float:
    if k <= 0:
        return 0.0
    top_k = recommended[:k]
    hits = sum(1 for item in top_k if item in relevant)
    return hits / k


def recall_at_k(recommended: List[str], relevant: Set[str], k: int = 6) -> float:
    if not relevant:
        return 0.0
    top_k = recommended[:k]
    hits = sum(1 for item in top_k if item in relevant)
    return hits / len(relevant)


def ndcg_at_k(recommended: List[str], relevant: Set[str], k: int = 6) -> float:
    top_k = recommended[:k]
    dcg = sum(
        1.0 / math.log2(idx + 2)
        for idx, item in enumerate(top_k)
        if item in relevant
    )
    ideal_hits = min(len(relevant), k)
    idcg = sum(1.0 / math.log2(idx + 2) for idx in range(ideal_hits))
    return dcg / idcg if idcg > 0 else 0.0


if __name__ == "__main__":
    # Smoke test for evaluation metrics
    sample_rec = ["item_a", "item_b", "item_c", "item_d", "item_e", "item_f"]
    sample_rel = {"item_a", "item_c", "item_x"}
    print(f"Precision@6: {precision_at_k(sample_rec, sample_rel, 6):.3f}")
    print(f"Recall@6:    {recall_at_k(sample_rec, sample_rel, 6):.3f}")
    print(f"NDCG@6:      {ndcg_at_k(sample_rec, sample_rel, 6):.3f}")
