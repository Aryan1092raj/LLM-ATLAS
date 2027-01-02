import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from measurements import match_ids, parse_bedrock, parse_energy, parse_fx, update_history


def model(model_id, name="", day="2027-01-01", price=(1, 2), **row):
    return {"id": model_id, "name": name or model_id, "pricing": [
        {"provider": "openrouter", "fetched_at": day + "T00:00:00Z", "input_price_per_m": price[0], "output_price_per_m": price[1], **row}]}


class MeasurementsTest(unittest.TestCase):
    def test_history_keeps_only_changes(self):
        h = update_history({}, [model("a/x"), model("a/old", day="2026-07-30")])
        update_history(h, [model("a/x", day="2027-01-08")])
        update_history(h, [model("a/x", day="2027-01-15", price=(1, 3))])
        update_history(h, [model("a/x", day="2027-01-10", price=(9, 9))])
        update_history(h, [model("a/x", day="2027-01-20", price=(0, 0), delisted=True)])
        self.assertEqual(h, {"a/x": [["2027-01-01", 1, 2], ["2027-01-15", 1, 3]]})

    def test_a_second_run_on_one_day_replaces_the_first(self):
        h = update_history({}, [model("a/x")])
        update_history(h, [model("a/x", day="2027-01-02", price=(5, 5))])
        update_history(h, [model("a/x", day="2027-01-02")])
        self.assertEqual(h["a/x"], [["2027-01-01", 1, 2]])

    def test_names_that_fit_two_models_are_left_out(self):
        models = [model("m/Llama-3.2-1B"), model("m/Llama-3.2-1B-Instruct"), model("m/llama-3.1-8b-instruct")]
        self.assertEqual(match_ids(["Llama 3.2 1B", "Llama 3.1 8B", "Llama 31 8B"], models), {"Llama 3.1 8B": "m/llama-3.1-8b-instruct"})

    def test_bedrock_uses_the_standard_price_per_million(self):
        def sku(side, usage, usd):
            return ({"attributes": {"inferenceType": f"{side} tokens", "model": "GLM 5", "usagetype": usage}},
                    {"t": {"priceDimensions": {"d": {"unit": "1K tokens", "pricePerUnit": {"USD": usd}}}}})
        skus = {"1": sku("Input", "glm5-input", "0.001"), "2": sku("Output", "glm5-output", "0.0032"), "3": sku("Input", "glm5-input-batch", "0.0005")}
        offer = {"products": {k: v[0] for k, v in skus.items()}, "terms": {"OnDemand": {k: v[1] for k, v in skus.items()}}}
        found = parse_bedrock(offer, [model("z-ai/glm-5")])
        self.assertEqual(found, {"z-ai/glm-5": {"name": "GLM 5", "input_price_per_m": 1.0, "output_price_per_m": 3.2}})

    def test_energy_skips_runs_that_are_too_slow(self):
        def run(joules, gap, gpu="B200"):
            return {"model_id": "q/Qwen3-14B-FP8", "gpu_model": gpu, "median_itl_ms": gap, "energy_per_token_joules": joules,
                    "num_gpus": 1, "max_num_seqs": 8, "weight_precision": "fp8"}
        found = parse_energy({"configurations": [run(0.5, 10), run(0.3, 40), run(0.1, 90), run(0.2, 20, "H100")]}, [model("qwen/qwen3-14b")])
        self.assertEqual(found["qwen/qwen3-14b"]["joules_per_token"], 0.3)

    def test_fx_rejects_an_implausible_rate(self):
        reply = {"base": "USD", "date": "2026-12-31", "rates": {"INR": 93.53}}
        self.assertEqual(parse_fx(reply)["usd_inr"], 93.53)
        with self.assertRaises(ValueError):
            parse_fx({**reply, "rates": {"INR": 0.0107}})


if __name__ == "__main__":
    unittest.main()
