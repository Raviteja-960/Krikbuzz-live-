"""
50-Client Concurrent WebSocket Load & Reconnect Replay Verification Script.

Usage:
  1. Self-contained local uvicorn test:
     python tests/load_test_ws.py --spawn-local --clients 50

  2. Against a live deployed backend URL:
     python tests/load_test_ws.py --url https://your-backend.onrender.com --clients 50
"""

import argparse
import asyncio
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
from datetime import datetime
from pathlib import Path
from typing import Dict, List
from urllib.parse import urlparse

import httpx
import websockets


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _http_to_ws(base_url: str) -> str:
    parsed = urlparse(base_url.rstrip("/"))
    ws_scheme = "wss" if parsed.scheme == "https" else "ws"
    return f"{ws_scheme}://{parsed.netloc}"


async def run_load_test(base_url: str, num_clients: int = 50, match_id: str = "demo") -> dict:
    ws_base = _http_to_ws(base_url)
    use_env = not base_url.startswith(("http://127.0.0.1", "http://localhost"))
    ws_proxy = True if use_env else None

    async with httpx.AsyncClient(base_url=base_url, timeout=15.0, trust_env=use_env) as http:
        health = await http.get("/api/health")
        assert health.status_code == 200, f"Health check failed: {health.text}"
        matches = (await http.get("/api/matches")).json()["matches"]
        demo = next(m for m in matches if m["id"] == match_id)
        start_seq = int(demo["latest_seq"])

    client_seqs: Dict[int, List[int]] = {i: [] for i in range(num_clients)}
    live_latencies_ms: List[float] = []
    reconnect_indices = set(range(min(10, num_clients)))
    disconnected_at_seq: Dict[int, int] = {}

    stop_listening = asyncio.Event()
    phase_one_done = asyncio.Event()

    async def client_worker(idx: int) -> None:
        since = start_seq
        url = f"{ws_base}/ws?matchId={match_id}&since={since}"
        async with websockets.connect(url, open_timeout=15, ping_interval=20, proxy=ws_proxy) as ws:
            while not stop_listening.is_set():
                try:
                    raw = await asyncio.wait_for(ws.recv(), timeout=1.0)
                except asyncio.TimeoutError:
                    if idx in reconnect_indices and len(client_seqs[idx]) >= 3:
                        break
                    continue

                recv_ts = time.time()
                msg = json.loads(raw)
                if msg.get("type") != "ball":
                    continue

                seq = int(msg["seq"])
                client_seqs[idx].append(seq)
                created_iso = msg["ball"].get("created_at")
                if created_iso and idx not in reconnect_indices:
                    created_ts = datetime.fromisoformat(created_iso.replace("Z", "+00:00")).timestamp()
                    latency = max(0.0, (recv_ts - created_ts) * 1000.0)
                    live_latencies_ms.append(latency)

                if idx in reconnect_indices and len(client_seqs[idx]) >= 3:
                    disconnected_at_seq[idx] = seq
                    break

        if idx in reconnect_indices:
            # Stay offline long enough for 2+ balls to be missed
            await phase_one_done.wait()
            await asyncio.sleep(2.5)
            resume_since = disconnected_at_seq[idx]
            re_url = f"{ws_base}/ws?matchId={match_id}&since={resume_since}"
            async with websockets.connect(re_url, open_timeout=15, ping_interval=20, proxy=ws_proxy) as ws:
                while not stop_listening.is_set():
                    try:
                        raw = await asyncio.wait_for(ws.recv(), timeout=1.0)
                    except asyncio.TimeoutError:
                        continue
                    msg = json.loads(raw)
                    if msg.get("type") != "ball":
                        continue
                    seq = int(msg["seq"])
                    client_seqs[idx].append(seq)

    async def monitor_progress() -> None:
        # Wait until reconnect group disconnects after 3 balls, then run 6+ more seconds
        deadline = time.monotonic() + 30.0
        while time.monotonic() < deadline:
            if len(disconnected_at_seq) == len(reconnect_indices):
                break
            await asyncio.sleep(0.2)
        phase_one_done.set()

        # Let missed balls + post-reconnect live balls stream
        await asyncio.sleep(7.5)
        stop_listening.set()

    tasks = [asyncio.create_task(client_worker(i)) for i in range(num_clients)]
    tasks.append(asyncio.create_task(monitor_progress()))
    await asyncio.gather(*tasks)

    # Validate sequence integrity across all 50 clients
    non_empty_sets = [seqs for seqs in client_seqs.values() if seqs]
    assert len(non_empty_sets) == num_clients, "Some clients received zero balls"

    # Expected global range observed by steady clients
    steady_seqs = [client_seqs[i] for i in range(num_clients) if i not in reconnect_indices]
    min_seq = min(seqs[0] for seqs in steady_seqs)
    max_seq = max(seqs[-1] for seqs in steady_seqs)
    expected_full = list(range(min_seq, max_seq + 1))

    gaps = 0
    duplicates = 0
    mismatches = 0
    for idx, seqs in client_seqs.items():
        if len(seqs) != len(set(seqs)):
            duplicates += 1
        # Every client must have contiguous increasing sequences with no missing intermediate seq
        expected_client = list(range(seqs[0], seqs[-1] + 1))
        if seqs != expected_client:
            gaps += 1
        if idx not in reconnect_indices and seqs[-1] < max_seq:
            mismatches += 1
        if idx in reconnect_indices and seqs[-1] < max_seq - 1:
            mismatches += 1

    sorted_lat = sorted(live_latencies_ms) if live_latencies_ms else [0.0]
    p95_idx = min(len(sorted_lat) - 1, int(len(sorted_lat) * 0.95))

    summary = {
        "clients": num_clients,
        "steady_live_clients": num_clients - len(reconnect_indices),
        "reconnected_clients": len(reconnect_indices),
        "expected_ball_range": f"{expected_full[0]}..{expected_full[-1]} ({len(expected_full)} balls)",
        "total_ball_frames_received": sum(len(s) for s in client_seqs.values()),
        "clients_with_gaps": gaps,
        "clients_with_duplicates": duplicates,
        "clients_missing_tail": mismatches,
        "live_latency_ms_min": round(sorted_lat[0], 2),
        "live_latency_ms_avg": round(sum(sorted_lat) / len(sorted_lat), 2),
        "live_latency_ms_p95": round(sorted_lat[p95_idx], 2),
        "live_latency_ms_max": round(sorted_lat[-1], 2),
    }
    return summary


