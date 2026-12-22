# HUB Tutor CPU Speed Benchmark (`hub-tutor-v1`, Q4_K_M)

> **Important caveat:** These measurements were taken on a **desktop CPU** (Intel Core i5-12400F, 6 physical cores, 32 GB dual-channel DDR4-2667, Windows 11). A shared Linux VPS vCPU is often significantly slower (lower sustained clock, shared L3 cache and memory bandwidth, noisy neighbors, and virtualized CPU scheduling). Treat these numbers as an **optimistic upper-bound guide** for sizing, not as a VPS measurement.

## Results Summary

All runs used `llama-server` on `127.0.0.1:18089`, CPU only (`-ngl 0`), `context = 2048` per slot, `temperature = 0`, `max_tokens = 80`, streaming `/v1/chat/completions` with the model's embedded chat template, 1 warm-up prompt (`conditions-02`, not counted), followed by 20 distinct prompts evenly sampled across `ml/hub-tutor/data/test.jsonl` (74 rows total; all share the same 443-character system prompt).

| Scenario | Threads (Affinity) | Slots / Total Ctx | Median Total (s) | Slowest Total (s) | Median TTFT (s) | Slowest TTFT (s) | Prompt t/s (med / mean) | Gen t/s per req (med / mean) | Aggregate Gen t/s | Avg Reply (tok) | Peak RAM WS / Private (MiB) | Prompt Caching |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 user, 2 threads | 2 (`0x5`, cores 0–1) | 1 / 2048 | 1.837 | 3.233 | 0.188 | 0.899 | 91.76 / 101.69 | 22.06 / 21.09 | 17.20 | 34.10 | 1714.4 / 873.2 | Active (`cache_n` 127–235, avg 177.65 / 222.25) |
| 1 user, 4 threads | 4 (`0x55`, cores 0–3) | 1 / 2048 | 1.346 | 2.375 | 0.099 | 0.497 | 163.78 / 189.70 | 27.75 / 27.25 | 24.05 | 35.10 | 1715.3 / 874.7 | Active (`cache_n` 127–235, avg 177.65 / 222.25) |
| 4 users concurrent, 4 threads | 4 (`0x55`, cores 0–3) | 4 / 8192 | 3.750 | 5.482 | 0.702 | 2.539 | 200.68 / 169.70 | 12.51 / 13.61 | 36.45 | 34.00 | 2005.4 / 1126.1 | Active (`cache_n` 0–129, avg 108.20 / 222.25) |

### Additional Notes on the Numbers

- **Wall-clock time for all 20 prompts:** `39.644 s` (2t, 1 slot), `29.187 s` (4t, 1 slot), `18.656 s` (4t, 4 slots concurrent).
- **Prompt caching:** Yes, `llama-server` automatic slot prefix caching was **active** in all three runs:
  - In the single-slot runs, the shared system prompt (~127 tokens) was always cached after warm-up, and consecutive prompts from the same task group reused even longer prefixes (up to 235 of ~222–250 tokens). Average prompt tokens newly evaluated (`prompt_n`) was `44.60` out of `222.25`.
  - In the 4-slot concurrent run, the warm-up warmed 1 slot; the other 3 cold slots had `cache_n = 0` on their first request (causing the `2.539 s` slowest TTFT), after which each slot cached the shared system prompt (`127–129` tokens). Average `prompt_n` was `114.05` out of `222.25`.
- **Memory (`Peak RAM`):**
  - `PeakWorkingSetSize` (WS) includes memory-mapped GGUF pages (~940 MiB). For 1 slot (`-c 2048`) it peaked at `1715.3 MiB`; for 4 slots (`-c 8192`) it peaked at `2005.4 MiB`.
  - `PrivateUsage` / `PeakPagefileUsage` (Private, excluding shared mmap pages) was `873.2–874.8 MiB` for 1 slot and `1126.1 MiB` for 4 slots.
