// Hardware inspection via llmfit (with OS fallback) and exact Good/Okay/Poor model fit calculator (04-page5-ai-models.md).

'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const INTEGRATED_GPU_RE = /intel.*(iris|uhd|hd graphics)|radeon\(tm\)\s*graphics|vega/i;

function findLlmfitBinary(aiRoot = null) {
  const candidates = [];
  if (aiRoot) candidates.push(path.join(aiRoot, 'bin', 'llmfit'));
  if (process.env.APPDATA) candidates.push(path.join(process.env.APPDATA, 'DeskHub', 'ai', 'bin', 'llmfit'));
  for (const base of candidates) {
    if (!fs.existsSync(base)) continue;
    const direct = path.join(base, process.platform === 'win32' ? 'llmfit.exe' : 'llmfit');
    if (fs.existsSync(direct)) return direct;
    try {
      for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          const sub = path.join(base, entry.name, process.platform === 'win32' ? 'llmfit.exe' : 'llmfit');
          if (fs.existsSync(sub)) return sub;
        }
      }
    } catch {}
  }
  return null;
}

function runLlmfitSystem(binPath, execFileImpl = execFile) {
  return new Promise((resolve, reject) => {
    execFileImpl(binPath, ['--json', 'system'], { timeout: 6000 }, (err, stdout) => {
      if (err) return reject(err);
      try {
        const parsed = JSON.parse(String(stdout || '{}'));
        resolve(parsed.system || parsed);
      } catch (parseErr) {
        reject(parseErr);
      }
    });
  });
}

function normalizeSystemHardware(rawSys = null) {
  const osRamGb = Math.round((os.totalmem() / (1024 ** 3)) * 10) / 10;
  const osFreeGb = Math.round((os.freemem() / (1024 ** 3)) * 10) / 10;
  const cpuName = (rawSys && rawSys.cpu_name) || (os.cpus()[0]?.model || 'Local CPU');
  const totalRamGb = Number(rawSys?.total_ram_gb) || osRamGb;
  const availableRamGb = Number(rawSys?.available_ram_gb) || osFreeGb;
  const gpuName = rawSys?.gpu_name || null;
  const unifiedMemory = Boolean(rawSys?.unified_memory) || INTEGRATED_GPU_RE.test(String(gpuName || ''));
  const hasDiscreteGpu = Boolean(
    rawSys?.has_gpu &&
    !unifiedMemory &&
    Number(rawSys?.gpu_vram_gb) > 0,
  );
  // 04-page5-ai-models Rule: Integrated graphics NEVER count as dedicated VRAM.
  const dedicatedVramGb = hasDiscreteGpu ? Number(rawSys.gpu_vram_gb) : 0;

  return {
    source: rawSys ? 'llmfit' : 'os-fallback',
    cpuName,
    totalRamGb: Math.round(totalRamGb * 10) / 10,
    availableRamGb: Math.round(availableRamGb * 10) / 10,
    gpuName,
    hasDiscreteGpu,
    integratedGpuOnly: Boolean(rawSys?.has_gpu && !hasDiscreteGpu),
    dedicatedVramGb: Math.round(dedicatedVramGb * 10) / 10,
  };
}

// Exact formula: need = sizeGB * 1.15 + 1.0
function evaluateModelFit(sizeGB, hardware) {
  const size = Number(sizeGB) || 0;
  const needGB = Math.round((size * 1.15 + 1.0) * 100) / 100;
  const totalRamGb = Number(hardware?.totalRamGb) || 8;
  const vramGb = Number(hardware?.dedicatedVramGb) || 0;

  // Fits entirely inside dedicated discrete GPU VRAM
  if (vramGb > 0 && needGB <= vramGb) {
    return {
      tier: 'good',
      label: 'Good',
      detail: 'Runs well on your PC',
      needGB,
    };
  }

  // Fits comfortably in system RAM (~65% headroom leaves room for OS + browser apps)
  if (needGB <= totalRamGb * 0.65) {
    return {
      tier: 'good',
      label: 'Good',
      detail: 'Runs well on your PC',
      needGB,
    };
  }

  // Tight fit inside total RAM (65%..90%)
  if (needGB <= totalRamGb * 0.90) {
    return {
      tier: 'okay',
      label: 'Okay',
      detail: 'Might run slowly on your PC',
      needGB,
    };
  }

  // Exceeds usable PC memory -> Red warning
  return {
    tier: 'poor',
    label: 'Not suitable',
    detail: 'Not suitable for your PC',
    needGB,
  };
}

async function detectHardware({ aiRoot = null, execFileImpl = execFile } = {}) {
  const bin = findLlmfitBinary(aiRoot);
  if (bin) {
    try {
      const sys = await runLlmfitSystem(bin, execFileImpl);
      return normalizeSystemHardware(sys);
    } catch {}
  }
  return normalizeSystemHardware(null);
}

module.exports = {
  findLlmfitBinary,
  normalizeSystemHardware,
  evaluateModelFit,
  detectHardware,
};
