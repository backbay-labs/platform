from __future__ import annotations

from pathlib import Path
from typing import Any, Callable

import torch
from torch.utils.data import Dataset

from cyntra.playtest.temporal_dataset import TemporalZipTransitionDataset


class PointWorldTemporalZipDataset(Dataset):
    """PyTorch wrapper for temporal_dataset.zip artifacts."""

    def __init__(
        self,
        dataset_root: str | Path,
        *,
        load_depth: bool = True,
        normalize_rgb: bool = True,
        transform: Callable[[dict[str, Any]], dict[str, Any]] | None = None,
    ) -> None:
        self._dataset = TemporalZipTransitionDataset.from_dataset_root(
            Path(dataset_root), load_depth=load_depth
        )
        self._normalize_rgb = normalize_rgb
        self._transform = transform

    def __len__(self) -> int:
        return len(self._dataset)

    def __getitem__(self, idx: int) -> dict[str, Any]:
        sample = dict(self._dataset[idx])

        rgb = torch.from_numpy(sample["rgb_t"]).float()
        if rgb.ndim == 3:
            rgb = rgb.permute(2, 0, 1)
        if self._normalize_rgb:
            rgb = rgb / 255.0
        sample["rgb_t"] = rgb

        depth = sample.get("depth_t")
        if depth is not None:
            depth_t = torch.from_numpy(depth).float()
            if depth_t.ndim == 2:
                depth_t = depth_t.unsqueeze(0)
            sample["depth_t"] = depth_t

        sample["pose_t"] = torch.from_numpy(sample["pose_t"]).float()
        sample["pose_tp1"] = torch.from_numpy(sample["pose_tp1"]).float()

        intrinsics = sample.get("intrinsics")
        if hasattr(intrinsics, "to_matrix"):
            sample["intrinsics_matrix"] = torch.from_numpy(intrinsics.to_matrix()).float()
            sample["intrinsics"] = {
                "fx": float(intrinsics.fx),
                "fy": float(intrinsics.fy),
                "cx": float(intrinsics.cx),
                "cy": float(intrinsics.cy),
                "width": int(intrinsics.width),
                "height": int(intrinsics.height),
            }

        if self._transform is not None:
            sample = self._transform(sample)

        return sample
