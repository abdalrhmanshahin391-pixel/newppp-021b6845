import torch

BASE = "hexgrad/Kokoro-82M"


def load_strictly(model, path):
    """KModel quietly skips weights whose names it does not know, and then speaks pure noise.
    Match the two known ways of naming the same weights, and stop if anything is left over."""
    for part, state in torch.load(path, map_location="cpu", weights_only=True).items():
        module = getattr(model, part)
        wanted = module.state_dict()
        fixed = {}
        for key, value in state.items():
            key = key.removeprefix("module.")
            if key not in wanted:
                key = key.replace("parametrizations.weight.original0", "weight_g").replace(
                    "parametrizations.weight.original1", "weight_v"
                )
            fixed[key] = value
        missing, extra = sorted(set(wanted) - set(fixed)), sorted(set(fixed) - set(wanted))
        # These normalisation layers were trained without a scale and shift, so 1 and 0 are right.
        unexplained = [k for k in missing if not k.endswith((".norm.weight", ".norm.bias"))]
        print(part, len(fixed), "weights,", len(missing), "missing, unexplained", unexplained, "extra", extra, flush=True)
        if unexplained or extra:
            raise SystemExit("The weights do not match the model")
        for key in missing:
            assert torch.all(wanted[key] == (1 if key.endswith("weight") else 0))
        module.load_state_dict(fixed, strict=False)