- **CPU pinning:** Verified via Windows `GetLogicalProcessorInformation` that logical CPUs are paired per physical core (`Core 0: 0x3`, `Core 1: 0xC`, `Core 2: 0x30`, `Core 3: 0xC0`, `Core 4: 0x300`, `Core 5: 0xC00`). Masks `0x5` (CPUs 0, 2) and `0x55` (CPUs 0, 2, 4, 6) pin the server to 2 and 4 distinct physical cores respectively, with 1 thread per core (no Hyper-Threading sibling sharing).
- **2 threads vs 4 threads:** Moving from 2 to 4 physical cores cut median TTFT nearly in half (`0.188 s` → `0.099 s`) and raised prompt throughput ~1.8× (`91.76` → `163.78 t/s`), while single-user generation only improved ~1.26× (`22.06` → `27.75 t/s`) because decode is largely memory-bandwidth-bound on dual-channel DDR4-2667. With 4 concurrent users sharing 4 cores, aggregate decode throughput rose to `36.45 t/s`, though per-user decode dropped to `12.51 t/s` median and median total latency rose to `3.750 s`.

## Artifacts & File Sizes

| Artifact | Path | Size |
| --- | --- | ---: |
| Merged FP16 HF model (`safetensors`) | `E:\REBOOT-ML\merged\hub-tutor-v1\model.safetensors` | `3,087,466,808` bytes (`2944.44 MiB`) |
| Intermediate FP16 GGUF | `E:\REBOOT-ML\gguf\hub-tutor-v1-f16.gguf` | `3,093,669,120` bytes (`2950.35 MiB`) |
| **Quantized `Q4_K_M` GGUF** | `E:\REBOOT-ML\gguf\hub-tutor-v1-q4_k_m.gguf` | **`986,054,784` bytes (`940.38 MiB` / `0.986 GB`)** |

## Software & Hardware Versions

- **Hardware:** Intel Core i5-12400F (6 physical cores / 12 logical processors), 32 GB dual-channel DDR4-2667
- **OS:** Windows 11
- **llama.cpp release tag:** `b13581` (`version: 1.2.0-dev (build 13581, commit 50283ac0e)`, `built with Clang 22.1.8 for Windows x86_64`)
  - Binary archive: `https://github.com/ggml-org/llama.cpp/releases/download/b13581/llama-b13581-bin-win-cpu-x64.zip`
  - Source archive: `https://github.com/ggml-org/llama.cpp/archive/refs/tags/b13581.zip`
- **Merge venv (`E:\REBOOT-ML\venv`, unmodified):** `torch 2.14.1+cu126`, `transformers 5.27.1`, `peft 0.22.0`
- **Converter venv (`E:\REBOOT-ML\gguf-venv`):** Python `3.12.12`, `sentencepiece 0.2.3` (invoked with `PYTHONPATH=E:\REBOOT-ML\venv\Lib\site-packages` to reuse `torch`/`transformers`/`numpy`/`safetensors` without modifying `E:\REBOOT-ML\venv` or duplicating large wheels)
- **Inputs:**
  - Base model: `E:\REBOOT-ML\models\qwen2.5-1.5b-instruct`
  - LoRA adapter: `E:\REBOOT-ML\adapters\hub-tutor-best` (`r=16`, `lora_alpha=32`)
  - Test prompts: `ml/hub-tutor/data/test.jsonl` (warm-up index `1`: `conditions-02`; benchmark indices `[0, 3, 7, 11, 14, 18, 22, 25, 29, 33, 37, 40, 44, 48, 51, 55, 59, 62, 66, 70]`)

## Exact Commands

### 1. Merge LoRA adapter into base FP16 on CPU

```powershell
$env:TEMP = "E:\REBOOT-ML\tmp"
$env:TMP = "E:\REBOOT-ML\tmp"
$env:HF_HOME = "E:\REBOOT-ML\hf_home"
& "E:\REBOOT-ML\venv\Scripts\python.exe" "E:\REBOOT-ML\bench\merge.py"
```

