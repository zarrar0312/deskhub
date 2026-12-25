// Single FFmpeg wrapper module (D3, remaining-checklist.md 9.4).
// No other file calls FFmpeg directly. Spawns FFmpeg in a separate child process
// with cancellation support so the main thread is never blocked.

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

function resolveFfmpegBinary(projectDir) {
  const localBin = path.join(projectDir, 'tools', 'ffmpeg', 'ffmpeg.exe');
  if (fs.existsSync(localBin)) return localBin;
  return 'ffmpeg';
}

function createFfmpegWrapper({ projectDir, logger }) {
  const activeJobs = new Map();

  function runJob({ jobId, inputPath, outputPath, startSec, endSec, rotateDeg = 0, mute = false, format = 'mp4' }) {
    return new Promise((resolve) => {
      const bin = resolveFfmpegBinary(projectDir);
      const args = ['-y'];
      if (Number.isFinite(startSec) && startSec > 0) args.push('-ss', String(startSec));
      if (Number.isFinite(endSec) && endSec > 0 && (!startSec || endSec > startSec)) args.push('-to', String(endSec));
      args.push('-i', inputPath);

      const filters = [];
      if (rotateDeg === 90) filters.push('transpose=1');
      else if (rotateDeg === 180) filters.push('transpose=1,transpose=1');
      else if (rotateDeg === 270) filters.push('transpose=2');
      if (format === 'gif') filters.push('fps=12,scale=480:-1:flags=lanczos');
      if (filters.length > 0) args.push('-vf', filters.join(','));

      if (mute || format === 'gif') args.push('-an');
      if (format === 'webm') args.push('-c:v', 'libvpx-vp9', '-b:v', '1M');
      args.push(outputPath);

      const proc = spawn(bin, args, { windowsHide: true });
      activeJobs.set(jobId, proc);
      let stderr = '';
      proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
      proc.on('error', (err) => {
        activeJobs.delete(jobId);
        logger.warn('video.ffmpeg', { code: err.code || 'missing' }, 'ffmpeg unavailable');
        resolve({ ok: false, reason: err.code === 'ENOENT' ? 'ffmpeg-not-installed' : 'ffmpeg-error' });
      });
      proc.on('close', (code) => {
        activeJobs.delete(jobId);
        if (code === 0 && fs.existsSync(outputPath)) {
          resolve({ ok: true, outputPath });
        } else {
          logger.warn('video.ffmpeg', { exitCode: code }, stderr.slice(-160));
          resolve({ ok: false, reason: 'ffmpeg-failed' });
        }
      });
    });
  }

  function cancelJob(jobId) {
    const proc = activeJobs.get(jobId);
    if (!proc) return false;
    proc.kill();
    activeJobs.delete(jobId);
    return true;
  }

  return { runJob, cancelJob };
}

module.exports = { createFfmpegWrapper, resolveFfmpegBinary };
