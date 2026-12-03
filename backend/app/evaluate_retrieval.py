
from app.services.retrieval_evaluator import evaluate_retrieval

if __name__ == "__main__":
    for k in [1, 2, 3, 4]:
        results = evaluate_retrieval(k=k)

        print(f"\n{'=' * 50}")
        print(f"RETRIEVAL EVALUATION: K={k}")
        print(f"{'=' * 50}")

        print(
            f"Average Precision@{k}: "
            f"{results['average_precision_at_k']:.4f}"
        )

        print(
            f"Average Recall@{k}: "
            f"{results['average_recall_at_k']:.4f}"
        )