### 2. Download `llama.cpp` `b13581` (Windows CPU x64 + matching source)

```powershell
curl.exe -L -sS -o "E:\REBOOT-ML\llama.cpp\llama-b13581-bin-win-cpu-x64.zip" "https://github.com/ggml-org/llama.cpp/releases/download/b13581/llama-b13581-bin-win-cpu-x64.zip"
curl.exe -L -sS -o "E:\REBOOT-ML\llama.cpp\llama-b13581-src.zip" "https://github.com/ggml-org/llama.cpp/archive/refs/tags/b13581.zip"
Expand-Archive -Path "E:\REBOOT-ML\llama.cpp\llama-b13581-bin-win-cpu-x64.zip" -DestinationPath "E:\REBOOT-ML\llama.cpp\bin" -Force
Expand-Archive -Path "E:\REBOOT-ML\llama.cpp\llama-b13581-src.zip" -DestinationPath "E:\REBOOT-ML\llama.cpp\src" -Force
```

### 3. Convert to FP16 GGUF and quantize to `Q4_K_M`

```powershell
Copy-Item "E:\REBOOT-ML\models\qwen2.5-1.5b-instruct\vocab.json" "E:\REBOOT-ML\merged\hub-tutor-v1\vocab.json" -Force
Copy-Item "E:\REBOOT-ML\models\qwen2.5-1.5b-instruct\merges.txt" "E:\REBOOT-ML\merged\hub-tutor-v1\merges.txt" -Force

& "E:\REBOOT-ML\venv\Scripts\python.exe" -m venv --system-site-packages "E:\REBOOT-ML\gguf-venv"
& "E:\REBOOT-ML\gguf-venv\Scripts\pip.exe" install --cache-dir "E:\REBOOT-ML\cache\pip" sentencepiece

$env:PYTHONPATH = "E:\REBOOT-ML\venv\Lib\site-packages"
& "E:\REBOOT-ML\gguf-venv\Scripts\python.exe" "E:\REBOOT-ML\llama.cpp\src\llama.cpp-b13581\convert_hf_to_gguf.py" "E:\REBOOT-ML\merged\hub-tutor-v1" --outfile "E:\REBOOT-ML\gguf\hub-tutor-v1-f16.gguf" --outtype f16
& "E:\REBOOT-ML\llama.cpp\bin\llama-quantize.exe" "E:\REBOOT-ML\gguf\hub-tutor-v1-f16.gguf" "E:\REBOOT-ML\gguf\hub-tutor-v1-q4_k_m.gguf" Q4_K_M
```

### 4. Run `llama-server` CPU benchmarks

Server commands launched by `E:\REBOOT-ML\bench\bench.py` (raw output saved to `E:\REBOOT-ML\bench\results.json`):

```powershell
# 2 threads, 1 slot (pinned to affinity mask 0x5)
E:\REBOOT-ML\llama.cpp\bin\llama-server.exe -m E:\REBOOT-ML\gguf\hub-tutor-v1-q4_k_m.gguf --host 127.0.0.1 --port 18089 -ngl 0 -c 2048 -np 1 -t 2 -tb 2 --no-webui --temp 0 -n 80

# 4 threads, 1 slot (pinned to affinity mask 0x55)
E:\REBOOT-ML\llama.cpp\bin\llama-server.exe -m E:\REBOOT-ML\gguf\hub-tutor-v1-q4_k_m.gguf --host 127.0.0.1 --port 18089 -ngl 0 -c 2048 -np 1 -t 4 -tb 4 --no-webui --temp 0 -n 80

# 4 threads, 4 slots concurrent (pinned to affinity mask 0x55)
E:\REBOOT-ML\llama.cpp\bin\llama-server.exe -m E:\REBOOT-ML\gguf\hub-tutor-v1-q4_k_m.gguf --host 127.0.0.1 --port 18089 -ngl 0 -c 8192 -np 4 -t 4 -tb 4 --no-webui --temp 0 -n 80
```