async def wait_until_ready(base_url: str, timeout: float = 20.0) -> None:
    deadline = time.monotonic() + timeout
    use_env = not base_url.startswith(("http://127.0.0.1", "http://localhost"))
    async with httpx.AsyncClient(base_url=base_url, timeout=2.0, trust_env=use_env) as http:
        while time.monotonic() < deadline:
            try:
                res = await http.get("/api/health")
                if res.status_code == 200:
                    return
            except Exception:
                pass
            await asyncio.sleep(0.3)
    raise RuntimeError(f"Server at {base_url} did not become ready within {timeout}s")


def main() -> int:
    parser = argparse.ArgumentParser(description="50-client Krikbuzz Live WebSocket load test")
    parser.add_argument("--url", default="", help="Base HTTP URL of live backend")
    parser.add_argument("--clients", type=int, default=50, help="Concurrent WebSocket clients")
    parser.add_argument("--spawn-local", action="store_true", help="Spawn local uvicorn server for test")
    args = parser.parse_args()

    proc = None
    tmp_dir = None
    log_handle = None
    try:
        if args.spawn_local or not args.url:
            port = _find_free_port()
            base_url = f"http://127.0.0.1:{port}"
            backend_dir = Path(__file__).resolve().parents[1]
            tmp_dir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
            env = os.environ.copy()
            env["DATABASE_URL"] = f"sqlite:///{Path(tmp_dir.name) / 'load_test.db'}"
            env["DEMO_SIMULATOR_ENABLED"] = "true"
            env["DEMO_BALL_INTERVAL_SECONDS"] = "1.0"
            env["GEMINI_API_KEY"] = ""
            log_file = Path(tmp_dir.name) / "uvicorn.log"
            log_handle = open(log_file, "w", encoding="utf-8")
            proc = subprocess.Popen(
                [
                    sys.executable,
                    "-m",
                    "uvicorn",
                    "app.main:app",
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(port),
                    "--backlog",
                    "512",
                    "--log-level",
                    "warning",
                ],
                cwd=str(backend_dir),
                env=env,
                stdout=log_handle,
                stderr=subprocess.STDOUT,
            )
            asyncio.run(wait_until_ready(base_url))
        else:
            base_url = args.url

        summary = asyncio.run(run_load_test(base_url, num_clients=args.clients))
        print(json.dumps(summary, indent=2))
        assert summary["clients_with_gaps"] == 0, "Detected sequence gaps!"
        assert summary["clients_with_duplicates"] == 0, "Detected duplicate balls!"
        assert summary["live_latency_ms_p95"] < 1000.0, f"p95 latency exceeded 1000ms: {summary['live_latency_ms_p95']}"
        return 0
    finally:
        if proc is not None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=3)
        if log_handle is not None:
            log_handle.close()
        if tmp_dir is not None:
            time.sleep(0.2)
            tmp_dir.cleanup()


if __name__ == "__main__":
    raise SystemExit(main())
