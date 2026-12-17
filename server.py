"""MCViser Backend: Live MCSim 1v1 Sword PvP simulation + checkpoint auto-loader + SSE stream.

Zero external web dependencies (pure Python stdlib ThreadingHTTPServer + Server-Sent Events).
Runs 1v1 policy inference on CPU (<0.4 ms/tick) so it never slows down concurrent GPU training!
"""
from __future__ import annotations

import argparse
import ctypes
import json
import math
import mimetypes
import os
import queue
import re
import sys
import threading
import time
import zipfile
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

import numpy as np

ROOT = Path(__file__).resolve().parent
MCGYM_ROOT = ROOT.parent
MCSIM_PY = MCGYM_ROOT / "MCSim" / "python"
PPO_ROOT = MCGYM_ROOT / "MCGym-PPO"
for p in (MCSIM_PY, PPO_ROOT):
    if p.exists() and str(p) not in sys.path:
        sys.path.insert(0, str(p))

from mcsim import (
    DONE_RUNNING,
    DONE_TERMINATED,
    FLAG_BLOCKED_IFRAMES,
    FLAG_DIED,
    FLAG_KILLED_OPPONENT,
    FLAG_LANDED_HIT,
    FLAG_SWUNG,
    FLAG_WAS_CRIT,
    FLAG_WAS_SPRINT_KB,
    MCSim,
    SimConfig,
)
from mcsim.scripted_bots import (
    scripted_axe_policy,
    scripted_diapot_policy,
    scripted_mace_policy,
    scripted_wtap_policy,
)

try:
    import torch
    from mcgym_ppo.actions import AXIS_VALS, PITCH_BINS_DEG, SWORD_NVEC, YAW_BINS_DEG
    from mcgym_ppo.config import ModelConfig
    from mcgym_ppo.distributions import FactorizedCategorical
    from mcgym_ppo.model import SwordActorCritic

    HAS_TORCH = True
except Exception as exc:
    HAS_TORCH = False
    print(f"[MCViser] PyTorch/MCGym-PPO unavailable ({exc}); running with scripted bots only.")


