# TraceBudget | Shipping quotes
Windows x64 • Node.js 26 • two CPU threads • no inference server.
Windows installation with the prebuilt CPU binary:
```powershell
npm ci --ignore-scripts
npm test
curl.exe -fL https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q8_0.gguf -o ../qwen3.gguf
node local.mjs ../qwen3.gguf
```
The fixture test uses scripted decisions. The local runner checks the official model SHA256, then uses real constrained inference. Both orders are synthetic. No account is required for the offline run. Expect USD 24 for both modes and two versus one tariff reads. Two model decisions and two tool invocations remain in each mode. The simple table is in memory. There is no claim of faster inference, reduced tokens or money saved.

To send telemetry to your own Sentry project, set SENTRY_DSN privately for the current process and append --send to the local.mjs command. Review the trace before sharing screenshots. No OpenAI credentials are needed for local.mjs. No hosted model endpoint is used. Do not publish secrets, model files or node_modules.


## Read or reproduce the recorded comparison
Open report.html offline. It contains two batches from the December 16 local run, with no trace identifiers. To rebuild it from a fresh run, redirect stdout from node local.mjs ../qwen3.gguf to run.log and execute node report.mjs run.log. The report generator validates both totals, tool decisions, cache hits and tariff reads. Token counts are measured and may vary with inference builds. The orders always request standard delivery. This test measures cache behavior on that narrow input only.