def decode_action_numpy(act_idx: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """Decode factorized int16 [1, 8/10/11] -> (disc int8[1, 9], aim float32[1, 2])."""
    a = act_idx.astype(np.int64)
    disc = np.zeros((1, 9), dtype=np.int8)
    aim = np.zeros((1, 2), dtype=np.float32)
    axis = np.array(AXIS_VALS, dtype=np.int8)
    yaw_lut = np.array(YAW_BINS_DEG, dtype=np.float32)
    pitch_lut = np.array(PITCH_BINS_DEG, dtype=np.float32)

    disc[0, 0] = axis[a[0, 0]]
    disc[0, 1] = axis[a[0, 1]]
    disc[0, 2] = a[0, 2]
    disc[0, 3] = a[0, 3]
    disc[0, 4] = a[0, 4]
    disc[0, 5] = a[0, 5]
    if a.shape[1] >= 10:
        disc[0, 6] = a[0, 8]
        disc[0, 7] = a[0, 9]
    else:
        disc[0, 6] = 0
        disc[0, 7] = 0
    disc[0, 8] = a[0, 10] if a.shape[1] >= 11 else 0
    aim[0, 0] = yaw_lut[a[0, 6]]
    aim[0, 1] = pitch_lut[a[0, 7]]
    return disc, aim


class PolicyAgent:
    """CPU-side SwordActorCritic policy wrapper with hot-reload for live training checkpoints."""

    def __init__(self) -> None:
        self.model: Optional[Any] = None
        self.loaded_path: str = ""
        self.loaded_mtime: float = 0.0
        self.label: str = "Random"

    def load(self, ckpt_path: Path) -> bool:
        if not HAS_TORCH or not ckpt_path.exists():
            return False
        mtime = ckpt_path.stat().st_mtime
        if str(ckpt_path) == self.loaded_path and mtime == self.loaded_mtime:
            return True
        try:
            ckpt = torch.load(ckpt_path, map_location="cpu", weights_only=False)
            mcfg_dict = dict(ckpt["config"]["model"])
            mcfg_dict["amp"] = "none"
            mcfg_dict.setdefault("kit", ckpt["config"].get("env", {}).get("kit", "sword"))
            if str(mcfg_dict["kit"]).lower() not in ("sword", "axe", "diapot", "mace", "stun_showcase") or int(mcfg_dict.get("obs_dim", 0)) > 128:
                return False
            mcfg = ModelConfig(**mcfg_dict)
            model = SwordActorCritic(mcfg).cpu().float().eval()
            model.load_state_dict(ckpt["model"])
            self.model = model
            self.loaded_path = str(ckpt_path)
            self.loaded_mtime = mtime
            it = ckpt.get("iteration", "?")
            steps = ckpt.get("total_agent_steps", 0)
            self.label = f"{ckpt_path.stem} (it {it}, {steps/1e6:.1f}M)"
            print(f"[MCViser] Loaded checkpoint ({mcfg.kit}): {self.label}")
            return True
        except Exception as exc:
            print(f"[MCViser] Skipping checkpoint load ({ckpt_path.name}): {exc}")
            return False

    def act(self, obs_1: np.ndarray, deterministic: bool = False) -> Tuple[np.ndarray, np.ndarray]:
        if self.model is None or not HAS_TORCH or self.model.obs_dim > obs_1.shape[0]:
            return scripted_wtap_policy(obs_1.reshape(1, 1, -1))
        with torch.no_grad():
            x = torch.from_numpy(obs_1[: self.model.obs_dim].astype(np.float32)).unsqueeze(0)
            logits = self.model.actor_logits(x)
            dist = FactorizedCategorical(logits, self.model.nvec)
            idx = (dist.mode() if deterministic else dist.sample()).numpy()
        return decode_action_numpy(idx)


class ViserEngine:
    """Runs a live 1v1 MCSim arena at configurable playback speed and broadcasts SSE frames."""

    def __init__(self, runs_dir: Path) -> None:
        self.runs_dir = runs_dir
        self.lock = threading.Lock()
        self.clients: List[queue.Queue] = []

        self.kit = "sword"  # "sword" | "axe" | "diapot"
        self.cfg = self._make_kit_config(self.kit)
        self.sim = MCSim(num_envs=1, config=self.cfg, device_id=0)
        self.obs = self.sim.reset_numpy()  # [1, 2, 76]

        # Control state
        self.p0_mode = "latest"     # "latest" | "scripted" | "<path>"
        self.p1_mode = "scripted"   # "latest" | "scripted" | "<path>"
        self.speed = 1.0            # 1.0 = 20 TPS realtime
        self.paused = False
        self.step_budget = 0
        self.deterministic = False

        self.wins = [0, 0]
        self.agent0 = PolicyAgent()
        self.agent1 = PolicyAgent()
        self.last_ckpt_scan = 0.0
        self.available_ckpts: List[Dict[str, Any]] = []
        self.latest_train_metrics: Dict[str, Any] = {}

        self._running = True
        self._thread = threading.Thread(target=self._loop, daemon=True)
        self._thread.start()

    @staticmethod
    def _detect_run_kit(ckpt_path: Path) -> str:
        # Fast O(1) lookup via sibling run config.json (avoids ever calling torch.load during scans!)
        cfg_file = ckpt_path.parent.parent / "config.json"
        if cfg_file.exists():
            try:
                data = json.loads(cfg_file.read_text(encoding="utf-8"))
                return str(data.get("env", {}).get("kit", data.get("model", {}).get("kit", "sword"))).lower()
            except Exception:
                pass
        run_name = ckpt_path.parent.parent.name.lower()
        if any(k in run_name for k in ("ssg", "speedrun", "world", "survival", "dragon")):
            return "world"
        if "stun" in run_name or "showcase" in run_name:
            return "stun_showcase"
        if "mace" in run_name:
            return "mace"
        if "diapot" in run_name:
            return "diapot"
        if "axe" in run_name:
            return "axe"
        return "sword"

    def scan_checkpoints(self) -> None:
        now = time.time()
        if now - self.last_ckpt_scan < 3.0:
            return
        self.last_ckpt_scan = now
        ckpts: List[Tuple[float, Path]] = []
        if self.runs_dir.exists():
            for p in self.runs_dir.rglob("*.pt"):
                try:
                    ckpts.append((p.stat().st_mtime, p))
                except OSError:
                    pass
        ckpts.sort(key=lambda t: t[0], reverse=True)
        pvp_kits = {"sword", "axe", "diapot", "mace", "stun_showcase"}
        self.available_ckpts = []
        for m, p in ckpts:
            k = self._detect_run_kit(p)
            if k not in pvp_kits:
                continue
            self.available_ckpts.append({
                "path": str(p),
                "name": f"{p.parent.parent.name}/{p.name}",
                "kit": k,
                "mtime": m,
            })
            if len(self.available_ckpts) >= 40:
                break

        # Read latest metrics.jsonl tail efficiently without loading entire huge file
        metrics_files = sorted(
            self.runs_dir.rglob("metrics.jsonl") if self.runs_dir.exists() else [],
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
        if metrics_files:
            try:
                with metrics_files[0].open("rb") as f:
                    f.seek(0, os.SEEK_END)
                    sz = f.tell()
                    f.seek(max(0, sz - 4096))
                    tail = f.read().decode("utf-8", errors="ignore").strip().splitlines()
                if tail:
                    self.latest_train_metrics = json.loads(tail[-1])
            except Exception:
                pass

    @staticmethod
    def _make_kit_config(kit: str) -> SimConfig:
        k = kit.lower()
        if k == "axe":
            cfg = SimConfig.default_axe()
            cfg.max_ticks = 2400
            cfg.spawn_distance_min = 6.0
            cfg.spawn_distance_max = 10.0
        elif k == "diapot":
            cfg = SimConfig.default_diapot()
            cfg.max_ticks = 3600
            cfg.spawn_distance_min = 6.0
            cfg.spawn_distance_max = 10.0
        elif k == "mace":
            cfg = SimConfig.default_mace()
            cfg.max_ticks = 3600
            cfg.spawn_distance_min = 10.0
            cfg.spawn_distance_max = 16.0
            cfg.auto_reset = 1
            cfg.seed = 2026
            return cfg
        elif k == "stun_showcase":
            cfg = SimConfig.default_stun_showcase()
            cfg.max_ticks = 3600
            cfg.auto_reset = 1
            cfg.seed = 2026
            return cfg
        else:
            cfg = SimConfig.default_sword()
            cfg.max_ticks = 1200
            cfg.spawn_distance_min = 5.0
            cfg.spawn_distance_max = 8.0
        cfg.auto_reset = 1
        cfg.seed = 2026
        return cfg

    def _switch_kit(self, kit: str) -> None:
        k = kit.lower()
        if k not in ("sword", "axe", "diapot", "mace", "stun_showcase") or k == self.kit:
            return
        self.kit = k
        self.sim.close()
        self.cfg = self._make_kit_config(self.kit)
        self.sim = MCSim(num_envs=1, config=self.cfg, device_id=0)
        self.obs = self.sim.reset_numpy()
        self.wins = [0, 0]

    def _scripted_label(self) -> str:
        return {
            "sword": "Scripted W-Tapper",
            "axe": "Scripted Axe Bot",
            "diapot": "Scripted DiaPot Bot",
            "mace": "Scripted ElyMace Bot",
            "stun_showcase": "Static Shield Dummy",
        }[self.kit]

    def _resolve_agent(self, mode: str, agent: PolicyAgent) -> Tuple[str, Optional[PolicyAgent]]:
        if mode == "scripted":
            return self._scripted_label(), None
        if mode == "latest":
            # Filter using pre-cached kit tag — zero repeated torch.load()!
            for item in self.available_ckpts:
                if item.get("kit", "sword") != self.kit:
                    continue
                if agent.load(Path(item["path"])):
                    return agent.label, agent
                break
            return f"{self._scripted_label()} (no {self.kit} ckpt)", None
        path = Path(mode)
        if agent.load(path):
            return agent.label, agent
        return self._scripted_label(), None

    def _serialize_player(self, st: Any, obs_vec: np.ndarray, dmg_dealt: float, dmg_taken: float, flags: int) -> Dict[str, Any]:
        return {
            "x": round(float(st.x), 4),
            "y": round(float(st.y), 4),
            "z": round(float(st.z), 4),
            "vx": round(float(st.vx), 4),
            "vy": round(float(st.vy), 4),
            "vz": round(float(st.vz), 4),
            "yaw": round(float(st.yaw), 2),
            "pitch": round(float(st.pitch), 2),
            "hp": round(float(st.health), 2),
            "food": int(st.food_level),
            "sat": round(float(st.saturation), 2),
            "cd": round(float(obs_vec[13]), 3),
            "hurt": int(st.hurt_time),
            "iframes": max(0, int(st.damage_cooldown) - 10),
            "ground": bool(st.on_ground),
            "sprint": bool(st.is_sprinting),
            "crouch": bool(st.is_crouching),
            "slot": int(st.selected_slot),
            "use_kind": int(st.use_kind),
            "use_ticks": int(st.use_ticks),
            "blocking": bool(st.use_kind == 1 and st.use_ticks >= 5 and st.shield_cooldown == 0),
            "shield_cd": int(st.shield_cooldown),
            "xbow": bool(st.crossbow_loaded),
            "arrows": int(st.arrows),
            "heal_pots": int(st.heal_pots),
            "speed_pots": int(st.speed_pots),
            "str_pots": int(st.strength_pots),
            "food_items": int(st.food_items),
            "speed_ticks": int(st.speed_ticks),
            "str_ticks": int(st.strength_ticks),
            "absorption": round(float(st.absorption), 2),
            "regen_ticks": int(st.regen_ticks),
            "wind_charges": int(st.wind_charges),
            "pearls": int(st.pearls),
            "totems": int(st.totems),
            "gliding": bool(st.is_gliding),
            "elytra": bool(st.wearing_elytra),
            "offhand": int(st.offhand_slot),
            "fw": int(st.firework_ticks),
            "dealt": round(float(dmg_dealt), 3),
            "taken": round(float(dmg_taken), 3),
            "flags": int(flags),
        }

    def _step_once(self) -> Dict[str, Any]:
        self.scan_checkpoints()
        lbl0, ag0 = self._resolve_agent(self.p0_mode, self.agent0)
        lbl1, ag1 = self._resolve_agent(self.p1_mode, self.agent1)

        disc = np.zeros((1, 2, 9), dtype=np.int8)
        aim = np.zeros((1, 2, 2), dtype=np.float32)

        if self.kit == "axe":
            s_disc, s_aim = scripted_axe_policy(self.obs)
        elif self.kit == "diapot":
            s_disc, s_aim = scripted_diapot_policy(self.obs)
        elif self.kit in ("mace", "stun_showcase"):
            s_disc, s_aim = scripted_mace_policy(self.obs)
            if self.kit == "stun_showcase":
                lbl1 = "Static Shield Dummy (0.5s)"
        else:
            s_disc, s_aim = scripted_wtap_policy(self.obs)

        if ag0 is None:
            disc[0, 0] = s_disc[0, 0]
            aim[0, 0] = s_aim[0, 0]
        else:
            d0, a0 = ag0.act(self.obs[0, 0], deterministic=self.deterministic)
            disc[0, 0] = d0[0]
            aim[0, 0] = a0[0]

        if ag1 is None:
            disc[0, 1] = s_disc[0, 1]
            aim[0, 1] = s_aim[0, 1]
        else:
            d1, a1 = ag1.act(self.obs[0, 1], deterministic=self.deterministic)
            disc[0, 1] = d1[0]
            aim[0, 1] = a1[0]

        out = self.sim.step_numpy(disc, aim)
        self.obs = out.obs

        f0 = int(out.hit_flags[0, 0])
        f1 = int(out.hit_flags[0, 1])
        if f0 & FLAG_KILLED_OPPONENT:
            self.wins[0] += 1
        if f1 & FLAG_KILLED_OPPONENT:
            self.wins[1] += 1

        states, ticks = self.sim.get_states()
        proj_list = []
        if self.kit != "sword":
            projs_raw = self.sim.get_projectiles()
            for pr in projs_raw:
                if int(pr.kind) != 0:
                    proj_list.append({
                        "x": round(float(pr.x), 3),
                        "y": round(float(pr.y), 3),
                        "z": round(float(pr.z), 3),
                        "vx": round(float(pr.vx), 3),
                        "vy": round(float(pr.vy), 3),
                        "vz": round(float(pr.vz), 3),
                        "owner": int(pr.owner),
                        "kind": int(pr.kind),
                        "crit": bool(pr.is_crit),
                    })

        return {
            "kit": self.kit,
            "tick": int(ticks[0]),
            "done": int(out.dones[0]),
            "wins": [self.wins[0], self.wins[1]],
            "labels": [lbl0, lbl1],
            "arena": [self.cfg.arena_half_x, self.cfg.arena_half_z, self.cfg.arena_height],
            "p": [
                self._serialize_player(states[0], self.obs[0, 0], out.damage_dealt[0, 0], out.damage_taken[0, 0], f0),
                self._serialize_player(states[1], self.obs[0, 1], out.damage_dealt[0, 1], out.damage_taken[0, 1], f1),
            ],
            "proj": proj_list,
            "train": self.latest_train_metrics,
        }

    def _broadcast(self, payload: Dict[str, Any]) -> None:
        msg = f"data: {json.dumps(payload, separators=(',', ':'))}\n\n".encode("utf-8")
        dead = []
        for q in list(self.clients):
            try:
                if q.full():
                    q.get_nowait()
                q.put_nowait(msg)
            except Exception:
                dead.append(q)
        for q in dead:
            if q in self.clients:
                self.clients.remove(q)

    def _loop(self) -> None:
        next_t = time.perf_counter()
        while self._running:
            with self.lock:
                should_step = (not self.paused) or (self.step_budget > 0)
                if self.step_budget > 0:
                    self.step_budget -= 1
                spd = max(0.1, min(8.0, float(self.speed)))

            if should_step:
                with self.lock:
                    frame = self._step_once()
                self._broadcast(frame)
                dt = (1.0 / 20.0) / spd
                next_t = max(time.perf_counter(), next_t + dt)
                sleep_s = next_t - time.perf_counter()
                if sleep_s > 0:
                    time.sleep(min(sleep_s, 0.25))
            else:
                time.sleep(0.05)
                next_t = time.perf_counter()

    def apply_control(self, body: Dict[str, Any]) -> Dict[str, Any]:
        with self.lock:
            if "kit" in body:
                self._switch_kit(str(body["kit"]))
            if "p0_mode" in body:
                self.p0_mode = str(body["p0_mode"])
            if "p1_mode" in body:
                self.p1_mode = str(body["p1_mode"])
            if "speed" in body:
                self.speed = max(0.25, min(4.0, float(body["speed"])))
            if "paused" in body:
                self.paused = bool(body["paused"])
            if "deterministic" in body:
                self.deterministic = bool(body["deterministic"])
            if body.get("step_once"):
                self.step_budget += 1
            if body.get("reset"):
                self.obs = self.sim.reset_numpy()
            if body.get("reset_score"):
                self.wins = [0, 0]
        return self.get_status()

    def get_status(self) -> Dict[str, Any]:
        self.scan_checkpoints()
        return {
            "kit": self.kit,
            "p0_mode": self.p0_mode,
            "p1_mode": self.p1_mode,
            "speed": self.speed,
            "paused": self.paused,
            "deterministic": self.deterministic,
            "wins": list(self.wins),
            "checkpoints": self.available_ckpts,
            "train": self.latest_train_metrics,
        }


# ============================================================================
# Read-Only Local Minecraft Asset Provider (Zero Disk Copies)
# ============================================================================
LOCAL_TEX_CANDIDATES: Dict[str, List[str]] = {
    "blocks/stone_bricks.png":       ["assets/minecraft/textures/block/stone_bricks.png", "assets/minecraft/textures/blocks/stonebrick.png"],
    "blocks/chiseled_stone.png":     ["assets/minecraft/textures/block/chiseled_stone_bricks.png", "assets/minecraft/textures/blocks/stonebrick_carved.png"],
    "blocks/polished_stone.png":     ["assets/minecraft/textures/block/polished_andesite.png", "assets/minecraft/textures/block/smooth_stone.png"],
    "blocks/deepslate_tiles.png":    ["assets/minecraft/textures/block/deepslate_tiles.png", "assets/minecraft/textures/block/obsidian.png"],
    "blocks/polished_deepslate.png": ["assets/minecraft/textures/block/polished_deepslate.png", "assets/minecraft/textures/block/deepslate_bricks.png"],
    "blocks/quartz_tile.png":        ["assets/minecraft/textures/block/quartz_block_top.png"],
    "blocks/quartz_pillar.png":      ["assets/minecraft/textures/block/quartz_pillar.png", "assets/minecraft/textures/block/quartz_block_side.png"],
    "blocks/wood_planks.png":        ["assets/minecraft/textures/block/oak_planks.png", "assets/minecraft/textures/blocks/planks_oak.png"],
    "blocks/meadow_turf.png":        ["assets/minecraft/textures/block/moss_block.png", "assets/minecraft/textures/block/grass_block_top.png"],
    "blocks/arena_glass.png":        ["assets/minecraft/textures/block/glass.png"],
    "blocks/sea_lantern.png":        ["assets/minecraft/textures/block/sea_lantern.png", "assets/minecraft/textures/blocks/sea_lantern.png"],
    "blocks/glowstone.png":          ["assets/minecraft/textures/block/glowstone.png", "assets/minecraft/textures/blocks/glowstone.png"],
    "blocks/spruce_log.png":         ["assets/minecraft/textures/block/spruce_log.png", "assets/minecraft/textures/blocks/log_spruce.png"],
    "blocks/gold_block.png":         ["assets/minecraft/textures/block/gold_block.png", "assets/minecraft/textures/blocks/gold_block.png"],
    "blocks/obsidian.png":           ["assets/minecraft/textures/block/obsidian.png", "assets/minecraft/textures/blocks/obsidian.png"],
    "blocks/dark_prismarine.png":    ["assets/minecraft/textures/block/dark_prismarine.png", "assets/minecraft/textures/blocks/prismarine_dark.png"],
    "blocks/blackstone.png":         ["assets/minecraft/textures/block/polished_blackstone_bricks.png", "assets/minecraft/textures/block/blackstone.png"],
    "blocks/oak_leaves.png":         ["assets/minecraft/textures/block/oak_leaves.png", "assets/minecraft/textures/blocks/leaves_oak.png"],
    "skins/fighter_cobalt.png":      ["assets/minecraft/textures/entity/player/wide/steve.png", "assets/minecraft/textures/entity/steve.png"],
    "skins/fighter_crimson.png":     ["assets/minecraft/textures/entity/player/wide/alex.png", "assets/minecraft/textures/entity/alex.png"],
    "skins/fighter_classic.png":     ["assets/minecraft/textures/entity/player/wide/steve.png", "assets/minecraft/textures/entity/steve.png"],
    "items/crystal_sword.png":       ["assets/minecraft/textures/item/diamond_sword.png", "assets/minecraft/textures/items/diamond_sword.png"],
    "items/crystal_axe.png":         ["assets/minecraft/textures/item/diamond_axe.png", "assets/minecraft/textures/items/diamond_axe.png"],
    "items/netherite_sword.png":     ["assets/minecraft/textures/item/netherite_sword.png"],
    "items/netherite_axe.png":       ["assets/minecraft/textures/item/netherite_axe.png"],
    "items/mace.png":                ["assets/minecraft/textures/item/mace.png"],
    "items/wind_charge.png":         ["assets/minecraft/textures/item/wind_charge.png"],
    "items/firework_rocket.png":     ["assets/minecraft/textures/item/firework_rocket.png"],
    "items/ender_pearl.png":         ["assets/minecraft/textures/item/ender_pearl.png"],
    "items/golden_apple.png":        ["assets/minecraft/textures/item/golden_apple.png"],
    "items/totem.png":               ["assets/minecraft/textures/item/totem_of_undying.png"],
    "items/elytra_item.png":         ["assets/minecraft/textures/item/elytra.png"],
    "items/netherite_chestplate.png":["assets/minecraft/textures/item/netherite_chestplate.png"],
    "items/shield_front.png":        ["assets/minecraft/textures/entity/shield/shield_base_nopattern.png", "assets/minecraft/textures/entity/shield_base_nopattern.png"],
    "entity/elytra.png":             ["assets/minecraft/textures/entity/equipment/wings/elytra.png", "assets/minecraft/textures/entity/elytra.png"],
    "items/wooden_bow.png":          ["assets/minecraft/textures/item/bow.png", "assets/minecraft/textures/items/bow_standby.png"],
    "items/crossbow.png":            ["assets/minecraft/textures/item/crossbow_standby.png", "assets/minecraft/textures/item/crossbow_arrow.png"],
    "items/splash_potion.png":       ["assets/minecraft/textures/item/splash_potion.png", "assets/minecraft/textures/items/potion_bottle_splash.png"],
    "items/golden_carrot.png":       ["assets/minecraft/textures/item/golden_carrot.png", "assets/minecraft/textures/items/carrot_golden.png"],
    "armor/crystal_armor.png":       ["assets/minecraft/textures/entity/equipment/humanoid/diamond.png", "assets/minecraft/textures/models/armor/diamond_layer_1.png"],
    "armor/crystal_leggings.png":    ["assets/minecraft/textures/entity/equipment/humanoid_leggings/diamond.png", "assets/minecraft/textures/models/armor/diamond_layer_2.png"],
    "armor/netherite_armor.png":     ["assets/minecraft/textures/entity/equipment/humanoid/netherite.png", "assets/minecraft/textures/models/armor/netherite_layer_1.png"],
    "armor/netherite_leggings.png":  ["assets/minecraft/textures/entity/equipment/humanoid_leggings/netherite.png", "assets/minecraft/textures/models/armor/netherite_layer_2.png"],
    "hud/heart_full.png":            ["assets/minecraft/textures/gui/sprites/hud/heart/full.png"],
    "hud/heart_half.png":            ["assets/minecraft/textures/gui/sprites/hud/heart/half.png"],
    "hud/heart_empty.png":           ["assets/minecraft/textures/gui/sprites/hud/heart/container.png"],
    "particles/crit_star.png":       ["assets/minecraft/textures/particle/critical_hit.png"],
}

LOCAL_SOUND_PREFIXES: Dict[str, List[str]] = {
    "crit":      ["minecraft/sounds/entity/player/attack/crit"],
    "knockback": ["minecraft/sounds/entity/player/attack/knockback"],
    "strong":    ["minecraft/sounds/entity/player/attack/strong"],
    "weak":      ["minecraft/sounds/entity/player/attack/weak"],
    "nodamage":  ["minecraft/sounds/entity/player/attack/nodamage"],
    "sweep":     ["minecraft/sounds/entity/player/attack/sweep"],
    "hurt":      ["minecraft/sounds/damage/hit"],
    "step":         ["minecraft/sounds/step/stone"],
    "kill":         ["minecraft/sounds/random/levelup"],
    "shield_block": ["minecraft/sounds/item/shield/block"],
    "shield_break": ["minecraft/sounds/item/shield/break"],
    "bow":          ["minecraft/sounds/random/bow", "minecraft/sounds/item/crossbow/shoot"],
    "potion":       ["minecraft/sounds/random/glass"],
    "mace_smash":   ["minecraft/sounds/item/mace/smash_ground_heavy", "minecraft/sounds/item/mace/smash_ground", "minecraft/sounds/item/mace/smash_air"],
    "wind_charge":  ["minecraft/sounds/entity/wind_charge/wind_burst"],
    "firework":     ["minecraft/sounds/fireworks/launch"],
    "totem":        ["minecraft/sounds/item/totem/use_totem"],
}


class LocalMinecraftAssets:
    """Scans standard local Minecraft launcher directories and streams assets read-only from RAM."""

    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.jar_path: Optional[Path] = None
        self.tex_entries: Dict[str, str] = {}
        self.tex_bytes: Dict[str, bytes] = {}
        self.sound_hashes: Dict[str, List[str]] = {}
        self.hash_to_path: Dict[str, Path] = {}
        self.version_label: str = ""
        self.launcher_label: str = ""
        self.scan_nonce: int = 0

    @staticmethod
    def _candidate_roots() -> List[Tuple[str, Path]]:
        roots: List[Tuple[str, Path]] = []
        home = Path.home()
        appdata = Path(os.environ["APPDATA"]) if "APPDATA" in os.environ else None
        localappdata = Path(os.environ["LOCALAPPDATA"]) if "LOCALAPPDATA" in os.environ else None

        if appdata:
            roots.extend([
                ("Minecraft", appdata / ".minecraft"),
                ("PrismLauncher", appdata / "PrismLauncher"),
                ("Modrinth", appdata / "ModrinthApp" / "meta"),
                ("MultiMC", appdata / "MultiMC"),
                ("ATLauncher", appdata / "ATLauncher"),
                ("CurseForge", appdata / "curseforge" / "minecraft" / "Install"),
            ])
        if localappdata:
            roots.append(("Modrinth", localappdata / "ModrinthApp" / "meta"))
        # Linux / macOS standard locations
        roots.extend([
            ("Minecraft", home / ".minecraft"),
            ("Minecraft", home / "Library" / "Application Support" / "minecraft"),
            ("PrismLauncher", home / ".local" / "share" / "PrismLauncher"),
            ("PrismLauncher", home / "Library" / "Application Support" / "PrismLauncher"),
            ("MultiMC", home / ".local" / "share" / "multimc"),
            ("Modrinth", home / ".config" / "ModrinthApp" / "meta"),
        ])
        seen: set[str] = set()
        out: List[Tuple[str, Path]] = []
        for label, p in roots:
            if p.exists() and str(p) not in seen:
                seen.add(str(p))
                out.append((label, p))
        return out

    @staticmethod
    def _is_valid_client_jar(jar: Path) -> bool:
        name = jar.name.lower()
        if any(skip in name for skip in ("sources", "javadoc", "server", "natives")):
            return False
        try:
            with zipfile.ZipFile(jar, "r") as zf:
                names = set(zf.namelist())
                return (
                    "assets/minecraft/textures/item/diamond_sword.png" in names
                    or "assets/minecraft/textures/items/diamond_sword.png" in names
                )
        except Exception:
            return False

    def scan(self) -> Dict[str, Any]:
        candidates_jars: List[Tuple[float, str, Path, Path]] = []
        candidates_assets: List[Tuple[float, Path, Path]] = []

        for label, root in self._candidate_roots():
            # Search known client JAR locations without walking huge instance save worlds
            jar_globs = [
                root / "versions",
                root / "libraries" / "com" / "mojang" / "minecraft",
                root / "versions" / "versions",
            ]
            for base in jar_globs:
                if not base.exists():
                    continue
                for jar in base.rglob("*.jar"):
                    try:
                        if jar.stat().st_size < 5_000_000:
                            continue
                        candidates_jars.append((jar.stat().st_mtime, label, root, jar))
                    except OSError:
                        pass

            # Search assets/indexes/*.json + assets/objects
            assets_dir = root / "assets"
            idx_dir = assets_dir / "indexes"
            obj_dir = assets_dir / "objects"
            if idx_dir.exists() and obj_dir.exists():
                for idx_file in idx_dir.glob("*.json"):
                    try:
                        candidates_assets.append((idx_file.stat().st_mtime, idx_file, obj_dir))
                    except OSError:
                        pass

        candidates_jars.sort(key=lambda x: x[0], reverse=True)
        chosen_jar: Optional[Path] = None
        chosen_launcher = ""
        for _, label, _, jar in candidates_jars:
            if self._is_valid_client_jar(jar):
                chosen_jar = jar
                chosen_launcher = label
                break

        if chosen_jar is None:
            return {
                "found": False,
                "error": "No local Minecraft Java client installation found in standard launcher directories.",
            }

        # Extract version string from jar filename or parent folder
        m = re.search(r"(\d+\.\d+(?:\.\d+)?)", chosen_jar.stem) or re.search(r"(\d+\.\d+(?:\.\d+)?)", chosen_jar.parent.name)
        version = m.group(1) if m else chosen_jar.stem

        tex_entries: Dict[str, str] = {}
        tex_bytes: Dict[str, bytes] = {}
        with zipfile.ZipFile(chosen_jar, "r") as zf:
            names = set(zf.namelist())
            for slot, paths in LOCAL_TEX_CANDIDATES.items():
                for cand in paths:
                    if cand in names:
                        tex_entries[slot] = cand
                        try:
                            tex_bytes[slot] = zf.read(cand)
                        except Exception:
                            pass
                        break

        # Find newest asset index that contains combat sounds on disk
        sound_hashes: Dict[str, List[str]] = {}
        hash_to_path: Dict[str, Path] = {}
        candidates_assets.sort(key=lambda x: x[0], reverse=True)
        for _, idx_file, obj_dir in candidates_assets:
            try:
                data = json.loads(idx_file.read_text(encoding="utf-8"))
                objects = data.get("objects", {})
            except Exception:
                continue
            tmp_hashes: Dict[str, List[str]] = {}
            tmp_map: Dict[str, Path] = {}
            for key, meta in objects.items():
                if not key.endswith(".ogg"):
                    continue
                h = meta.get("hash", "")
                if len(h) < 4:
                    continue
                for cat, prefixes in LOCAL_SOUND_PREFIXES.items():
                    if any(key.startswith(pref) for pref in prefixes):
                        obj_path = obj_dir / h[:2] / h
                        if obj_path.is_file():
                            tmp_hashes.setdefault(cat, []).append(h)
                            tmp_map[h] = obj_path
                        break
            if len(tmp_map) >= 6:
                sound_hashes = tmp_hashes
                hash_to_path = tmp_map
                break

        with self.lock:
            self.jar_path = chosen_jar
            self.tex_entries = tex_entries
            self.tex_bytes = tex_bytes
            self.sound_hashes = sound_hashes
            self.hash_to_path = hash_to_path
            self.version_label = version
            self.launcher_label = chosen_launcher
            self.scan_nonce += 1
            nonce = self.scan_nonce

        return {
            "found": True,
            "version": version,
            "launcher": chosen_launcher,
            "texCount": len(tex_entries),
            "sndCount": len(hash_to_path),
            "textures": {slot: f"/api/local-mc/tex/{slot}?v={nonce}" for slot in tex_entries},
            "sounds": {cat: [f"/api/local-mc/snd/{h}" for h in hs] for cat, hs in sound_hashes.items()},
        }

    def read_texture(self, slot: str) -> Optional[bytes]:
        with self.lock:
            cached = self.tex_bytes.get(slot)
            if cached is not None:
                return cached
            jar = self.jar_path
            entry = self.tex_entries.get(slot)
        if not jar or not entry:
            return None
        try:
            with zipfile.ZipFile(jar, "r") as zf:
                return zf.read(entry)
        except Exception:
            return None

    def read_sound(self, h: str) -> Optional[bytes]:
        with self.lock:
            p = self.hash_to_path.get(h)
        if not p or not p.is_file():
            return None
        try:
            return p.read_bytes()
        except Exception:
            return None


def make_handler(engine: ViserEngine, local_mc: LocalMinecraftAssets):
    web_dir = ROOT / "web"
    assets_dir = ROOT / "assets"

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:
            pass

        def _send_json(self, obj: Any, status: int = 200) -> None:
            raw = json.dumps(obj).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def _serve_file(self, path: Path) -> None:
            if not path.exists() or not path.is_file():
                self.send_error(HTTPStatus.NOT_FOUND)
                return
            mime, _ = mimetypes.guess_type(str(path))
            raw = path.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", mime or "application/octet-stream")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self) -> None:
            path = urlparse(self.path).path
            if path in ("/", "/index.html"):
                self._serve_file(web_dir / "index.html")
                return
            if path.startswith("/web/"):
                rel = path[len("/web/"):]
                self._serve_file((web_dir / rel).resolve())
                return
            if path.startswith("/assets/"):
                rel = path[len("/assets/"):]
                self._serve_file((assets_dir / rel).resolve())
                return
            if path == "/api/status":
                self._send_json(engine.get_status())
                return
            if path.startswith("/api/local-mc/tex/"):
                slot = path[len("/api/local-mc/tex/"):]
                raw = local_mc.read_texture(slot)
                if raw is None:
                    self.send_error(HTTPStatus.NOT_FOUND)
                    return
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.send_header("Cache-Control", "private, max-age=3600")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return
            if path.startswith("/api/local-mc/snd/"):
                h = path[len("/api/local-mc/snd/"):]
                raw = local_mc.read_sound(h)
                if raw is None:
                    self.send_error(HTTPStatus.NOT_FOUND)
                    return
                self.send_response(200)
                self.send_header("Content-Type", "audio/ogg")
                self.send_header("Cache-Control", "private, max-age=3600")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return
            if path == "/api/stream":
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.send_header("Cache-Control", "no-cache")
                self.send_header("Connection", "keep-alive")
                self.end_headers()
                q: queue.Queue = queue.Queue(maxsize=4)
                engine.clients.append(q)
                try:
                    while True:
                        msg = q.get(timeout=5.0)
                        self.wfile.write(msg)
                        self.wfile.flush()
                except Exception:
                    pass
                finally:
                    if q in engine.clients:
                        engine.clients.remove(q)
                return
            self.send_error(HTTPStatus.NOT_FOUND)

        def do_POST(self) -> None:
            path = urlparse(self.path).path
            if path == "/api/control":
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(length) if length > 0 else b"{}"
                body = json.loads(raw.decode("utf-8"))
                self._send_json(engine.apply_control(body))
                return
            if path == "/api/local-mc/scan":
                self._send_json(local_mc.scan())
                return
            if path == "/api/save-recording":
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(length) if length > 0 else b""
                ext = "mp4" if "mp4" in (self.headers.get("Content-Type", "").lower()) else "webm"
                rec_dir = ROOT / "recordings"
                rec_dir.mkdir(parents=True, exist_ok=True)
                out_path = rec_dir / f"mcviser_recording.{ext}"
                out_path.write_bytes(raw)
                self._send_json({"ok": True, "path": str(out_path), "bytes": len(raw)})
                return
            self.send_error(HTTPStatus.NOT_FOUND)

    return Handler


def main() -> None:
    p = argparse.ArgumentParser(description="MCViser: Live 3D Voxel Visualizer for MCSim & MCGym-PPO")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--runs-dir", type=Path, default=PPO_ROOT / "runs")
    a = p.parse_args()

    # Ensure original textures exist
    if not (ROOT / "assets" / "manifest.json").exists():
        from generate_assets import generate_all
        generate_all(ROOT / "assets")

    engine = ViserEngine(a.runs_dir)
    local_mc = LocalMinecraftAssets()
    srv = ThreadingHTTPServer((a.host, a.port), make_handler(engine, local_mc))
    print(f"MCViser running at http://{a.host}:{a.port} (watching checkpoints in {a.runs_dir})")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        engine.sim.close()


if __name__ == "__main__":
    main()
